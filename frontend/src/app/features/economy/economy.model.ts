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
  owner_email_notice?: boolean;
  invoice_notice_originals?: { filename: string; sha256: string } | null;
}

export function invoiceInPeriod(invoice: Invoice, period: string): boolean {
  const date =
    invoice.owner_email_notice || invoice.navi_economy_scope_id
      ? invoice.period_start
      : invoice.issued_on;
  return date?.startsWith(period) ?? false;
}

export function invoiceFilename(invoice: Invoice): string | null {
  return invoice.invoice_notice_originals?.filename ?? invoice.filename;
}

export function billedCents(invoices: Invoice[], period: string): number {
  return invoices.reduce(
    (total, invoice) =>
      total + (invoiceInPeriod(invoice, period) ? (invoice.amount_cents ?? 0) : 0),
    0,
  );
}

export function economyHistoricalTotals(groups: ExpenseGroup[], invoices: Invoice[]) {
  const byGroup = new Map<string, number>();
  const byDwelling = new Map<string, number>();

  for (const { expense_group_id, amount_cents } of invoices) {
    byGroup.set(expense_group_id, (byGroup.get(expense_group_id) ?? 0) + (amount_cents ?? 0));
  }
  for (const { id, dwelling_id } of groups) {
    byDwelling.set(dwelling_id, (byDwelling.get(dwelling_id) ?? 0) + (byGroup.get(id) ?? 0));
  }

  return { byGroup, byDwelling };
}
