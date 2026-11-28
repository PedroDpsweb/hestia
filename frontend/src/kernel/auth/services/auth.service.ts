import { Injectable, inject } from '@angular/core';
import { Session } from '@supabase/supabase-js';
import { SupabaseService } from '@kernel/supabase/services/supabase.service';
import { SignedInUser } from '../models/signed-in-user.model';

@Injectable({ providedIn: 'root' })
export class AuthService {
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

  async signInAnonymously(): Promise<SignedInUser> {
    const { data, error } = await this.supabase.auth.signInAnonymously();
    if (error) {
      throw error;
    }
    const user = toSignedInUser(data.session);
    if (!user) {
      throw new Error('Anonymous sign-in returned no session');
    }
    return user;
  }

  async signInWithGoogle(): Promise<void> {
    const { error } = await this.supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) {
      throw error;
    }
  }

  async signOut(): Promise<void> {
    const { error } = await this.supabase.auth.signOut();
    if (error) {
      throw error;
    }
  }
}

function toSignedInUser(session: Session | null): SignedInUser | null {
  if (!session) {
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
