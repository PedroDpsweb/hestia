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
  const dwelling = {
    id: '10000000-0000-4000-8000-000000000001',
    name: 'Vivienda de prueba',
    cadastral_reference: null,
  };
  const floorId = '10000000-0000-4000-8000-000000000002';
  const roomsPath = '/dwellings/' + dwelling.id + '/rooms';
  let rooms: { id: string; name: string }[];
  const rpc = vi.fn(() => ({
    throwOnError: async () => ({ data: [{ id: floorId, name: 'Main floor' }] }),
  }));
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
    const mutateRoom = (mutate: (id: string) => object) => ({
      eq: (column: string, value: string) => {
        expect([column, value]).toEqual(['parent_id', floorId]);
        return {
          eq: () => ({ eq: (_column: string, id: string) => writeResult(() => mutate(id)) }),
        };
      },
    });
    return {
      select: (fields: string) => ({
        eq: (column: string, id: string) =>
          column === 'parent_id'
            ? {
                eq: () => ({
                  order: () => ({
                    order: () => ({
                      throwOnError: async () => {
                        expect(id).toBe(floorId);
                        return { data: rooms };
                      },
                    }),
                  }),
                }),
              }
            : {
                eq: () => ({
                  is: () => ({
                    single: () => ({ throwOnError: async () => ({ data: dwelling }) }),
                  }),
                }),
                is: () => ({
                  order: () => ({ order: () => ({ throwOnError: async () => result }) }),
                  limit: () => ({ throwOnError: async () => result }),
                }),
              },
        order: async () => {
          expect(fields).toContain('title');
          return result;
        },
      }),
      insert: (row: { name: string; kind: string; parent_id: string }) =>
        writeResult(() => {
          expect(row.kind).toBe('room');
          expect(row.parent_id).toBe(floorId);
          const room = { id: 'room-id', name: row.name };
          rooms.push(room);
          return room;
        }),
      update: ({ name }: { name: string }) =>
        mutateRoom((id) => {
          const room = rooms.find((row) => row.id === id)!;
          room.name = name;
          return room;
        }),
      delete: () =>
        mutateRoom((id) => {
          rooms = rooms.filter((room) => room.id !== id);
          return { id };
        }),
    };
  });

  function writeResult(write: () => object) {
    return {
      select: () => ({ single: () => ({ throwOnError: async () => ({ data: write() }) }) }),
    };
  }

  const loader: TranslocoLoader = {
    getTranslation: (path) =>
      of(JSON.parse(readFileSync(`public/assets/i18n/${path}.json`, 'utf8'))),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    rooms = [];
    TestBed.configureTestingModule({
      providers: [
        provideRouter(appRoutes, withComponentInputBinding()),
        provideStore([AuthStore, LanguageStore]),
        provideTransloco({ config: { availableLangs: ['es'], defaultLang: 'es', prodMode: true } }),
        { provide: TRANSLOCO_LOADER, useValue: loader },
        { provide: AuthService, useValue: auth },
        { provide: SupabaseService, useValue: { client: { from, rpc } } },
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
  it('returns to the protected rooms link and supports the room workflow from Viviendas', async () => {
    auth.currentUser.mockResolvedValue(null);
    auth.consumeReturnPath.mockReturnValue(null);
    const store = TestBed.inject(Store);
    const router = TestBed.inject(Router);
    await firstValueFrom(store.dispatch(new RestoreSession()));
    const harness = await RouterTestingHarness.create(roomsPath);
    expect(router.parseUrl(router.url).queryParams['returnTo']).toBe(roomsPath);
    expect(rpc).not.toHaveBeenCalled();

    auth.currentUser.mockResolvedValue(aSignedInUser());
    auth.consumeReturnPath.mockReturnValue(roomsPath);
    await firstValueFrom(store.dispatch(new RestoreSession()));
    await harness.navigateByUrl('/');
    await settle();
    expect(router.url).toBe(roomsPath);
    expect(rpc).toHaveBeenCalledWith('list_dwelling_floors', { dwelling_id: dwelling.id });
    await waitForText('Todavía no hay estancias');

    await harness.navigateByUrl('/dwellings');
    await settle();
    const link = harness.routeNativeElement?.querySelector<HTMLAnchorElement>(
      `a[href="${roomsPath}"]`,
    );
    expect(link?.textContent).toContain('Estancias');
    link?.click();
    await settle();
    expect(router.url).toBe(roomsPath);

    await waitForText('Todavía no hay estancias');
    expect(harness.routeNativeElement?.querySelector('app-rooms select')).toBeNull();
    const dialog = harness.routeNativeElement!.querySelector<HTMLDialogElement>('dialog')!;
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => dialog.removeAttribute('open');
    await clickButton('Añadir estancia');
    await setName(' Cocina ');
    await clickButton('Guardar', dialog);
    await waitForText('Cocina');
    expect(rooms).toEqual([{ id: 'room-id', name: 'Cocina' }]);

    await clickButton('Renombrar');
    await setName('Comedor');
    await clickButton('Guardar', dialog);
    await waitForText('Comedor');

    await clickButton('Borrar');
    await clickButton('Cancelar', dialog);
    expect(rooms).toHaveLength(1);

    await clickButton('Borrar');
    await clickButton('Borrar', dialog);
    await waitForText('Todavía no hay estancias');
    expect(rooms).toHaveLength(0);

    async function waitForText(text: string) {
      await vi.waitFor(() => {
        harness.detectChanges();
        expect(harness.routeNativeElement?.textContent).toContain(text);
      });
    }

    async function settle() {
      await harness.fixture.whenStable();
      harness.detectChanges();
    }

    async function clickButton(label: string, root: ParentNode = harness.routeNativeElement!) {
      const button = Array.from(root.querySelectorAll('button')).find(
        (candidate) => candidate.textContent?.trim() === label,
      );
      expect(button).toBeTruthy();
      button?.click();
      await settle();
    }

    async function setName(name: string) {
      const input = dialog.querySelector<HTMLInputElement>('input')!;
      input.value = name;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await settle();
    }
  });
});
