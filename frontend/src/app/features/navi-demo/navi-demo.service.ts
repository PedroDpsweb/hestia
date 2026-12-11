import { inject, Injectable } from '@angular/core';
import { SupabaseService } from '@kernel/supabase/services/supabase.service';
import { NaviDemoState } from './navi-demo.state';

@Injectable()
export class NaviDemoService {
  private readonly supabase = inject(SupabaseService);

  async load(): Promise<NaviDemoState> {
    const { data, error, status } = await this.supabase.client.rpc('navi_demo_expenses');
    if (status === 403) return { request: 'unavailable', expenses: [] };
    if (error) throw error;

    return { request: 'ready', expenses: data };
  }
}
