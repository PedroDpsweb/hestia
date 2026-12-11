import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { Store } from '@ngxs/store';
import { of } from 'rxjs';
import { SignInAsNavi, SignInWithGoogle } from '@kernel/auth/store/auth.actions';
import { SignIn } from './sign-in';

describe('SignIn', () => {
  const store = {
    dispatch: vi.fn(() => of(undefined)),
    selectSignal: vi.fn(() => () => null),
  };

  const route = { snapshot: { queryParamMap: convertToParamMap({}) } };

  beforeEach(() => {
    vi.clearAllMocks();
    route.snapshot.queryParamMap = convertToParamMap({ returnTo: '/dwellings' });
    TestBed.overrideComponent(SignIn, { set: { template: '' } });
    TestBed.configureTestingModule({
      imports: [SignIn],
      providers: [
        { provide: Store, useValue: store },
        { provide: ActivatedRoute, useValue: route },
        { provide: Router, useValue: { navigateByUrl: vi.fn() } },
      ],
    });
  });

  it('passes the requested route when starting Google sign-in', () => {
    const component = TestBed.createComponent(SignIn).componentInstance;

    component.signIn();

    expect(store.dispatch).toHaveBeenCalledWith(new SignInWithGoogle('/dwellings'));
  });
  it('only submits the Navi form from the trial route and clears the input', () => {
    route.snapshot.queryParamMap = convertToParamMap({ trial: 'navi' });
    const component = TestBed.createComponent(SignIn).componentInstance;
    const input = document.createElement('input');
    input.value = crypto.randomUUID();
    expect(component.naviTrial).toBe(true);

    component.signInAsNavi(new SubmitEvent('submit'), input);

    expect(input.value).toBe('');
    expect(store.dispatch).toHaveBeenCalledWith(expect.any(SignInAsNavi));
  });
});
