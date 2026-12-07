import {
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Actions, Store, ofActionSuccessful } from '@ngxs/store';
import { Dwelling } from '@app/features/dwellings/internal/models/dwelling.model';
import {
  DeleteDwelling,
  LoadDwellings,
  SaveDwelling,
} from '@app/features/dwellings/internal/store/dwellings.actions';
import { DwellingsQuery } from '@app/features/dwellings/internal/store/dwellings.query';

@Component({
  selector: 'app-dwellings',
  imports: [MatButtonModule, ReactiveFormsModule, RouterLink, TranslocoPipe],
  host: { 'data-contained-page': '' },
  templateUrl: './dwellings.html',
  styleUrl: './dwellings.scss',
})
export class Dwellings implements OnInit {
  private readonly store = inject(Store);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formDialog = viewChild<ElementRef<HTMLDialogElement>>('formDialog');
  private readonly deleteDialog = viewChild<ElementRef<HTMLDialogElement>>('deleteDialog');
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  readonly dwellings = this.store.selectSignal(DwellingsQuery.dwellings);
  readonly hasLoaded = this.store.selectSignal(DwellingsQuery.hasLoaded);
  readonly isLoading = this.store.selectSignal(DwellingsQuery.isLoading);
  readonly error = this.store.selectSignal(DwellingsQuery.error);
  readonly notaSimple = signal<File | null>(null);
  private readonly notaSimpleInput = viewChild<ElementRef<HTMLInputElement>>('notaSimpleInput');

  selectNotaSimple(event: Event): void {
    this.notaSimple.set((event.target as HTMLInputElement).files?.[0] ?? null);
  }

  errorText(message: string): string | null {
    if (message === 'invalid_pdf') return 'dwellings.errors.invalidPdf';
    if (message === 'file_too_large') return 'dwellings.errors.fileTooLarge';
    return null;
  }

  readonly editing = signal<Dwelling | null>(null);
  readonly deleting = signal<Dwelling | null>(null);
  readonly form = inject(FormBuilder).nonNullable.group({
    name: [
      '',
      (control: AbstractControl<string>) => (control.value.trim() ? null : { required: true }),
    ],
    cadastralReference: [''],
  });

  constructor() {
    const actions = inject(Actions);
    const destroyRef = inject(DestroyRef);
    actions.pipe(ofActionSuccessful(SaveDwelling), takeUntilDestroyed(destroyRef)).subscribe(() => {
      if (!this.error()) this.formDialog()?.nativeElement.close();
    });
    actions
      .pipe(ofActionSuccessful(DeleteDwelling), takeUntilDestroyed(destroyRef))
      .subscribe(() => {
        if (!this.error() && this.deleteDialog()?.nativeElement.open) {
          this.deleteDialog()?.nativeElement.close();
          this.heading()?.nativeElement.focus();
        }
      });
    afterNextRender(() => {
      if (this.route.snapshot.queryParamMap.get('add') === 'true') {
        this.openForm(null);
        void this.router.navigate([], { relativeTo: this.route, replaceUrl: true });
      }
    });
  }

  ngOnInit() {
    this.load();
  }

  load() {
    this.store.dispatch(new LoadDwellings());
  }

  openForm(dwelling: Dwelling | null) {
    this.editing.set(dwelling);
    this.notaSimple.set(null);
    const input = this.notaSimpleInput()?.nativeElement;
    if (input) input.value = '';
    this.form.reset({
      name: dwelling?.name ?? '',
      cadastralReference: dwelling?.cadastralReference ?? '',
    });
    this.formDialog()?.nativeElement.showModal();
  }

  save() {
    if (this.isLoading()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { name, cadastralReference } = this.form.getRawValue();
    this.store.dispatch(
      new SaveDwelling(
        {
          name: name.trim(),
          cadastralReference: cadastralReference.trim() || null,
          ...(this.notaSimple() ? { notaSimple: this.notaSimple()! } : {}),
        },
        this.editing()?.id ?? null,
      ),
    );
  }

  openDelete(dwelling: Dwelling) {
    this.deleting.set(dwelling);
    this.deleteDialog()?.nativeElement.showModal();
  }

  delete() {
    const dwelling = this.deleting();
    if (dwelling && !this.isLoading()) this.store.dispatch(new DeleteDwelling(dwelling.id));
  }

  preventCancelWhileLoading(event: Event) {
    if (this.isLoading()) event.preventDefault();
  }
}
