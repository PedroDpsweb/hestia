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
    signInWithOAuth: vi.fn(),
    signInWithPassword: vi.fn(),
    getSession: vi.fn<() => Promise<{ data: { session: Session | null }; error: null }>>(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [AuthService, { provide: SupabaseService, useValue: { client: { auth } } }],
    });
  });

  afterEach(() => {
    history.replaceState(null, '', '/');
    window.sessionStorage.clear();
  });

  it('keeps the OAuth callback at the origin and remembers the requested path', async () => {
    auth.signInWithOAuth.mockResolvedValue({ error: null });

    await TestBed.inject(AuthService).signInWithGoogle('/dwellings');

    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    expect(window.sessionStorage.getItem('hestia.auth.returnTo')).toBe('/dwellings');
  });

  it.each([null, '//example.test'])(
    'clears a previous destination on a new sign-in to %s',
    async (destination) => {
      auth.signInWithOAuth.mockResolvedValue({ error: null });
      window.sessionStorage.setItem('hestia.auth.returnTo', '/dwellings');

      await TestBed.inject(AuthService).signInWithGoogle(destination);

      expect(window.sessionStorage.getItem('hestia.auth.returnTo')).toBeNull();
    },
  );

  it('consumes a saved destination only once on the callback', () => {
    history.replaceState(null, '', '/?code=test-code');
    window.sessionStorage.setItem('hestia.auth.returnTo', '/dwellings');
    const authService = TestBed.inject(AuthService);

    expect(authService.consumeReturnPath()).toBe('/dwellings');
    expect(authService.consumeReturnPath()).toBeNull();
    expect(window.sessionStorage.getItem('hestia.auth.returnTo')).toBeNull();
  });

  it('does not restore an anonymous session as a signed-in user', async () => {
    auth.getSession.mockResolvedValue({ data: { session: anonymousSession }, error: null });

    await expect(TestBed.inject(AuthService).currentUser()).resolves.toBeNull();
  });
  it('uses the normal password flow for the reserved Navi account', async () => {
    const session = {
      ...anonymousSession,
      user: {
        ...anonymousSession.user,
        email: 'navi@hestia.invalid',
        is_anonymous: false,
        user_metadata: { full_name: 'Navi' },
      },
    };
    auth.signInWithPassword.mockResolvedValue({ data: { session }, error: null });
    const password = crypto.randomUUID();

    await expect(TestBed.inject(AuthService).signInAsNavi(password)).resolves.toEqual({
      id: session.user.id,
      email: 'navi@hestia.invalid',
      displayName: 'Navi',
    });
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'navi@hestia.invalid',
      password,
    });
  });
});
