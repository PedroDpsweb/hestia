import { Language } from '../models/language.model';

const KEY_STATE = '[Language]';

export class RestoreLanguage {
  static readonly type = `${KEY_STATE} Restore language`;
}

export class ChangeLanguage {
  static readonly type = `${KEY_STATE} Change language`;
  constructor(public payload: Language) {}
}
