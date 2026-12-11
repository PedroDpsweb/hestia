export interface EconomyDwelling {
  id: string;
  name: string;
}

export interface ExpenseGroup {
  id: string;
  dwelling_id: string;
  name: string;
}

export interface InvoiceDetails {
  provider: string | null;
  issued_on: string | null;
  period_start: string | null;
  period_end: string | null;
  amount_cents: number | null;
}

export interface Invoice extends InvoiceDetails {
  id: string;
  expense_group_id: string;
  filename: string | null;
  navi_economy_scope_id?: string | null;
}

export function billedCents(invoices: Invoice[], period: string): number {
  return invoices.reduce(
    (total, invoice) =>
      total +
      ((invoice.navi_economy_scope_id ? invoice.period_start : invoice.issued_on)?.startsWith(
        period,
      )
        ? (invoice.amount_cents ?? 0)
        : 0),
    0,
  );
}
