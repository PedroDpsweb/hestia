import { Injectable, inject } from '@angular/core';
import { Session } from '@supabase/supabase-js';
import { SupabaseService } from '@kernel/supabase/services/supabase.service';
import { SignedInUser } from '../models/signed-in-user.model';
import { authReturnPath } from '../utils/return-path';

const returnPathKey = 'hestia.auth.returnTo';
const naviTrialEmail = 'navi@hestia.invalid';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private returnPath = readCallbackReturnPath();
  private readonly supabase = inject(SupabaseService).client;

  async currentUser(): Promise<SignedInUser | null> {
    const { data, error } = await this.supabase.auth.getSession();
    if (error) {
      throw error;
    }
    return toSignedInUser(data.session);
  }

  onUserChange(listener: (user: SignedInUser | null) => void): void {
    this.supabase.auth.onAuthStateChange((_event, session) => listener(toSignedInUser(session)));
  }

  consumeReturnPath(): string | null {
    const path = this.returnPath;
    this.returnPath = null;
    return path;
  }

  async signInWithGoogle(destination: string | null): Promise<void> {
    const returnPath = authReturnPath(destination);
    if (returnPath) sessionStorage.setItem(returnPathKey, returnPath);
    else sessionStorage.removeItem(returnPathKey);

    const { error } = await this.supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) {
      sessionStorage.removeItem(returnPathKey);
      throw error;
    }
  }

  async signInAsNavi(password: string): Promise<SignedInUser | null> {
    const { data, error } = await this.supabase.auth.signInWithPassword({
      email: naviTrialEmail,
      password,
    });
    return error ? null : toSignedInUser(data.session);
  }

  async signOut(): Promise<void> {
    const { error } = await this.supabase.auth.signOut();
    if (error) {
      throw error;
    }
  }
}

function readCallbackReturnPath(): string | null {
  const query = new URLSearchParams(window.location.search);
  if (window.location.pathname !== '/' || !query.get('code')) return null;
  const path = authReturnPath(sessionStorage.getItem(returnPathKey));
  sessionStorage.removeItem(returnPathKey);
  return path;
}

function toSignedInUser(session: Session | null): SignedInUser | null {
  if (!session || session.user.is_anonymous) {
    return null;
  }
  const { user } = session;
  const fullName: unknown = user.user_metadata['full_name'];
  return {
    id: user.id,
    email: user.email ?? '',
    displayName: typeof fullName === 'string' && fullName ? fullName : (user.email ?? ''),
  };
}
