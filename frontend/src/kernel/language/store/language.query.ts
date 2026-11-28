import { createSelector } from '@ngxs/store';
import { LanguageStore } from './language.store';
import { LanguageStateModel } from './language.state';

export class LanguageQuery {
  static readonly activeLanguage = createSelector(
    [LanguageStore],
    (state: LanguageStateModel) => state.activeLanguage,
  );
}
