import { DEFAULT_LANGUAGE } from '../constants/language.constants';
import { Language } from '../models/language.model';

export interface LanguageStateModel {
  activeLanguage: Language;
}

export const INITIAL_LANGUAGE_STATE: LanguageStateModel = {
  activeLanguage: DEFAULT_LANGUAGE,
};
