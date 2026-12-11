import { billedCents, Invoice } from './economy.model';

describe('Economy monthly costs', () => {
  it('counts a confirmed notice by period before and after the PDF is added', () => {
    const notice: Invoice = {
      id: 'one-import',
      expense_group_id: 'approved-group',
      filename: null,
      navi_economy_scope_id: 'source-hash',
      amount_cents: 2345,
      period_start: '2026-11-01',
      period_end: '2026-11-30',
      provider: 'Synthetic provider',
      issued_on: null,
    };
    const ordinary = {
      ...notice,
      id: 'ordinary',
      navi_economy_scope_id: null,
      filename: 'ordinary.pdf',
      issued_on: '2026-12-02',
      amount_cents: 7500,
    };
    expect(billedCents([notice, ordinary], '2026-11')).toBe(2345);
    expect(billedCents([{ ...notice, filename: 'original.pdf' }, ordinary], '2026-11')).toBe(2345);
    expect(billedCents([notice, ordinary], '2026-12')).toBe(7500);
  });
  it('totals owner notices for each period without adding their PDF separately', () => {
    const notices: Invoice[] = Array.from({ length: 11 }, (_, index) => {
      const month = String(index + 1).padStart(2, '0');
      return {
        id: month,
        expense_group_id: 'internet',
        owner_email_notice: true,
        provider: 'Synthetic provider',
        filename: null,
        issued_on: null,
        period_start: `2026-${month}-01`,
        period_end: `2026-${month}-28`,
        amount_cents: 2400,
      };
    });
    expect(billedCents(notices, '2026')).toBe(26400);
    expect(billedCents(notices, '2026-01')).toBe(2400);
    expect(billedCents(notices, '2026-12')).toBe(0);
    notices[0].invoice_notice_originals = { filename: 'original.pdf', sha256: '0'.repeat(64) };
    expect(billedCents(notices, '2026')).toBe(26400);
  });
});
