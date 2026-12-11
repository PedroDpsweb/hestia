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

export class RenameExpenseGroup {
  static readonly type = '[Economy] Rename expense group';
  constructor(
    readonly id: string,
    readonly name: string,
  ) {}
}

export class DeleteExpenseGroup {
  static readonly type = '[Economy] Delete expense group';
  constructor(readonly id: string) {}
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

export class SaveInvoiceNotice {
  static readonly type = '[Economy] Save invoice notice';
  constructor(
    readonly groupId: string,
    readonly details: InvoiceDetails,
  ) {}
}

export class AttachInvoiceOriginal {
  static readonly type = '[Economy] Attach invoice original';
  constructor(
    readonly invoiceId: string,
    readonly file: File,
  ) {}
}
