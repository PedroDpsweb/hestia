import { TestBed } from '@angular/core/testing';
import { Store, provideStore } from '@ngxs/store';
import { firstValueFrom } from 'rxjs';
import { aSignedInUser } from '@test/builders/signed-in-user.builder';
import { SignedInUser } from '../models/signed-in-user.model';
import { AuthService } from '../services/auth.service';
import { RestoreSession, SignInWithGoogle, SignOut } from './auth.actions';
import { AuthQuery } from './auth.query';
import { AuthStore } from './auth.store';

describe('AuthStore', () => {
  let store: Store;
  let userChangeListener: ((user: SignedInUser | null) => void) | undefined;
  const authService = {
    currentUser: vi.fn<() => Promise<SignedInUser | null>>(),
    onUserChange: vi.fn((listener: (user: SignedInUser | null) => void) => {
      userChangeListener = listener;
    }),
    signInAnonymously: vi.fn<() => Promise<SignedInUser>>(),
    signInWithGoogle: vi.fn<() => Promise<void>>(),
    signOut: vi.fn<() => Promise<void>>(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    userChangeListener = undefined;
    TestBed.configureTestingModule({
      providers: [provideStore([AuthStore]), { provide: AuthService, useValue: authService }],
    });
    store = TestBed.inject(Store);
  });

  it('restores the signed-in user and clears the loading flag', async () => {
    authService.currentUser.mockResolvedValue(aSignedInUser());

    await firstValueFrom(store.dispatch(new RestoreSession()));

    expect(store.selectSnapshot(AuthQuery.user)).toEqual(aSignedInUser());
    expect(store.selectSnapshot(AuthQuery.isSignedIn)).toBe(true);
    expect(store.selectSnapshot(AuthQuery.isLoading)).toBe(false);
  });

  it('signs in anonymously when there is no session to restore', async () => {
    const anonymousUser = aSignedInUser({ email: '', displayName: '' });
    authService.currentUser.mockResolvedValue(null);
    authService.signInAnonymously.mockResolvedValue(anonymousUser);

    await firstValueFrom(store.dispatch(new RestoreSession()));

    expect(authService.signInAnonymously).toHaveBeenCalledOnce();
    expect(store.selectSnapshot(AuthQuery.user)).toEqual(anonymousUser);
    expect(store.selectSnapshot(AuthQuery.isSignedIn)).toBe(true);
  });

  it('keeps the restored session instead of signing in anonymously', async () => {
    authService.currentUser.mockResolvedValue(aSignedInUser());

    await firstValueFrom(store.dispatch(new RestoreSession()));

    expect(authService.signInAnonymously).not.toHaveBeenCalled();
  });

  it('records the error when the anonymous sign-in fails', async () => {
    authService.currentUser.mockResolvedValue(null);
    authService.signInAnonymously.mockRejectedValue(new Error('anonymous sign-ins disabled'));

    await firstValueFrom(store.dispatch(new RestoreSession()));

    expect(store.selectSnapshot(AuthQuery.error)).toBe('anonymous sign-ins disabled');
    expect(store.selectSnapshot(AuthQuery.isSignedIn)).toBe(false);
    expect(store.selectSnapshot(AuthQuery.isLoading)).toBe(false);
  });

  it('follows later session changes once restored', async () => {
    authService.currentUser.mockResolvedValue(aSignedInUser());
    await firstValueFrom(store.dispatch(new RestoreSession()));

    userChangeListener?.(aSignedInUser({ displayName: 'Changed' }));

    expect(store.selectSnapshot(AuthQuery.user)?.displayName).toBe('Changed');
  });

  it('records the error and clears the loading flag when restoring fails', async () => {
    authService.currentUser.mockRejectedValue(new Error('network down'));

    await firstValueFrom(store.dispatch(new RestoreSession()));

    expect(store.selectSnapshot(AuthQuery.error)).toBe('network down');
    expect(store.selectSnapshot(AuthQuery.isLoading)).toBe(false);
    expect(store.selectSnapshot(AuthQuery.isSignedIn)).toBe(false);
  });

  it('records the error when the Google sign-in cannot start', async () => {
    authService.signInWithGoogle.mockRejectedValue(new Error('provider disabled'));

    await firstValueFrom(store.dispatch(new SignInWithGoogle()));

    expect(store.selectSnapshot(AuthQuery.error)).toBe('provider disabled');
    expect(store.selectSnapshot(AuthQuery.isLoading)).toBe(false);
  });

  it('clears the user on sign-out', async () => {
    authService.currentUser.mockResolvedValue(aSignedInUser());
    authService.signOut.mockResolvedValue();
    await firstValueFrom(store.dispatch(new RestoreSession()));

    await firstValueFrom(store.dispatch(new SignOut()));

    expect(store.selectSnapshot(AuthQuery.isSignedIn)).toBe(false);
    expect(store.selectSnapshot(AuthQuery.isLoading)).toBe(false);
  });

  it('keeps the user and records the error when sign-out fails', async () => {
    authService.currentUser.mockResolvedValue(aSignedInUser());
    authService.signOut.mockRejectedValue(new Error('offline'));
    await firstValueFrom(store.dispatch(new RestoreSession()));

    await firstValueFrom(store.dispatch(new SignOut()));

    expect(store.selectSnapshot(AuthQuery.isSignedIn)).toBe(true);
    expect(store.selectSnapshot(AuthQuery.error)).toBe('offline');
    expect(store.selectSnapshot(AuthQuery.isLoading)).toBe(false);
  });
});
