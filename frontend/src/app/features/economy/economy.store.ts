import { Injectable, inject } from '@angular/core';
import { Action, State, StateContext } from '@ngxs/store';
import {
  AttachInvoiceOriginal,
  CreateExpenseGroup,
  DeleteExpenseGroup,
  DownloadInvoice,
  LoadEconomy,
  RenameExpenseGroup,
  SaveInvoice,
  SaveInvoiceNotice,
} from './economy.actions';
import { Invoice } from './economy.model';
import { EconomyService } from './economy.service';
import { EconomyState, initialEconomyState } from './economy.state';

@State<EconomyState>({ name: 'economy', defaults: initialEconomyState })
@Injectable()
export class EconomyStore {
  private readonly service = inject(EconomyService);

  @Action(LoadEconomy, { cancelUncompleted: true })
  async load(context: StateContext<EconomyState>) {
    context.setState(initialEconomyState);
    try {
      context.patchState({ ...(await this.service.load()), request: 'ready' });
    } catch (error) {
      context.patchState({ request: 'failed', error: this.message(error) });
    }
  }

  @Action(CreateExpenseGroup)
  async createGroup(context: StateContext<EconomyState>, action: CreateExpenseGroup) {
    await this.save(context, async () => {
      const group = await this.service.createGroup(action.dwellingId, action.name);
      context.patchState({ groups: [...context.getState().groups, group] });
    });
  }

  @Action(RenameExpenseGroup)
  async renameGroup(context: StateContext<EconomyState>, action: RenameExpenseGroup) {
    await this.save(context, async () => {
      const updated = await this.service.renameGroup(action.id, action.name);
      const groups = context
        .getState()
        .groups.map((group) => (group.id === updated.id ? updated : group));
      context.patchState({ groups });
    });
  }

  @Action(DeleteExpenseGroup)
  async deleteGroup(context: StateContext<EconomyState>, action: DeleteExpenseGroup) {
    await this.save(context, async () => {
      await this.service.deleteGroup(action.id);
      context.patchState({
        groups: context.getState().groups.filter(({ id }) => id !== action.id),
      });
    });
  }

  @Action(SaveInvoice)
  async saveInvoice(context: StateContext<EconomyState>, action: SaveInvoice) {
    await this.save(context, async () => {
      const { groupId, details, file, invoiceId } = action;
      if (!invoiceId && !file) throw new Error('Missing PDF');
      const invoice = invoiceId
        ? await this.service.updateInvoice(invoiceId, details)
        : await this.service.createInvoice(groupId, file!, details);
      this.rememberInvoice(context, invoice);
    });
  }

  @Action(SaveInvoiceNotice)
  async saveInvoiceNotice(context: StateContext<EconomyState>, action: SaveInvoiceNotice) {
    await this.save(context, async () => {
      this.rememberInvoice(
        context,
        await this.service.createNotice(action.groupId, action.details),
      );
    });
  }

  @Action(AttachInvoiceOriginal)
  async attachInvoiceOriginal(context: StateContext<EconomyState>, action: AttachInvoiceOriginal) {
    await this.save(context, async () => {
      this.rememberInvoice(
        context,
        await this.service.attachNoticeOriginal(action.invoiceId, action.file),
      );
    });
  }

  private rememberInvoice(context: StateContext<EconomyState>, invoice: Invoice): void {
    context.patchState({
      invoices: [...context.getState().invoices.filter((row) => row.id !== invoice.id), invoice],
    });
  }

  @Action(DownloadInvoice)
  async download(context: StateContext<EconomyState>, { invoice }: DownloadInvoice) {
    await this.save(context, () => this.service.download(invoice));
  }

  private async save(context: StateContext<EconomyState>, operation: () => Promise<void>) {
    if (context.getState().isSaving) return;
    context.patchState({ isSaving: true, error: null });
    try {
      await operation();
    } catch (error) {
      context.patchState({ error: this.message(error) });
      throw error;
    } finally {
      context.patchState({ isSaving: false });
    }
  }

  private message(error: unknown): string {
    return typeof error === 'object' && error && 'message' in error
      ? String(error.message)
      : String(error);
  }
}
