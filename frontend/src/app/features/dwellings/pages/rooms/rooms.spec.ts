import { readFileSync } from 'node:fs';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Actions, Store } from '@ngxs/store';
import { EMPTY } from 'rxjs';
import { floorsRoutes, roomDetailRoutes, roomsRoutes } from './rooms.routes';
import { INITIAL_ROOMS_STATE } from './rooms.state';

describe('Dwelling spaces navigation', () => {
  const page = signal({
    ...INITIAL_ROOMS_STATE,
    dwellingId: 'home',
    dwellingName: 'Casa',
    cadastralReference: 'REFERENCE',
    floors: [{ id: 'floor', name: 'Planta principal' }],
    floorId: 'floor',
    rooms: [{ id: 'room', name: 'Cocina' }],
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: {
            es: {
              dwellings: JSON.parse(readFileSync('public/assets/i18n/dwellings/es.json', 'utf8')),
            },
          },
          translocoConfig: { availableLangs: ['es'], defaultLang: 'es' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideRouter(
          [
            { ...roomsRoutes[0], path: 'dwellings/:dwellingId', providers: [] },
            {
              ...roomDetailRoutes[0],
              path: 'dwellings/:dwellingId/floors/:detailFloorId/rooms/:roomId',
              providers: [],
            },
            { ...floorsRoutes[0], path: 'dwellings/:dwellingId/floors', providers: [] },
          ],
          withComponentInputBinding(),
        ),
        { provide: Store, useValue: { selectSignal: () => page, dispatch: vi.fn() } },
        { provide: Actions, useValue: EMPTY },
      ],
    });
  });

  it('shows the dwelling and its rooms, with floor management on its own screen', async () => {
    const harness = await RouterTestingHarness.create('/dwellings/home');
    const rooms = harness.routeNativeElement!;
    expect(rooms.hasAttribute('data-flat-space-view')).toBe(true);
    const breadcrumb = rooms.querySelector('.space-breadcrumb')!;
    expect(breadcrumb.querySelector('a')?.getAttribute('href')).toBe('/dwellings');
    expect(breadcrumb.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('Casa');
    expect(breadcrumb.nextElementSibling).toBe(rooms.querySelector('header'));
    expect(rooms.hasAttribute('data-contained-page')).toBe(false);
    expect(rooms.querySelector('.space-panel, .space-scroll')).toBeNull();
    expect(rooms.querySelector('h1')?.textContent?.trim()).toBe('Casa');
    expect(rooms.querySelector('h2')?.textContent?.trim()).toBe('Estancias');
    expect(rooms.textContent).toContain('Referencia catastral: REFERENCE');
    expect(rooms.querySelector('a[href^="/dwellings/home/floors?"]')?.textContent).toContain(
      'Gestionar plantas',
    );
    const detail = rooms.querySelector(
      'a[mat-flat-button][href="/dwellings/home/floors/floor/rooms/room"]',
    );
    expect(detail?.textContent?.trim()).toBe('');
    expect(detail?.getAttribute('aria-label')).toBe('Detalle de Cocina');
    expect(detail?.querySelector('app-space-icon[icon="chevronRight"]')).not.toBeNull();
    expect(rooms.querySelector('.record h3 a')).toBeNull();
    expect(rooms.querySelector('.record .room-edit, .record .room-delete')).toBeNull();
    expect(rooms.querySelector('.floor-tabs')).toBeNull();
    const addRoom = rooms.querySelector<HTMLButtonElement>(
      'button[mat-stroked-button].space-add-button',
    );
    expect(addRoom?.querySelector('.space-add-label')?.textContent?.trim()).toBe('Añadir estancia');
    expect(addRoom?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(addRoom?.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(2);

    expect(rooms.textContent).not.toContain('Añadir planta');
    expect(rooms.textContent).not.toContain('Renombrar planta');

    await harness.navigateByUrl('/dwellings/home/floors');
    const floors = harness.routeNativeElement!;
    expect(floors.hasAttribute('data-flat-space-view')).toBe(true);
    expect(floors.querySelector('.space-panel, .space-scroll, .floor-tabs')).toBeNull();
    const floorBreadcrumb = floors.querySelector('.space-breadcrumb')!;
    expect(floorBreadcrumb.querySelector('a[href="/dwellings/home"]')?.textContent?.trim()).toBe(
      'Casa',
    );
    expect(floorBreadcrumb.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe(
      'Plantas',
    );
    expect(floorBreadcrumb.nextElementSibling).toBe(floors.querySelector('header'));
    expect(floors.querySelector('h1')?.textContent?.trim()).toBe('Plantas');
    const addFloor = floors.querySelector('.space-add-button');
    expect(addFloor?.textContent?.trim()).toBe('Añadir planta');
    expect(addFloor?.querySelector('app-space-icon[icon="stairs"]')).not.toBeNull();
    expect(addFloor?.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(2);
    const floorCard = floors.querySelector('.floor-card');
    expect(floorCard?.querySelector('h2')?.textContent?.trim()).toBe('Planta principal');
    expect(floorCard?.querySelector('.floor-edit')?.getAttribute('aria-label')).toBe(
      'Renombrar Planta principal',
    );
    expect(floorCard?.querySelector('.floor-delete')).toBeNull();
  });
});
