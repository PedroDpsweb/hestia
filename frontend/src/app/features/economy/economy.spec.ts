import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideStore } from '@ngxs/store';
import { Economy } from './economy';
import { Invoice } from './economy.model';
import { EconomyService } from './economy.service';
import { EconomyStore } from './economy.store';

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
        provideStore([EconomyStore]),
        { provide: EconomyService, useValue: service },
        provideRouter([
          { path: 'economy', pathMatch: 'full', children: [{ path: '', component: Economy }] },
          { path: 'economy/dwellings/:dwellingId', component: Economy },
          { path: 'economy/dwellings/:dwellingId/expenses/:groupId', component: Economy },
        ]),
      ],
    });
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
    const input = view.querySelector<HTMLInputElement>('form input')!;
    input.value = ' Seguro de casa ';
    input.dispatchEvent(new Event('input'));
    harness.detectChanges();

    const submit = new Event('submit', { bubbles: true, cancelable: true });
    view.querySelector('form')!.dispatchEvent(submit);
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(service.createGroup).toHaveBeenCalledWith(home.id, 'Seguro de casa');
    expect(submit.defaultPrevented).toBe(true);
    expect(input.value).toBe('');
    expect(view.querySelector('a[href$="/expenses/home-insurance"]')?.textContent?.trim()).toBe(
      'Seguro de casa',
    );
    expect(service.load).toHaveBeenCalledTimes(1);
  });

  it('archives a PDF, completes its details later and totals both properties by issue date', async () => {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl(
      '/economy/dwellings/house/expenses/electricity',
      Economy,
    );
    const pdf = new File(['%PDF-test'], 'luz.pdf', { type: 'application/pdf' });
    page.file.set(pdf);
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
    });
    summary.interval.setValue('year');
    summary.year.setValue(2026);
    expect(summary.summary().total).toBe(13830);
  });
});
