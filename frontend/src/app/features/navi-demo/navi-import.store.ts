import { DOCUMENT, inject, Injectable } from '@angular/core';
import { SupabaseService } from '@kernel/supabase/services/supabase.service';
import { Action, createSelector, State, StateContext } from '@ngxs/store';

interface ImportItem {
  id: string;
  provider: string;
  period_start: string;
  period_end: string;
  amount_cents: number;
  filename: string | null;
}

interface ImportDashboard {
  enabled: boolean;
  dwelling_id: string;
  group_id: string;
  requests: { id: string; state: 'pending' | 'approved'; expires_at: string }[];
  items: ImportItem[];
  totals: Record<string, number>;
}

interface NaviImportState {
  dashboard: ImportDashboard | null;
  busy: boolean;
  failed: boolean;
}

export class NaviImportOperation {
  static readonly type = '[Navi Economy] Run operation';
  constructor(
    readonly input: {
      action: string;
      id?: string;
      enabled?: boolean;
      dwelling_id?: string;
      group_id?: string;
    },
  ) {}
}

@State<NaviImportState>({
  name: 'naviImport',
  defaults: { dashboard: null, busy: false, failed: false },
})
@Injectable()
export class NaviImportStore {
  private readonly client = inject(SupabaseService).client;
  private readonly document = inject(DOCUMENT);

  @Action(NaviImportOperation)
  async operate(ctx: StateContext<NaviImportState>, { input }: NaviImportOperation) {
    if (ctx.getState().busy) return;
    ctx.patchState({ busy: true, failed: false });
    try {
      if (input.action === 'download') {
        const { data, error } = await this.client.functions.invoke<{
          filename: string;
          pdf: string;
        }>('navi-economy-import', { body: input });
        if (error || !data) throw error ?? new Error('Missing original');
        const bytes = Uint8Array.from(atob(data.pdf), (character) => character.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
        const link = this.document.createElement('a');
        link.href = url;
        link.download = data.filename;
        link.rel = 'noopener';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
      }

      if (input.action !== 'dashboard') {
        const { error } = await this.client.functions.invoke('navi-economy-import', {
          body: input,
        });
        if (error) throw error;
      }
      const { data, error } = await this.client.functions.invoke<ImportDashboard>(
        'navi-economy-import',
        { body: { action: 'dashboard' } },
      );
      if (error || !data) throw error ?? new Error('Missing dashboard');
      ctx.patchState({ dashboard: data });
    } catch {
      ctx.patchState({ dashboard: null, failed: true });
    } finally {
      ctx.patchState({ busy: false });
    }
  }
}

export const naviImportPage = createSelector([NaviImportStore], (state: NaviImportState) => state);
