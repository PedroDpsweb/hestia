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
}

export class SignOut {
  static readonly type = `${KEY_STATE} Sign out`;
}
