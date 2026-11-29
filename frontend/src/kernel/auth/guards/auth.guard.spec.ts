import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { Store } from '@ngxs/store';
import { authGuard } from './auth.guard';

describe('authGuard', () => {
  const store = { selectSnapshot: vi.fn() };
  let router: Router;

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Store, useValue: store }],
    });
    router = TestBed.inject(Router);
  });

  it('allows signed-in users', () => {
    store.selectSnapshot.mockReturnValue(true);

    const result = TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );

    expect(result).toBe(true);
  });

  it('redirects signed-out users to the sign-in page', () => {
    store.selectSnapshot.mockReturnValue(false);

    const result = TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );

    expect(router.serializeUrl(result as UrlTree)).toBe('/sign-in');
  });
});
