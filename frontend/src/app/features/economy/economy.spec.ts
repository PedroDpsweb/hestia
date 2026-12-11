import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideStore, Store } from '@ngxs/store';
import { AuthService } from '@kernel/auth/services/auth.service';
import { UserChanged } from '@kernel/auth/store/auth.actions';
import { AuthStore } from '@kernel/auth/store/auth.store';
import { aSignedInUser } from '@test/builders/signed-in-user.builder';
import { Economy } from './economy';
import { Invoice } from './economy.model';
import { EconomyService } from './economy.service';
import { EconomyStore } from './economy.store';

function enableDialogs(view: HTMLElement) {
  for (const dialog of view.querySelectorAll<HTMLDialogElement>('dialog')) {
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => dialog.removeAttribute('open');
  }
}

describe('Economy', () => {
  const home = { id: 'house', name: 'Casa' };
  const garage = { id: 'garage', name: 'Parking' };
  const electricity = { id: 'electricity', dwelling_id: home.id, name: 'Luz' };
  const parkingFee = { id: 'parking-fee', dwelling_id: garage.id, name: 'Comunidad' };
  const blankInvoice: Invoice = {
    id: 'invoice',
    expense_group_id: electricity.id,
    filename: 'luz.pdf',
    provider: null,
    issued_on: null,
    period_start: null,
    period_end: null,
    amount_cents: null,
  };
  let invoices: Invoice[];
  const service = {
    load: vi.fn(),
    createGroup: vi.fn(),
    renameGroup: vi.fn(),
    deleteGroup: vi.fn(),
    createInvoice: vi.fn(),
    updateInvoice: vi.fn(),
    download: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    invoices = [
      {
        ...blankInvoice,
        id: 'parking',
        expense_group_id: parkingFee.id,
        issued_on: '2026-12-01',
        amount_cents: 3200,
      },
      { ...blankInvoice, id: 'november', issued_on: '2026-11-15', amount_cents: 4210 },
      { ...blankInvoice, id: 'undated', amount_cents: 1000 },
    ];
    service.load.mockImplementation(async () => ({
      dwellings: [home, garage],
      groups: [electricity, parkingFee],
      invoices: [...invoices],
    }));

    service.createInvoice.mockImplementation(async () => {
      invoices.push(blankInvoice);
      return blankInvoice;
    });
    service.updateInvoice.mockImplementation(async (_id, details) => {
      const updated = { ...blankInvoice, ...details };
      invoices = invoices.map((invoice) => (invoice.id === updated.id ? updated : invoice));
      return updated;
    });
    TestBed.configureTestingModule({
      imports: [TranslocoTestingModule.forRoot({ langs: { en: {} } })],
      providers: [
        provideStore([AuthStore, EconomyStore]),
        { provide: AuthService, useValue: {} },
        { provide: EconomyService, useValue: service },
        provideRouter([
          { path: 'economy', pathMatch: 'full', children: [{ path: '', component: Economy }] },
          { path: 'economy/dwellings/:dwellingId', component: Economy },
          { path: 'economy/dwellings/:dwellingId/expenses/:groupId', component: Economy },
        ]),
      ],
    });
    TestBed.inject(Store).dispatch(new UserChanged(aSignedInUser()));
  });

  it('adds a custom expense to the visible list after submitting the form', async () => {
    service.createGroup.mockResolvedValue({
      id: 'home-insurance',
      dwelling_id: home.id,
      name: 'Seguro de casa',
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/economy/dwellings/house', Economy);
    const view = harness.routeNativeElement!;
    enableDialogs(view);
    view.querySelector<HTMLButtonElement>('.space-add-button')!.click();
    harness.detectChanges();
    const dialog = view.querySelector<HTMLDialogElement>(
      'dialog[aria-labelledby="economy-group-title"]',
    )!;
    const input = dialog.querySelector<HTMLInputElement>('form input')!;
    input.value = ' Seguro de casa ';
    input.dispatchEvent(new Event('input'));
    harness.detectChanges();

    const submit = new Event('submit', { bubbles: true, cancelable: true });
    dialog.querySelector('form')!.dispatchEvent(submit);
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(service.createGroup).toHaveBeenCalledWith(home.id, 'Seguro de casa');
    expect(submit.defaultPrevented).toBe(true);
    expect(input.value).toBe('');
    expect(dialog.open).toBe(false);
    const card = view.querySelector('a[href$="/expenses/home-insurance"]')?.closest('.record');
    expect(card?.querySelector('h2')?.textContent?.trim()).toBe('Seguro de casa');
    expect(service.load).toHaveBeenCalledTimes(1);
  });

  it('renames an expense and requires confirmation to delete an empty one', async () => {
    service.renameGroup.mockResolvedValue({ ...parkingFee, name: 'Cuota del garaje' });
    service.deleteGroup.mockResolvedValue(undefined);
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl(
      '/economy/dwellings/garage/expenses/parking-fee',
      Economy,
    );

    enableDialogs(harness.routeNativeElement!);
    page.openGroupForm(parkingFee);
    expect(page.groupForm.controls.name.value).toBe('Comunidad');
    page.groupForm.controls.name.setValue('Cuota del garaje');
    page.saveGroup();
    await harness.fixture.whenStable();
    expect(page.group()?.name).toBe('Cuota del garaje');

    page.openDeleteGroup(page.group()!);
    page.deleteGroup();
    expect(service.deleteGroup).not.toHaveBeenCalled();
    page.deleteDialog().nativeElement.close();

    invoices = invoices.filter((invoice) => invoice.expense_group_id !== parkingFee.id);
    service.load.mockImplementation(async () => ({
      dwellings: [home, garage],
      groups: [electricity, parkingFee],
      invoices,
    }));
    page.reload();
    await harness.fixture.whenStable();
    page.openDeleteGroup(page.group()!);
    expect(service.deleteGroup).not.toHaveBeenCalled();

    service.load.mockImplementation(async () => ({
      dwellings: [home, garage],
      groups: [electricity],
      invoices,
    }));
    page.deleteGroup();
    await harness.fixture.whenStable();
    expect(service.deleteGroup).toHaveBeenCalledWith(parkingFee.id);
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent?.trim()).toBe('Parking');
  });

  it('shows a Navi notice in normal Economy under the demo dwelling of the same owner', async () => {
    const demo = { ...garage, name: 'Casa de Navi' };
    invoices.push({
      ...blankInvoice,
      id: 'navi-confirmed-notice',
      expense_group_id: parkingFee.id,
      filename: null,
      provider: 'Proveedor sintético',
      period_start: '2026-11-01',
      period_end: '2026-11-30',
      amount_cents: 2345,
      navi_economy_scope_id: 'navi-demo-scope',
    });
    service.load.mockImplementation(async () => ({
      dwellings: [home, demo],
      groups: [electricity, parkingFee],
      invoices: [...invoices],
    }));

    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/economy', Economy);
    page.month.setValue('2026-11');
    harness.detectChanges();
    expect(page.summary().dwellings).toEqual([
      { ...home, cents: 4210 },
      { ...demo, cents: 2345 },
    ]);
    expect(page.summary().missingOriginal).toBe(true);
    page.month.setValue('2026-12');
    expect(page.summary().missingOriginal).toBe(false);
    page.month.setValue('2026-11');
    harness.detectChanges();
    const demoRow = harness.routeNativeElement
      ?.querySelector('a[href="/economy/dwellings/garage"]')
      ?.closest('li');
    expect(demoRow?.textContent).toContain('Casa de Navi');
    expect(demoRow?.textContent).toMatch(/23[.,]45/);

    const group = await harness.navigateByUrl(
      '/economy/dwellings/garage/expenses/parking-fee',
      Economy,
    );
    expect(group.invoices().find(({ id }) => id === 'navi-confirmed-notice')?.filename).toBeNull();
    const notice = [...harness.routeNativeElement!.querySelectorAll('li.record')].find((row) =>
      row.textContent?.includes('Proveedor sintético'),
    );
    expect(notice?.querySelector('[aria-label*="download"]')).toBeNull();
  });

  it('archives a PDF, completes its details later and totals both properties by issue date', async () => {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl(
      '/economy/dwellings/house/expenses/electricity',
      Economy,
    );
    const pdf = new File(['%PDF-test'], 'luz.pdf', { type: 'application/pdf' });
    const upload = harness.routeNativeElement!.querySelector<HTMLElement>('.invoice-file')!;
    const fileInput = upload.querySelector<HTMLInputElement>('input[type="file"]')!;
    const openPicker = vi.spyOn(fileInput, 'click').mockImplementation(() => undefined);
    upload.querySelector<HTMLButtonElement>('button')!.click();
    expect(openPicker).toHaveBeenCalledOnce();
    Object.defineProperty(fileInput, 'files', { value: { item: () => pdf } });
    fileInput.dispatchEvent(new Event('change'));
    harness.detectChanges();
    expect(upload.querySelector('.invoice-file-name')?.textContent?.trim()).toBe('luz.pdf');
    page.saveInvoice();
    await harness.fixture.whenStable();
    expect(service.createInvoice).toHaveBeenCalledWith(electricity.id, pdf, {
      provider: null,
      issued_on: null,
      period_start: null,
      period_end: null,
      amount_cents: null,
    });
    expect(page.file()).toBeNull();

    page.editInvoice(page.invoices().find(({ id }) => id === blankInvoice.id)!);
    page.invoiceForm.patchValue({ issuedOn: '2026-12-08', amount: 64.2 });
    page.saveInvoice();
    await harness.fixture.whenStable();
    const savedInvoice = page.invoices().find(({ id }) => id === blankInvoice.id)!;
    expect(savedInvoice.amount_cents).toBe(6420);
    page.download(savedInvoice);
    await harness.fixture.whenStable();
    expect(service.download).toHaveBeenCalledWith(savedInvoice);

    const summary = await harness.navigateByUrl('/economy', Economy);
    summary.month.setValue('2026-12');
    expect(summary.summary()).toEqual({
      dwellings: [
        { ...home, cents: 6420 },
        { ...garage, cents: 3200 },
      ],
      total: 9620,
      missingOriginal: false,
    });
    summary.interval.setValue('year');
    summary.year.setValue(2026);
    expect(summary.summary().total).toBe(13830);
  });
});
