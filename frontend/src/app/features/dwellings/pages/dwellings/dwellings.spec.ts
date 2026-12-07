import { CdkDrag, CdkDropList } from '@angular/cdk/drag-drop';
import { Component } from '@angular/core';
import { By } from '@angular/platform-browser';
import { AuthQuery } from '@kernel/auth/store/auth.query';
import { readFileSync } from 'node:fs';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Actions, Store } from '@ngxs/store';
import { EMPTY } from 'rxjs';
import { DwellingsQuery } from '@app/features/dwellings/internal/store/dwellings.query';
import { Dwellings } from './dwellings';

@Component({ template: '' })
class OtherView {}

describe('Dwellings layout', () => {
  const key = 'hestia:card-order:v1:test-owner:dwellings';
  beforeEach(() => localStorage.removeItem(key));
  afterEach(() => localStorage.removeItem(key));

  it('reorders cards in the page and remembers the preference', async () => {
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
        provideRouter([
          { path: 'dwellings', component: Dwellings },
          { path: 'other', component: OtherView },
        ]),
        {
          provide: Store,
          useValue: {
            dispatch: vi.fn(),
            selectSignal: (query: unknown) => {
              if (query === AuthQuery.user) return signal({ id: 'test-owner' });
              if (query === DwellingsQuery.hasLoaded) return signal(true);
              if (query === DwellingsQuery.dwellings) {
                return signal([
                  { id: 'garage', name: 'Garaje', cadastralReference: null },
                  { id: 'home', name: 'Casa', cadastralReference: null },
                ]);
              }
              return signal(false);
            },
          },
        },
        { provide: Actions, useValue: EMPTY },
      ],
    });

    const harness = await RouterTestingHarness.create('/dwellings');
    const page = harness.routeNativeElement!;
    expect(page.hasAttribute('data-flat-space-view')).toBe(true);
    expect(page.hasAttribute('data-contained-page')).toBe(false);
    expect(page.querySelector('.space-panel, .space-scroll')).toBeNull();
    expect(page.querySelector('.record button:not(.order-grip)')).toBeNull();
    const detail = page.querySelector('a[mat-flat-button][href="/dwellings/home"]');
    expect(detail?.textContent?.trim()).toBe('');
    expect(detail?.getAttribute('aria-label')).toBe('Detalle de Casa');
    expect(detail?.querySelector('app-space-icon[icon="chevronRight"]')).not.toBeNull();
    expect(page.querySelector('.record h2 a')).toBeNull();
    expect(page.querySelector('a[href="/dwellings/home/floors"]')).toBeNull();

    expect(page.firstElementChild?.classList.contains('space-breadcrumb')).toBe(true);
    expect(page.querySelector('.space-breadcrumb a')?.getAttribute('href')).toBe('/');

    expect(
      page.querySelector(':scope > .record-list > .record:last-child h2')?.textContent?.trim(),
    ).toBe('Casa');
    expect(page.querySelector('header .space-add-button')?.textContent).toContain(
      'Añadir vivienda',
    );

    const visibleOrder = () =>
      [...harness.routeNativeElement!.querySelectorAll('.record h2')].map((h) =>
        h.textContent?.trim(),
      );
    expect(visibleOrder()).toEqual(['Garaje', 'Casa']);
    expect(page.querySelector('app-space-order-handle .order-grip')).not.toBeNull();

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
    expect(visibleOrder()).toEqual(['Casa', 'Garaje']);
    expect(localStorage.getItem(key)).toBe('["home","garage"]');

    await harness.navigateByUrl('/other');
    await harness.navigateByUrl('/dwellings');
    expect(visibleOrder()).toEqual(['Casa', 'Garaje']);

    const grip = harness.routeNativeElement!.querySelector<HTMLElement>('.order-grip')!;
    grip.click();
    harness.detectChanges();
    await harness.fixture.whenStable();
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(visibleOrder()).toEqual(['Casa', 'Garaje']);
  });
});
