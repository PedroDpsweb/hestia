import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TRANSLOCO_LOADER, TranslocoLoader, provideTransloco } from '@jsverse/transloco';
import { Store, provideStore } from '@ngxs/store';
import { readFileSync } from 'node:fs';
import { firstValueFrom, of } from 'rxjs';
import { AuthService } from '@kernel/auth/services/auth.service';
import { RestoreSession } from '@kernel/auth/store/auth.actions';
import { AuthStore } from '@kernel/auth/store/auth.store';
import { LanguageStore } from '@kernel/language/store/language.store';
import { SupabaseService } from '@kernel/supabase/services/supabase.service';
import { aSignedInUser } from '@test/builders/signed-in-user.builder';
import { appRoutes } from './app.routes';

describe('Hestia navigation', () => {
  const dwelling = { id: 'dwelling-id', name: 'Vivienda de prueba', cadastral_reference: null };
  const document = {
    id: 'document-id',
    title: 'Nota simple sintética.pdf',
    mime_type: 'application/pdf',
  };
  const auth = {
    currentUser: vi.fn(),
    consumeReturnPath: vi.fn(),
    onUserChange: vi.fn(),
  };
  const from = vi.fn((table: string) => {
    const result = { data: table === 'documents' ? [document] : [dwelling], error: null };
    return {
      select: () => ({
        eq: () => ({
          is: () => ({
            order: () => ({ order: () => ({ throwOnError: async () => result }) }),
            limit: () => ({ throwOnError: async () => result }),
          }),
        }),
        order: async () => result,
      }),
    };
  });
  const loader: TranslocoLoader = {
    getTranslation: (path) =>
      of(JSON.parse(readFileSync(`public/assets/i18n/${path}.json`, 'utf8'))),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(appRoutes, withComponentInputBinding()),
        provideStore([AuthStore, LanguageStore]),
        provideTransloco({ config: { availableLangs: ['es'], defaultLang: 'es', prodMode: true } }),
        { provide: TRANSLOCO_LOADER, useValue: loader },
        { provide: AuthService, useValue: auth },
        { provide: SupabaseService, useValue: { client: { from } } },
      ],
    });
  });

  it('retains the protected link, then shows the authenticated navigation and owner documents', async () => {
    auth.currentUser.mockResolvedValue(null);
    auth.consumeReturnPath.mockReturnValue(null);
    const store = TestBed.inject(Store);
    await firstValueFrom(store.dispatch(new RestoreSession()));
    const harness = await RouterTestingHarness.create('/dwellings');
    const router = TestBed.inject(Router);
    expect(router.url).toBe('/sign-in?returnTo=%2Fdwellings');
    expect(from).not.toHaveBeenCalled();

    auth.currentUser.mockResolvedValue(aSignedInUser());
    auth.consumeReturnPath.mockReturnValue('/dwellings');
    await firstValueFrom(store.dispatch(new RestoreSession()));
    await harness.navigateByUrl('/');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(router.url).toBe('/dwellings');
    expect(harness.routeNativeElement?.textContent).toContain('Vivienda de prueba');

    const menu = harness.routeNativeElement?.querySelector('nav');
    const documentsLink = menu?.querySelector<HTMLAnchorElement>('a[href="/documents"]');
    expect(documentsLink).toBeTruthy();
    documentsLink?.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(router.url).toBe('/documents');
    expect(harness.routeNativeElement?.textContent).toContain('Nota simple sintética.pdf');

    await harness.navigateByUrl('/dwelling');
    expect(router.url).toBe('/dwellings');
    await harness.navigateByUrl('/');
    expect(router.url).toBe('/');
    expect(harness.routeNativeElement?.querySelector('app-home')).toBeTruthy();
  });
});
