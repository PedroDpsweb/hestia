import { readFileSync } from 'node:fs';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { Store } from '@ngxs/store';
import { SignOut } from '@kernel/auth/store/auth.actions';
import { AuthQuery } from '@kernel/auth/store/auth.query';
import { ChangeLanguage } from '@kernel/language/store/language.actions';
import { Language } from '@kernel/language/models/language.model';
import { LanguageQuery } from '@kernel/language/store/language.query';
import { aSignedInUser } from '@test/builders/signed-in-user.builder';
import { Shell } from './shell';

@Component({
  template:
    '<select aria-label="Floor"><option value="lower">Lower</option><option value="upper">Upper</option></select>',
})
class RoomsRouteStub {}

function translations(language: Language) {
  return JSON.parse(readFileSync('public/assets/i18n/' + language + '.json', 'utf8'));
}

describe('Shell', () => {
  const language = signal<Language>('es');
  const user = signal(aSignedInUser());
  const dispatch = vi.fn((action: unknown) => {
    if (action instanceof ChangeLanguage) {
      language.set(action.payload);
      TestBed.inject(TranslocoService).setActiveLang(action.payload);
    }
  });

  beforeEach(() => {
    dispatch.mockClear();
    language.set('es');
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { es: translations('es'), en: translations('en') },
          translocoConfig: {
            availableLangs: ['es', 'en'],
            defaultLang: 'es',
            reRenderOnLangChange: true,
          },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideRouter([
          { path: 'outside', component: RoomsRouteStub },
          {
            path: '',
            component: Shell,
            children: [
              { path: '', pathMatch: 'full', component: RoomsRouteStub },
              { path: 'dwellings', component: RoomsRouteStub },
              { path: 'documents', component: RoomsRouteStub },
              { path: 'dwellings/:id/rooms', component: RoomsRouteStub },
            ],
          },
        ]),
        {
          provide: Store,
          useValue: {
            dispatch,
            selectSignal: (query: unknown) => {
              if (query === AuthQuery.user) return user;
              if (query === LanguageQuery.activeLanguage) return language;
              return signal(null);
            },
          },
        },
      ],
    });
  });

  it('uses one primary navigation beside Home and marks the current section', async () => {
    const harness = await RouterTestingHarness.create('/dwellings');
    const shell = harness.routeNativeElement!;
    expect(shell.querySelectorAll('nav')).toHaveLength(1);
    const navigation = shell.querySelector('nav')!;
    const home = shell.querySelector<HTMLAnchorElement>('.shell-home')!;
    expect(navigation.previousElementSibling).toBe(home);
    expect(home.querySelector('.shell-home-label')?.textContent?.trim()).toBe('Inicio');
    const [dwellings, documents] = navigation.querySelectorAll<HTMLAnchorElement>('a');
    expect(dwellings.textContent?.trim()).toBe('Viviendas');
    expect(documents.textContent?.trim()).toBe('Documentos');
    expect(dwellings.getAttribute('aria-current')).toBe('page');
    expect(documents.hasAttribute('aria-current')).toBe(false);
    expect(navigation.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(2);

    documents.click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(TestBed.inject(Router).url).toBe('/documents');
    expect(dwellings.hasAttribute('aria-current')).toBe(false);
    expect(documents.getAttribute('aria-current')).toBe('page');

    home.click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(TestBed.inject(Router).url).toBe('/');
    expect(home.getAttribute('aria-current')).toBe('page');
    expect(documents.hasAttribute('aria-current')).toBe(false);
  });

  it('switches modes in place, keeps focus and floor selection, and resets with a new shell', async () => {
    const url = '/dwellings/test-home/rooms';
    const harness = await RouterTestingHarness.create(url);
    const shell = harness.routeNativeElement!;
    const mode = shell.querySelector<HTMLButtonElement>('.shell-mode')!;
    const floor = shell.querySelector<HTMLSelectElement>('select[aria-label="Floor"]')!;
    const router = TestBed.inject(Router);

    expect(mode.getAttribute('aria-label')).toBe('Modo de vista, Hogar');

    async function openModeMenu() {
      mode.click();
      harness.detectChanges();
      await harness.fixture.whenStable();
      return document.querySelector<HTMLElement>('[role="menu"][aria-label="Modo de vista"]')!;
    }
    floor.value = 'upper';
    mode.focus();

    const initialMenu = await openModeMenu();
    expect(initialMenu.querySelector('[aria-checked="true"]')?.textContent).toContain('Hogar');
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
    Object.defineProperty(escape, 'keyCode', { value: 27 });
    initialMenu.dispatchEvent(escape);
    harness.detectChanges();
    await harness.fixture.whenStable();
    expect(mode.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(mode);

    for (const [value, label, previousLabel] of [
      ['supplies', 'Suministros', 'Hogar'],
      ['automation', 'Domótica', 'Suministros'],
    ]) {
      const menu = await openModeMenu();
      expect(menu.querySelector('[aria-checked="true"]')?.textContent).toContain(previousLabel);
      const option = [...menu.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')].find(
        (item) => item.textContent?.includes(label),
      )!;
      option.click();
      harness.detectChanges();
      await harness.fixture.whenStable();

      expect(shell.getAttribute('data-display-mode')).toBe(value);
      expect(mode.getAttribute('aria-label')).toBe('Modo de vista, ' + label);
      expect(document.activeElement).toBe(mode);
      expect(router.url).toBe(url);
      expect(shell.querySelector('select[aria-label="Floor"]')).toBe(floor);
      expect(floor.value).toBe('upper');
      expect(dispatch).not.toHaveBeenCalled();
    }

    await harness.navigateByUrl('/dwellings');
    expect(harness.routeNativeElement).toBe(shell);
    expect(mode.textContent).toContain('Domótica');

    await harness.navigateByUrl('/outside');
    await harness.navigateByUrl(url);
    expect(harness.routeNativeElement!.getAttribute('data-display-mode')).toBe('home');
  });

  it('changes language and dispatches sign-out from the profile menu', async () => {
    const harness = await RouterTestingHarness.create('/dwellings');
    const shell = harness.routeNativeElement!;
    const profile = shell.querySelector<HTMLButtonElement>('.shell-profile')!;
    expect(profile.textContent!.trim()).toBe('Perfil');
    expect(shell.querySelector('.shell-home')?.getAttribute('aria-label')).toBe('Inicio');

    profile.focus();
    profile.click();
    harness.detectChanges();
    await harness.fixture.whenStable();
    const english = [
      ...document.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'),
    ].find((item) => item.textContent!.includes('English'))!;
    expect(english.getAttribute('aria-checked')).toBe('false');

    english.click();
    harness.detectChanges();
    await harness.fixture.whenStable();

    expect(dispatch).toHaveBeenCalledWith(new ChangeLanguage('en'));
    expect(profile.textContent!.trim()).toBe('Profile');
    expect(shell.querySelector('.shell-mode')?.getAttribute('aria-label')).toBe(
      'Display mode, Home',
    );
    expect(shell.querySelector('.shell-home')?.getAttribute('aria-label')).toBe('Home');
    expect(shell.querySelector('.shell-home-label')?.textContent?.trim()).toBe('Home');
    expect(document.activeElement).toBe(profile);

    profile.click();
    harness.detectChanges();
    await harness.fixture.whenStable();
    expect(
      document.querySelector('[role="menuitemradio"][aria-checked="true"]')?.textContent,
    ).toContain('English');
    const signOut = [...document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].find(
      (item) => item.textContent!.includes('Sign out'),
    )!;
    signOut.click();
    expect(dispatch).toHaveBeenCalledWith(new SignOut());
  });
});
