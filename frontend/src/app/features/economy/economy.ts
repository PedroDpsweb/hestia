import { DragDropModule } from '@angular/cdk/drag-drop';
import { MatButtonModule } from '@angular/material/button';
import { CurrencyPipe } from '@angular/common';
import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Actions, Store, ofActionSuccessful } from '@ngxs/store';
import {
  AttachInvoiceOriginal,
  CreateExpenseGroup,
  DeleteExpenseGroup,
  DownloadInvoice,
  LoadEconomy,
  RenameExpenseGroup,
  SaveInvoice,
  SaveInvoiceNotice,
} from './economy.actions';
import { spaceCardOrder } from '@shared/space-cards/space-card-order';
import { SpaceIcon } from '@shared/space-cards/space-icon';
import { SpaceOrderHandle } from '@shared/space-cards/space-order-handle';
import {
  ExpenseGroup,
  Invoice,
  billedCents,
  economyHistoricalTotals,
  invoiceFilename,
  invoiceInPeriod,
} from './economy.model';
import { EconomyQuery } from './economy.query';

@Component({
  selector: 'app-economy',
  imports: [
    CurrencyPipe,
    DragDropModule,
    MatButtonModule,
    ReactiveFormsModule,
    RouterLink,
    SpaceIcon,
    SpaceOrderHandle,
    TranslocoPipe,
  ],
  templateUrl: './economy.html',
  styleUrl: './economy.scss',
  host: { 'data-flat-space-view': '' },
})
export class Economy {
  private readonly store = inject(Store);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formBuilder = inject(FormBuilder).nonNullable;
  private readonly params = toSignal(this.route.paramMap, { requireSync: true });
  private readonly now = new Date();
  private readonly localMonth = [
    this.now.getFullYear(),
    String(this.now.getMonth() + 1).padStart(2, '0'),
  ].join('-');

  readonly page = this.store.selectSignal(EconomyQuery.page);
  readonly dwellingId = computed(() => this.params().get('dwellingId'));
  readonly groupId = computed(() => this.params().get('groupId'));
  readonly dwelling = computed(() =>
    this.page().dwellings.find(({ id }) => id === this.dwellingId()),
  );
  readonly groups = computed(() =>
    this.page().groups.filter(({ dwelling_id }) => dwelling_id === this.dwellingId()),
  );
  readonly cardOrder = spaceCardOrder(this.groups, () => {
    const id = this.dwellingId();
    return id ? 'expense-groups:' + id : null;
  });
  readonly groupDialog = viewChild.required<ElementRef<HTMLDialogElement>>('groupDialog');
  readonly deleteDialog = viewChild.required<ElementRef<HTMLDialogElement>>('deleteDialog');
  readonly editingGroup = signal<ExpenseGroup | null>(null);
  readonly deletingGroup = signal<ExpenseGroup | null>(null);
  readonly hasGroupInvoices = computed(() =>
    this.page().invoices.some(
      ({ expense_group_id }) => expense_group_id === this.deletingGroup()?.id,
    ),
  );
  readonly group = computed(() => this.groups().find(({ id }) => id === this.groupId()));
  readonly invoices = computed(() =>
    this.page()
      .invoices.filter(({ expense_group_id }) => expense_group_id === this.group()?.id)
      .sort((left, right) =>
        (right.issued_on ?? right.period_start ?? '').localeCompare(
          left.issued_on ?? left.period_start ?? '',
        ),
      ),
  );
  readonly invoiceFilename = invoiceFilename;
  readonly historicalTotals = computed(() => {
    const { groups, invoices, request, error } = this.page();
    return request === 'ready' && !error ? economyHistoricalTotals(groups, invoices) : null;
  });
  readonly groupsMissingOriginals = computed(
    () =>
      new Set(
        this.page()
          .invoices.filter((invoice) => !invoiceFilename(invoice))
          .map(({ expense_group_id }) => expense_group_id),
      ),
  );
  readonly month = this.formBuilder.control(this.localMonth, Validators.required);
  readonly year = this.formBuilder.control(this.now.getFullYear(), [
    Validators.required,
    Validators.min(1900),
    Validators.max(9999),
  ]);
  readonly interval = this.formBuilder.control<'month' | 'year'>('month');
  private readonly selectedMonth = toSignal(this.month.valueChanges, {
    initialValue: this.month.value,
  });
  private readonly selectedYear = toSignal(this.year.valueChanges, {
    initialValue: this.year.value,
  });
  readonly selectedInterval = toSignal(this.interval.valueChanges, {
    initialValue: this.interval.value,
  });
  readonly summary = computed(() => {
    const period =
      this.selectedInterval() === 'month' ? this.selectedMonth() : String(this.selectedYear());
    const validPeriod = /^\d{4}(?:-\d{2})?$/.test(period);
    const invoicesByDwelling = new Map<string, Invoice[]>();
    const groupDwellings = new Map(
      this.page().groups.map((group) => [group.id, group.dwelling_id]),
    );
    for (const invoice of this.page().invoices) {
      const dwellingId = groupDwellings.get(invoice.expense_group_id);
      if (!dwellingId) continue;
      const invoices = invoicesByDwelling.get(dwellingId) ?? [];
      invoices.push(invoice);
      invoicesByDwelling.set(dwellingId, invoices);
    }
    const dwellings = this.page().dwellings.map((dwelling) => ({
      ...dwelling,
      cents: validPeriod ? billedCents(invoicesByDwelling.get(dwelling.id) ?? [], period) : 0,
    }));
    return {
      dwellings,
      total: dwellings.reduce((total, dwelling) => total + dwelling.cents, 0),
      missingOriginal:
        validPeriod &&
        dwellings.some(({ id }) =>
          (invoicesByDwelling.get(id) ?? []).some(
            (invoice) => invoiceInPeriod(invoice, period) && !invoiceFilename(invoice),
          ),
        ),
    };
  });

  readonly groupForm = this.formBuilder.group({
    name: ['', [Validators.required, Validators.maxLength(120), Validators.pattern(/\S/)]],
  });
  readonly invoiceForm = this.formBuilder.group({
    provider: ['', Validators.maxLength(120)],
    issuedOn: [''],
    periodStart: [''],
    periodEnd: [''],
    amount: this.formBuilder.control<number | null>(null, [
      Validators.min(0),
      Validators.max(999999999.99),
    ]),
  });
  readonly editing = signal<Invoice | null>(null);
  readonly noticeMode = signal(false);
  readonly attachingOriginal = computed(() => this.editing()?.owner_email_notice === true);
  readonly file = signal<File | null>(null);
  private readonly invoiceFile = viewChild<ElementRef<HTMLInputElement>>('invoiceFile');
  readonly formError = signal<string | null>(null);

  constructor() {
    this.reload();
    effect(() => {
      this.params();
      untracked(() => this.resetInvoice());
    });
    inject(Actions)
      .pipe(
        ofActionSuccessful(
          CreateExpenseGroup,
          RenameExpenseGroup,
          DeleteExpenseGroup,
          SaveInvoice,
          SaveInvoiceNotice,
          AttachInvoiceOriginal,
        ),
        takeUntilDestroyed(),
      )
      .subscribe((action) => {
        if (action instanceof SaveInvoice || action instanceof AttachInvoiceOriginal) {
          this.resetInvoice();
        } else if (action instanceof SaveInvoiceNotice) {
          this.resetInvoice();
          this.noticeMode.set(true);
        } else if (action instanceof DeleteExpenseGroup && this.deletingGroup()?.id === action.id) {
          this.deleteDialog().nativeElement.close();
          void this.router.navigate(['/economy/dwellings', this.dwellingId()]);
        } else if (action instanceof CreateExpenseGroup || action instanceof RenameExpenseGroup) {
          this.groupDialog().nativeElement.close();
          this.groupForm.reset();
        }
      });
  }

  reload(): void {
    this.store.dispatch(new LoadEconomy());
  }

  openGroupForm(group: ExpenseGroup | null): void {
    this.editingGroup.set(group);
    this.groupForm.reset({ name: group?.name ?? '' });
    this.groupDialog().nativeElement.showModal();
  }

  saveGroup(): void {
    const dwelling = this.dwelling();
    if (this.groupForm.invalid || !dwelling || this.page().isSaving) return;
    const name = this.groupForm.controls.name.value.trim();
    const group = this.editingGroup();
    this.store.dispatch(
      group ? new RenameExpenseGroup(group.id, name) : new CreateExpenseGroup(dwelling.id, name),
    );
  }

  openDeleteGroup(group: ExpenseGroup): void {
    this.deletingGroup.set(group);
    this.deleteDialog().nativeElement.showModal();
  }

  deleteGroup(): void {
    const group = this.deletingGroup();
    if (group && !this.hasGroupInvoices() && !this.page().isSaving) {
      this.store.dispatch(new DeleteExpenseGroup(group.id));
    }
  }

  preventDialogCancel(event: Event): void {
    if (this.page().isSaving) event.preventDefault();
  }

  pickFile(event: Event): void {
    this.file.set((event.target as HTMLInputElement).files?.item(0) ?? null);
    this.formError.set(null);
  }

  openNotice(): void {
    this.resetInvoice();
    this.noticeMode.set(true);
  }

  editInvoice(invoice: Invoice): void {
    this.resetInvoice();
    this.editing.set(invoice);
    this.formError.set(null);
    this.invoiceForm.reset({
      provider: invoice.provider ?? '',
      issuedOn: invoice.issued_on ?? '',
      periodStart: invoice.period_start ?? '',
      periodEnd: invoice.period_end ?? '',
      amount: invoice.amount_cents === null ? null : invoice.amount_cents / 100,
    });
  }

  resetInvoice(): void {
    this.editing.set(null);
    this.noticeMode.set(false);
    this.file.set(null);
    const input = this.invoiceFile()?.nativeElement;
    if (input) input.value = '';
    this.formError.set(null);
    this.invoiceForm.reset();
  }

  saveInvoice(): void {
    const group = this.group();
    const id = this.editing()?.id ?? null;
    const file = this.file();
    const { provider, issuedOn, periodStart, periodEnd, amount } = this.invoiceForm.getRawValue();
    if (!group || this.invoiceForm.invalid) return;
    if (
      (this.attachingOriginal() || (!id && !this.noticeMode())) &&
      (!file || file.size > 10 * 1024 * 1024)
    ) {
      this.formError.set('economy.invoice.fileError');
      return;
    }
    if (id && this.attachingOriginal() && file) {
      this.store.dispatch(new AttachInvoiceOriginal(id, file));
      return;
    }
    if (this.noticeMode() && (!provider.trim() || !periodStart || !periodEnd || amount === null)) {
      this.formError.set('economy.invoice.noticeRequired');
      return;
    }
    if (periodStart && periodEnd && periodEnd < periodStart) {
      this.formError.set('economy.invoice.periodError');
      return;
    }
    this.formError.set(null);
    const details = {
      provider: provider.trim() || null,
      issued_on: issuedOn || null,
      period_start: periodStart || null,
      period_end: periodEnd || null,
      amount_cents: amount === null ? null : Math.round(amount * 100),
    };
    this.store.dispatch(
      this.noticeMode()
        ? new SaveInvoiceNotice(group.id, details)
        : new SaveInvoice(group.id, details, file, id),
    );
  }

  download(invoice: Invoice): void {
    this.store.dispatch(new DownloadInvoice(invoice));
  }
}
