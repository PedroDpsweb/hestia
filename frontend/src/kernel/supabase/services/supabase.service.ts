import { Injectable, inject } from '@angular/core';
import { SupabaseClient, createClient } from '@supabase/supabase-js';
import { ENVIRONMENT } from '@kernel/app/environment.token';

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  private readonly environment = inject(ENVIRONMENT);

  readonly client: SupabaseClient = createClient(
    this.environment.supabaseUrl,
    this.environment.supabasePublishableKey,
    { auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true } },
  );
}
