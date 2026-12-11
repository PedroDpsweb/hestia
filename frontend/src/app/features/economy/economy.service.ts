import { DOCUMENT, Injectable, inject } from '@angular/core';
import { SupabaseService } from '@kernel/supabase/services/supabase.service';
import { EconomyDwelling, ExpenseGroup, Invoice, InvoiceDetails } from './economy.model';

const invoiceColumns =
  'id,expense_group_id,filename,provider,issued_on,period_start,period_end,amount_cents,navi_economy_scope_id,owner_email_notice,invoice_notice_originals(filename,sha256)';
const maxPdfBytes = 10 * 1024 * 1024;

@Injectable()
export class EconomyService {
  private readonly client = inject(SupabaseService).client;
  private readonly document = inject(DOCUMENT);
  private readonly bucket = this.client.storage.from('documents');

  async load() {
    const [dwellings, groups, invoices] = await Promise.all([
      this.readPages<EconomyDwelling>((start, end) =>
        this.client
          .from('spaces')
          .select('id,name')
          .eq('kind', 'dwelling')
          .order('id')
          .range(start, end),
      ),
      this.readPages<ExpenseGroup>((start, end) =>
        this.client
          .from('expense_groups')
          .select('id,dwelling_id,name')
          .order('id')
          .range(start, end),
      ),
      this.readPages<Invoice>((start, end) =>
        this.client
          .from('invoices')
          .select(invoiceColumns)
          .order('id')
          .range(start, end)
          .overrideTypes<Invoice[], { merge: false }>(),
      ),
    ]);
    return { dwellings, groups, invoices };
  }

  private async readPages<Row>(
    read: (
      start: number,
      end: number,
    ) => PromiseLike<{
      data: Row[] | null;
      error: unknown;
    }>,
  ): Promise<Row[]> {
    const rows: Row[] = [];
    const size = 200;
    for (let start = 0; ; start += size) {
      const { data, error } = await read(start, start + size - 1);
      if (error) throw error;
      if (!data) throw new Error('Missing economy data');
      rows.push(...data);
      if (data.length < size) return rows;
    }
  }

  async createGroup(dwellingId: string, name: string): Promise<ExpenseGroup> {
    const { data, error } = await this.client
      .from('expense_groups')
      .insert({ dwelling_id: dwellingId, name })
      .select('id,dwelling_id,name')
      .single();
    if (error) throw error;
    return data;
  }

  async renameGroup(id: string, name: string): Promise<ExpenseGroup> {
    const { data, error } = await this.client
      .from('expense_groups')
      .update({ name })
      .eq('id', id)
      .select('id,dwelling_id,name')
      .single();
    if (error) throw error;
    return data;
  }

  async deleteGroup(id: string): Promise<void> {
    const { error } = await this.client
      .from('expense_groups')
      .delete()
      .eq('id', id)
      .select('id')
      .single();
    if (error?.code === '23503') throw new Error('economy.group.hasInvoices');
    if (error) throw error;
  }

  async createInvoice(groupId: string, file: File, details: InvoiceDetails): Promise<Invoice> {
    await this.validatePdf(file);
    const id = crypto.randomUUID();
    const path = await this.invoicePath(id);
    const { error: uploadError } = await this.bucket.upload(path, file, {
      contentType: 'application/pdf',
      upsert: false,
    });
    if (uploadError) throw uploadError;

    const { data, error } = await this.client
      .from('invoices')
      .insert({ id, expense_group_id: groupId, filename: file.name, ...details })
      .select(invoiceColumns)
      .single()
      .overrideTypes<Invoice, { merge: false }>();
    if (!error) return data;

    // Confirm the insert did not commit before deleting its file after a transport error.
    const existing = await this.client
      .from('invoices')
      .select(invoiceColumns)
      .eq('id', id)
      .maybeSingle()
      .overrideTypes<Invoice, { merge: false }>();
    if (existing.data) return existing.data;
    if (!existing.error) await this.bucket.remove([path]);
    throw error;
  }

  async createNotice(groupId: string, details: InvoiceDetails): Promise<Invoice> {
    const { data, error } = await this.client.rpc('register_invoice_notice', {
      target_group: groupId,
      supplier: details.provider,
      start_date: details.period_start,
      end_date: details.period_end,
      cents: details.amount_cents,
    });
    if (error?.code === '23505') throw new Error('economy.invoice.noticeConflict');
    if (error) throw error;
    return this.getInvoice(data);
  }

  async attachNoticeOriginal(id: string, file: File): Promise<Invoice> {
    await this.validatePdf(file);
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
    const sha256 = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    const path = await this.invoicePath(id, sha256);

    // A previous upload may have succeeded even if the response or link was lost.
    // Only the database may link an existing object at this immutable path.
    const { error: uploadError } = await this.bucket.upload(path, file, {
      contentType: 'application/pdf',
      upsert: false,
    });
    const { error } = await this.client
      .from('invoice_notice_originals')
      .upsert(
        { invoice_id: id, sha256, filename: file.name },
        { onConflict: 'invoice_id', ignoreDuplicates: true },
      );
    if (error) throw uploadError ?? error;
    const invoice = await this.getInvoice(id);
    if (invoice.invoice_notice_originals?.sha256 !== sha256) {
      throw new Error('economy.invoice.originalConflict');
    }
    return invoice;
  }

  private async getInvoice(id: string): Promise<Invoice> {
    const { data, error } = await this.client
      .from('invoices')
      .select(invoiceColumns)
      .eq('id', id)
      .single()
      .overrideTypes<Invoice, { merge: false }>();
    if (error) throw error;
    return data;
  }

  private async validatePdf(file: File): Promise<void> {
    const signature = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer());
    if (signature !== '%PDF-' || file.size > maxPdfBytes)
      throw new Error('economy.invoice.fileError');
  }

  async updateInvoice(id: string, details: InvoiceDetails): Promise<Invoice> {
    const { data, error } = await this.client
      .from('invoices')
      .update(details)
      .eq('id', id)
      .select(invoiceColumns)
      .single()
      .overrideTypes<Invoice, { merge: false }>();
    if (error) throw error;
    return data;
  }

  async download(invoice: Invoice): Promise<void> {
    const original = invoice.invoice_notice_originals;
    const filename = original?.filename ?? invoice.filename;
    if (!filename) return;
    if (invoice.navi_economy_scope_id) {
      const { data, error } = await this.client.rpc('economy_original', {
        target_invoice: invoice.id,
      });
      if (error || typeof data !== 'string') throw error ?? new Error('Missing PDF');
      const bytes = Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      this.triggerDownload(url, filename);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    const path = await this.invoicePath(invoice.id, original?.sha256);
    const { data, error } = await this.bucket.createSignedUrl(path, 60, { download: filename });
    if (error) throw error;
    this.triggerDownload(data.signedUrl, filename);
  }

  private triggerDownload(url: string, filename: string) {
    const link = this.document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    link.click();
  }

  private async invoicePath(id: string, sha256?: string): Promise<string> {
    const { data, error } = await this.client.auth.getUser();
    if (error) throw error;
    if (!data.user) throw new Error('No authenticated owner');
    return sha256
      ? [data.user.id, 'invoice-notices', id, sha256 + '.pdf'].join('/')
      : [data.user.id, 'invoices', id + '.pdf'].join('/');
  }
}
