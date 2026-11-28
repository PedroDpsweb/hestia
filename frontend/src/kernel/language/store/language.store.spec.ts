import { TestBed } from '@angular/core/testing';
import { Store, provideStore } from '@ngxs/store';
import { firstValueFrom } from 'rxjs';
import { Language } from '../models/language.model';
import { LanguageService } from '../services/language.service';
import { ChangeLanguage, RestoreLanguage } from './language.actions';
import { LanguageQuery } from './language.query';
import { LanguageStore } from './language.store';

describe('LanguageStore', () => {
  let store: Store;
  const languageService = {
    preferredLanguage: vi.fn<() => Language>(),
    apply: vi.fn<(language: Language) => void>(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        provideStore([LanguageStore]),
        { provide: LanguageService, useValue: languageService },
      ],
    });
    store = TestBed.inject(Store);
  });

  it('starts in Spanish', () => {
    expect(store.selectSnapshot(LanguageQuery.activeLanguage)).toBe('es');
  });

  it('restores and applies the preferred language', async () => {
    languageService.preferredLanguage.mockReturnValue('en');

    await firstValueFrom(store.dispatch(new RestoreLanguage()));

    expect(languageService.apply).toHaveBeenCalledWith('en');
    expect(store.selectSnapshot(LanguageQuery.activeLanguage)).toBe('en');
  });

  it('applies and stores a language change', async () => {
    await firstValueFrom(store.dispatch(new ChangeLanguage('en')));

    expect(languageService.apply).toHaveBeenCalledWith('en');
    expect(store.selectSnapshot(LanguageQuery.activeLanguage)).toBe('en');
  });
});
