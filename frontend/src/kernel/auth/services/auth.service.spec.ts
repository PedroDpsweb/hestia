import { TestBed } from '@angular/core/testing';
import { Session } from '@supabase/supabase-js';
import { SupabaseService } from '@kernel/supabase/services/supabase.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const anonymousSession = {
    access_token: 'anonymous-token',
    refresh_token: 'anonymous-refresh-token',
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id: '00000000-0000-4000-8000-000000000001',
      app_metadata: {},
      user_metadata: {},
      aud: 'authenticated',
      created_at: '2026-11-29T00:00:00.000Z',
      is_anonymous: true,
    },
  } satisfies Session;
  const auth = {
    getSession: vi.fn<() => Promise<{ data: { session: Session | null }; error: null }>>(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [AuthService, { provide: SupabaseService, useValue: { client: { auth } } }],
    });
  });

  it('does not restore an anonymous session as a signed-in user', async () => {
    auth.getSession.mockResolvedValue({ data: { session: anonymousSession }, error: null });

    await expect(TestBed.inject(AuthService).currentUser()).resolves.toBeNull();
  });
});
