import { CdkDrag, CdkDropList } from '@angular/cdk/drag-drop';
import { By } from '@angular/platform-browser';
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
    cadastral_reference: null as string | null,
  };
  const floorId = '10000000-0000-4000-8000-000000000002';
  const secondFloorId = '10000000-0000-4000-8000-000000000003';
  const dwellingPath = '/dwellings/' + dwelling.id;
  const roomsPath = dwellingPath + '/rooms';
  const roomPath = dwellingPath + '/floors/' + floorId + '/rooms/room-id';
  let listedDwellings: (typeof dwelling)[];
  let dwellingRemoved: boolean;
  const electricity = { id: 'synthetic-electricity', name: 'Luz', dwelling_id: dwelling.id };
  const internet = { id: 'synthetic-internet', name: 'Internet', dwelling_id: dwelling.id };
  const emptyGroup = { id: 'synthetic-empty', name: 'Sin facturas', dwelling_id: dwelling.id };
  const economyInvoices = [
    {
      id: 'ordinary',
      expense_group_id: electricity.id,
      amount_cents: 4210,
      issued_on: '2026-11-10',
      filename: 'luz.pdf',
    },
    {
      id: 'notice',
      expense_group_id: electricity.id,
      amount_cents: 2390,
      period_start: '2026-10-01',
      owner_email_notice: true,
      filename: null,
    },
    {
      id: 'original-linked',
      expense_group_id: internet.id,
      amount_cents: 1450,
      period_start: '2026-12-01',
      owner_email_notice: true,
      filename: null,
      invoice_notice_originals: { filename: 'internet.pdf', sha256: '0'.repeat(64) },
    },
  ];
  let economyReadFails: boolean;
  let rooms: { id: string; name: string }[];
  const readDemo = vi.fn();
  const rpc = vi.fn((name: string) =>
    name === 'navi_demo_expenses'
      ? readDemo()
      : { throwOnError: async () => ({ data: [{ id: floorId, name: 'Main floor' }] }) },
  );
  const document = {
    id: 'document-id',
    title: 'Nota simple sintética.pdf',
    mime_type: 'application/pdf',
  };
  const secondDocument = {
    id: 'second-document-id',
    title: 'Plano sintético.pdf',
    mime_type: 'application/pdf',
  };
  const auth = {
    currentUser: vi.fn(),
    consumeReturnPath: vi.fn(),
    onUserChange: vi.fn(),
  };
  const from = vi.fn((table: string) => {
    const paged = (data: object[]) => ({
      order: () => ({ range: async () => ({ data, error: null }) }),
    });
    if (table === 'expense_groups')
      return { select: () => paged([electricity, internet, emptyGroup]) };
    if (table === 'invoices') {
      return {
        select: () => ({
          order: () => ({
            range: () => ({
              overrideTypes: async () =>
                economyReadFails
                  ? { data: null, error: new Error('Synthetic failure') }
                  : { data: economyInvoices, error: null },
            }),
          }),
        }),
      };
    }
    const result = {
      data:
        table === 'documents' ? [document, secondDocument] : dwellingRemoved ? [] : listedDwellings,
      error: null,
    };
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
        in: async () => ({ data: [], error: null }),
        eq: (column: string, id: string) =>
          column === 'parent_id'
            ? fields === 'id'
              ? { data: [], error: null }
              : {
                  eq: () => ({
                    order: () => ({
                      order: () => ({
                        throwOnError: async () => {
                          expect([floorId, secondFloorId]).toContain(id);
                          return { data: id === floorId ? rooms : [] };
                        },
                      }),
                    }),
                  }),
                }
            : {
                ...paged(result.data),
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
      update: ({
        name,
        cadastral_reference,
      }: {
        name: string;
        cadastral_reference?: string | null;
      }) => ({
        eq: (column: string, value: string) =>
          column === 'id'
            ? {
                eq: () => ({
                  is: () =>
                    writeResult(() => {
                      expect(value).toBe(dwelling.id);
                      dwelling.name = name;
                      dwelling.cadastral_reference = cadastral_reference ?? null;
                      return dwelling;
                    }),
                }),
              }
            : mutateRoom((id) => {
                const room = rooms.find((row) => row.id === id)!;
                room.name = name;
                return room;
              }).eq(column, value),
      }),
      delete: () => ({
        eq: (column: string, value: string) =>
          column === 'id'
            ? {
                eq: () => ({
                  is: () =>
                    writeResult(() => {
                      expect(value).toBe(dwelling.id);
                      dwellingRemoved = true;
                      return { id: value };
                    }),
                }),
              }
            : mutateRoom((id) => {
                rooms = rooms.filter((room) => room.id !== id);
                return { id };
              }).eq(column, value),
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
    dwelling.name = 'Vivienda de prueba';
    dwelling.cadastral_reference = null;
    dwellingRemoved = false;
    economyReadFails = false;
    listedDwellings = [dwelling];
    TestBed.configureTestingModule({
      providers: [
        provideRouter(appRoutes, withComponentInputBinding()),
        provideStore([AuthStore, LanguageStore]),
        provideTransloco({ config: { availableLangs: ['es'], defaultLang: 'es', prodMode: true } }),
        { provide: TRANSLOCO_LOADER, useValue: loader },
        { provide: AuthService, useValue: auth },
        {
          provide: SupabaseService,
          useValue: { client: { from, rpc, storage: { from: () => ({}) } } },
        },
      ],
    });
  });

  it('keeps dwelling order and shows historical totals only on the unfiltered Economy routes', async () => {
    const owner = aSignedInUser();
    const garage = { ...dwelling, id: '10000000-0000-4000-8000-000000000099', name: 'Garaje' };
    const storageKey = 'hestia:card-order:v1:' + owner.id + ':dwellings';
    listedDwellings = [dwelling, garage];
    auth.currentUser.mockResolvedValue(owner);
    auth.consumeReturnPath.mockReturnValue(null);
    await firstValueFrom(TestBed.inject(Store).dispatch(new RestoreSession()));
    localStorage.setItem(storageKey, JSON.stringify([garage.id, dwelling.id]));
    try {
      const harness = await RouterTestingHarness.create('/dwellings');
      const list = () => harness.routeNativeElement!.querySelector('app-dwellings')!;
      const visibleOrder = () =>
        [...list().querySelectorAll('.record h2')].map((title) => title.textContent?.trim());
      await vi.waitFor(() => {
        harness.detectChanges();
        expect(visibleOrder()).toEqual([garage.name, dwelling.name]);
      });

      expect(list().querySelector('.historical-total')).toBeNull();
      await harness.navigateByUrl('/economy/dwellings');
      await harness.fixture.whenStable();
      harness.detectChanges();

      await vi.waitFor(() => {
        harness.detectChanges();
        expect(visibleOrder()).toEqual([garage.name, dwelling.name]);
      });
      expect(list().querySelectorAll('app-space-order-handle')).toHaveLength(2);
      expect(list().querySelector('button.space-add-button')?.textContent).toContain(
        'Añadir vivienda',
      );
      expect(list().querySelector('a.space-detail-action')?.getAttribute('href')).toBe(
        '/economy/dwellings/' + garage.id,
      );
      expect(list().querySelector('.space-breadcrumb a')?.getAttribute('href')).toBe('/economy');

      const amounts = () =>
        [...harness.routeNativeElement!.querySelectorAll('.historical-total strong')].map((value) =>
          value.textContent?.trim(),
        );
      expect(amounts()).toEqual([
        expect.stringMatching(/0[.,]00/),
        expect.stringMatching(/80[.,]50/),
      ]);
      await harness.navigateByUrl('/economy/dwellings/' + dwelling.id);
      await vi.waitFor(() => {
        harness.detectChanges();
        expect(amounts()).toEqual([
          expect.stringMatching(/80[.,]50/),
          expect.stringMatching(/66[.,]00/),
          expect.stringMatching(/14[.,]50/),
          expect.stringMatching(/0[.,]00/),
        ]);
      });
      await harness.navigateByUrl(
        '/economy/dwellings/' + dwelling.id + '/expenses/' + electricity.id,
      );
      await vi.waitFor(() => {
        harness.detectChanges();
        expect(amounts()).toEqual([expect.stringMatching(/66[.,]00/)]);
      });

      await harness.navigateByUrl('/economy');
      await vi.waitFor(() => {
        harness.detectChanges();
        expect(harness.routeNativeElement?.querySelector('input[type="month"]')).not.toBeNull();
      });
      const month =
        harness.routeNativeElement!.querySelector<HTMLInputElement>('input[type="month"]')!;
      month.value = '2026-11';
      month.dispatchEvent(new Event('input'));
      await vi.waitFor(() => {
        harness.detectChanges();
        expect(harness.routeNativeElement?.querySelector('.total strong')?.textContent).toMatch(
          /42[.,]10/,
        );
      });
      expect(amounts()).toEqual([]);

      economyReadFails = true;
      await harness.navigateByUrl('/economy/dwellings');
      await harness.fixture.whenStable();
      harness.detectChanges();
      expect(visibleOrder()).toEqual([garage.name, dwelling.name]);
      expect(amounts()).toEqual([]);
    } finally {
      localStorage.removeItem(storageKey);
    }
  });

  it('retains the Navi link through sign-in and renders only the read-only demo RPC', async () => {
    const path = '/demo/navi-expenses';
    auth.currentUser.mockResolvedValue(null);
    auth.consumeReturnPath.mockReturnValue(null);
    const store = TestBed.inject(Store);
    await firstValueFrom(store.dispatch(new RestoreSession()));
    const harness = await RouterTestingHarness.create(path);
    const router = TestBed.inject(Router);
    expect(router.url).toBe('/sign-in?returnTo=%2Fdemo%2Fnavi-expenses');
    expect(readDemo).not.toHaveBeenCalled();

    auth.currentUser.mockResolvedValue(aSignedInUser());
    auth.consumeReturnPath.mockReturnValue(path);
    readDemo.mockResolvedValue({
      status: 200,
      data: [
        {
          id: 'demo-expense',
          kind: 'utility',
          description: 'Electricidad ficticia',
          amount: '10.00',
          currency: 'EUR',
          period_start: '2026-11-01',
          period_end: '2026-11-30',
        },
      ],
      error: null,
    });
    await firstValueFrom(store.dispatch(new RestoreSession()));
    await harness.navigateByUrl('/');
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(router.url).toBe(path);
      expect(harness.routeNativeElement?.textContent).toContain('Demo de gastos de Navi');
      expect(harness.routeNativeElement?.textContent).toContain('Electricidad ficticia');
    });
    expect(rpc).toHaveBeenCalledWith('navi_demo_expenses');
    expect(from).not.toHaveBeenCalled();

    readDemo.mockResolvedValue({ status: 403, data: null, error: { message: 'Demo unavailable' } });
    (
      harness.routeNativeElement?.querySelector('app-navi-demo button') as HTMLButtonElement
    ).click();
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(harness.routeNativeElement?.textContent).toContain(
        'no está disponible para esta cuenta',
      );
      expect(harness.routeNativeElement?.textContent).not.toContain('Electricidad ficticia');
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
    const documents = harness.routeNativeElement?.querySelector('app-documents');
    expect(documents?.hasAttribute('data-flat-space-view')).toBe(true);
    expect(documents?.querySelector('nav [aria-current="page"]')?.textContent?.trim()).toBe(
      'Documentos',
    );
    expect(documents?.querySelector('.document-format')?.textContent?.trim()).toBe('PDF');
    expect(documents?.querySelector('.document-download')?.getAttribute('aria-label')).toBe(
      'Descargar Nota simple sintética.pdf',
    );

    await harness.navigateByUrl('/dwelling');
    expect(router.url).toBe('/dwellings');
    await harness.navigateByUrl('/');
    expect(router.url).toBe('/');
    expect(harness.routeNativeElement?.querySelector('app-home')).toBeTruthy();
  });
  it('reorders documents and restores the account preference when reopening the list', async () => {
    const owner = aSignedInUser();
    const key = `hestia:card-order:v1:${owner.id}:documents`;
    localStorage.removeItem(key);
    try {
      auth.currentUser.mockResolvedValue(owner);
      auth.consumeReturnPath.mockReturnValue(null);
      await firstValueFrom(TestBed.inject(Store).dispatch(new RestoreSession()));
      const harness = await RouterTestingHarness.create('/documents');
      const visibleOrder = () =>
        Array.from(harness.routeNativeElement!.querySelectorAll('app-documents .record h2'), (h) =>
          h.textContent?.trim(),
        );
      await harness.fixture.whenStable();
      harness.detectChanges();

      expect(visibleOrder()).toEqual([document.title, secondDocument.title]);
      expect(
        harness.routeNativeElement!.querySelector(
          'app-documents .record:last-child app-space-order-handle .order-grip',
        ),
      ).toBeTruthy();
      const list = harness
        .routeDebugElement!.query(By.directive(CdkDropList))
        .injector.get(CdkDropList);
      const item = harness
        .routeDebugElement!.queryAll(By.directive(CdkDrag))[1]
        .injector.get(CdkDrag);
      list.dropped.emit({
        previousIndex: 1,
        currentIndex: 0,
        item,
        container: list,
        previousContainer: list,
        isPointerOverContainer: true,
        distance: { x: 0, y: -50 },
        dropPoint: { x: 0, y: 0 },
        event: new MouseEvent('mouseup'),
      });
      harness.detectChanges();
      expect(visibleOrder()).toEqual([secondDocument.title, document.title]);
      expect(localStorage.getItem(key)).toBe(JSON.stringify([secondDocument.id, document.id]));

      await harness.navigateByUrl('/');
      await harness.navigateByUrl('/documents');
      await harness.fixture.whenStable();
      harness.detectChanges();
      expect(visibleOrder()).toEqual([secondDocument.title, document.title]);
    } finally {
      localStorage.removeItem(key);
    }
  });

  it('keeps the active floor when returning from a room in a multi-floor dwelling', async () => {
    const roomId = '10000000-0000-4000-8000-000000000004';
    const detailPath = `${dwellingPath}/floors/${floorId}/rooms/${roomId}`;
    const defaultRpc = rpc.getMockImplementation()!;
    rpc.mockImplementation(() => ({
      throwOnError: async () => ({
        data: [
          { id: floorId, name: 'Main floor' },
          { id: secondFloorId, name: 'Second floor' },
        ],
      }),
    }));
    try {
      auth.currentUser.mockResolvedValue(aSignedInUser());
      auth.consumeReturnPath.mockReturnValue(null);
      rooms = [{ id: roomId, name: 'Cocina' }];
      await firstValueFrom(TestBed.inject(Store).dispatch(new RestoreSession()));
      const harness = await RouterTestingHarness.create(detailPath);
      await harness.fixture.whenStable();
      harness.detectChanges();
      expect(harness.routeNativeElement?.querySelector('app-rooms h1')?.textContent?.trim()).toBe(
        'Cocina',
      );
      harness.routeNativeElement
        ?.querySelector<HTMLAnchorElement>(`a[href="${dwellingPath}?floor=${floorId}"]`)
        ?.click();
      await harness.fixture.whenStable();
      harness.detectChanges();
      const floorTabs = () =>
        Array.from(harness.routeNativeElement!.querySelectorAll<HTMLButtonElement>('.floor-tab'));
      expect(floorTabs().map((tab) => tab.textContent?.trim())).toEqual([
        'Main floor',
        'Second floor',
      ]);
      expect(floorTabs().map((tab) => tab.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
      expect(harness.routeNativeElement?.textContent).toContain('Cocina');

      floorTabs()[1].click();
      await harness.fixture.whenStable();
      harness.detectChanges();
      expect(TestBed.inject(Router).url).toBe(dwellingPath + '?floor=' + secondFloorId);
      expect(floorTabs().map((tab) => tab.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
      expect(harness.routeNativeElement?.textContent).toContain('Todavía no hay estancias');
      expect(harness.routeNativeElement?.textContent).not.toContain('Cocina');

      await harness.navigateByUrl(
        detailPath.replace(floorId, '10000000-0000-4000-8000-000000000005'),
      );
      await harness.fixture.whenStable();
      harness.detectChanges();
      expect(harness.routeNativeElement?.querySelector('[role="alert"]')?.textContent).toContain(
        'Esta estancia no está disponible.',
      );
      expect(harness.routeNativeElement?.textContent).not.toContain('Cocina');

      await harness.navigateByUrl(dwellingPath + '/floors?floor=' + secondFloorId);
      await harness.fixture.whenStable();
      harness.detectChanges();
      const management = harness.routeNativeElement!;
      expect(management.querySelector('.floor-tabs')).toBeNull();
      expect(
        Array.from(management.querySelectorAll('.floor-card h2'), (h) => h.textContent?.trim()),
      ).toEqual(['Main floor', 'Second floor']);
      expect(management.querySelector('nav [aria-current="page"]')?.textContent?.trim()).toBe(
        'Plantas',
      );
      expect(
        management.querySelector(`nav a[href="${dwellingPath}?floor=${secondFloorId}"]`),
      ).toBeTruthy();

      const dialog = management.querySelector<HTMLDialogElement>('dialog')!;
      dialog.showModal = () => dialog.setAttribute('open', '');
      dialog.close = () => dialog.removeAttribute('open');
      const trash = management.querySelector<HTMLButtonElement>(
        '.floor-delete[aria-label="Borrar Main floor"]',
      )!;
      await vi.waitFor(() => {
        harness.detectChanges();
        expect(trash.disabled).toBe(false);
      });
      trash.click();
      await vi.waitFor(() => {
        harness.detectChanges();
        expect(dialog.open).toBe(true);
      });
      expect(dialog.textContent).toContain('«Main floor»');
      expect(dialog.textContent).toContain('Estancias que se borrarán: 1');
      expect(rpc).not.toHaveBeenCalledWith('delete_dwelling_floor', expect.anything());
      dialog.querySelector<HTMLButtonElement>('[data-cancel]')!.click();
      expect(dialog.open).toBe(false);
    } finally {
      rpc.mockImplementation(defaultRpc);
    }
  });

  it('edits and deletes a dwelling only from its own detail', async () => {
    auth.currentUser.mockResolvedValue(aSignedInUser());
    auth.consumeReturnPath.mockReturnValue(null);
    await firstValueFrom(TestBed.inject(Store).dispatch(new RestoreSession()));
    const harness = await RouterTestingHarness.create(dwellingPath);
    const page = harness.routeNativeElement!;
    const getAction = (selector: string) => page.querySelector<HTMLButtonElement>(selector);
    for (const dialog of page.querySelectorAll<HTMLDialogElement>('app-dwelling-dialogs dialog')) {
      dialog.showModal = () => dialog.setAttribute('open', '');
      dialog.close = () => dialog.removeAttribute('open');
    }
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(getAction('.dwelling-edit')?.disabled).toBe(false);
    });
    getAction('.dwelling-edit')!.click();
    harness.detectChanges();
    const form = page.querySelector<HTMLFormElement>('app-dwelling-dialogs form')!;
    const name = form.querySelector<HTMLInputElement>('input[formControlName="name"]')!;
    expect(name.value).toBe('Vivienda de prueba');
    name.value = 'Casa renombrada';
    name.dispatchEvent(new Event('input'));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(page.querySelector('app-rooms h1')?.textContent?.trim()).toBe('Casa renombrada');
    });

    await vi.waitFor(() => {
      harness.detectChanges();
      expect(getAction('.dwelling-delete')?.disabled).toBe(false);
    });
    getAction('.dwelling-delete')!.click();
    harness.detectChanges();
    const confirmation = page.querySelector<HTMLDialogElement>(
      'dialog[aria-labelledby="dwelling-delete-title"]',
    )!;
    expect(confirmation.open).toBe(true);
    expect(confirmation.textContent).toContain('Casa renombrada');
    confirmation.querySelector<HTMLButtonElement>('button[autofocus]')!.click();
    expect(dwellingRemoved).toBe(false);
    getAction('.dwelling-delete')!.click();
    harness.detectChanges();
    confirmation.querySelector<HTMLButtonElement>('button[mat-flat-button]')!.click();
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(dwellingRemoved).toBe(true);
      expect(TestBed.inject(Router).url).toBe('/dwellings');
    });
  });

  it('opens the dwelling, manages rooms, and returns from a room detail', async () => {
    auth.currentUser.mockResolvedValue(null);
    auth.consumeReturnPath.mockReturnValue(null);
    const store = TestBed.inject(Store);
    const router = TestBed.inject(Router);
    await firstValueFrom(store.dispatch(new RestoreSession()));
    const harness = await RouterTestingHarness.create(roomsPath);
    expect(router.parseUrl(router.url).queryParams['returnTo']).toBe(dwellingPath);
    expect(rpc).not.toHaveBeenCalled();

    auth.currentUser.mockResolvedValue(aSignedInUser());
    auth.consumeReturnPath.mockReturnValue(dwellingPath);
    await firstValueFrom(store.dispatch(new RestoreSession()));
    await harness.navigateByUrl('/');
    await settle();
    expect(router.url).toBe(dwellingPath);
    expect(rpc).toHaveBeenCalledWith('list_dwelling_floors', { dwelling_id: dwelling.id });
    await waitForText('Todavía no hay estancias');

    await harness.navigateByUrl('/dwellings');
    await settle();
    const link = harness.routeNativeElement?.querySelector<HTMLAnchorElement>(
      `a[href="${dwellingPath}"]`,
    );
    expect(link?.getAttribute('aria-label')).toBe('Detalle de Vivienda de prueba');
    link?.click();
    await settle();
    expect(router.url).toBe(dwellingPath);

    await waitForText('Todavía no hay estancias');
    expect(harness.routeNativeElement?.querySelector('app-rooms .floor-tabs')).toBeNull();
    const dialog = harness.routeNativeElement!.querySelector<HTMLDialogElement>('dialog')!;
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => dialog.removeAttribute('open');
    await clickButton('Añadir estancia');
    await setName(' Cocina ');
    await clickButton('Guardar', dialog);
    await waitForText('Cocina');
    expect(rooms).toEqual([{ id: 'room-id', name: 'Cocina' }]);

    const roomLink = harness.routeNativeElement?.querySelector<HTMLAnchorElement>(
      `a[href="${roomPath}"]`,
    );
    expect(roomLink?.getAttribute('aria-label')).toBe('Detalle de Cocina');
    expect(roomLink?.closest('.record')?.querySelector('.room-edit, .room-delete')).toBeNull();
    roomLink?.click();
    await settle();
    expect(router.url).toBe(roomPath);
    await waitForText('Planta: Main floor');
    const roomDialog = harness.routeNativeElement!.querySelector<HTMLDialogElement>('dialog')!;
    roomDialog.showModal = () => roomDialog.setAttribute('open', '');
    roomDialog.close = () => roomDialog.removeAttribute('open');
    await clickButton('Editar');
    expect(roomDialog.querySelector('h2')?.textContent?.trim()).toBe('Editar estancia');
    expect(roomDialog.querySelector('input')?.value).toBe('Cocina');
    await setName('Comedor', roomDialog);
    await clickButton('Guardar', roomDialog);
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(harness.routeNativeElement?.querySelector('app-rooms h1')?.textContent?.trim()).toBe(
        'Comedor',
      );
    });

    await clickButton('Borrar');
    await clickButton('Cancelar', roomDialog);
    expect(rooms).toHaveLength(1);
    expect(router.url).toBe(roomPath);

    await clickButton('Borrar');
    await clickButton('Borrar', roomDialog);
    await waitForText('Todavía no hay estancias');
    expect(router.url).toBe(dwellingPath + '?floor=' + floorId);
    expect(rooms).toHaveLength(0);
    await harness.navigateByUrl(roomPath);
    await settle();
    await waitForText('Esta estancia no está disponible.');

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
        (candidate) =>
          candidate.getAttribute('aria-label') === label || candidate.textContent?.trim() === label,
      );
      expect(button).toBeTruthy();
      button?.click();
      await settle();
    }

    async function setName(name: string, activeDialog = dialog) {
      const input = activeDialog.querySelector<HTMLInputElement>('input')!;
      input.value = name;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await settle();
    }
  });
});
