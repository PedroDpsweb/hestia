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
});
