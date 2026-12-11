import { SignedInUser } from '../models/signed-in-user.model';

const KEY_STATE = '[Auth]';

export class RestoreSession {
  static readonly type = `${KEY_STATE} Restore session`;
}

export class UserChanged {
  static readonly type = `${KEY_STATE} User changed`;
  constructor(public payload: SignedInUser | null) {}
}

export class SignInWithGoogle {
  static readonly type = `${KEY_STATE} Sign in with Google`;

  constructor(readonly returnTo: string | null = null) {}
}

export class SignInAsNavi {
  static readonly type = `${KEY_STATE} Sign in as Navi`;

  #password: string;

  constructor(password: string) {
    this.#password = password;
  }

  takePassword(): string {
    const password = this.#password;
    this.#password = '';
    return password;
  }
}

export class SignOut {
  static readonly type = `${KEY_STATE} Sign out`;
}

export class ClearAuthReturnPath {
  static readonly type = `${KEY_STATE} Clear return path`;
}
