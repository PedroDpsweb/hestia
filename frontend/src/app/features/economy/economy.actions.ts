import { Invoice, InvoiceDetails } from './economy.model';

export class LoadEconomy {
  static readonly type = '[Economy] Load';
}

export class CreateExpenseGroup {
  static readonly type = '[Economy] Create expense group';
  constructor(
    readonly dwellingId: string,
    readonly name: string,
  ) {}
}

export class SaveInvoice {
  static readonly type = '[Economy] Save invoice';
  constructor(
    readonly groupId: string,
    readonly details: InvoiceDetails,
    readonly file: File | null,
    readonly invoiceId: string | null,
  ) {}
}

export class DownloadInvoice {
  static readonly type = '[Economy] Download invoice';
  constructor(readonly invoice: Invoice) {}
}
