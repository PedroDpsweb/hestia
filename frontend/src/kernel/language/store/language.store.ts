import { Injectable, inject } from '@angular/core';
import { Action, State, StateContext } from '@ngxs/store';
import { LanguageService } from '../services/language.service';
import { ChangeLanguage, RestoreLanguage } from './language.actions';
import { INITIAL_LANGUAGE_STATE, LanguageStateModel } from './language.state';

@State<LanguageStateModel>({
  name: 'language',
  defaults: INITIAL_LANGUAGE_STATE,
})
@Injectable()
export class LanguageStore {
  private readonly languageService = inject(LanguageService);

  @Action(RestoreLanguage)
  restoreLanguage({ dispatch }: StateContext<LanguageStateModel>) {
    return dispatch(new ChangeLanguage(this.languageService.preferredLanguage()));
  }

  @Action(ChangeLanguage)
  changeLanguage(
    { patchState }: StateContext<LanguageStateModel>,
    { payload }: ChangeLanguage,
  ): void {
    this.languageService.apply(payload);
    patchState({ activeLanguage: payload });
  }
}
