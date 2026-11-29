import { TestBed } from '@angular/core/testing';
import { Store } from '@ngxs/store';
import { SignInWithGoogle } from '@kernel/auth/store/auth.actions';
import { SignIn } from './sign-in';

describe('SignIn', () => {
  const store = {
    dispatch: vi.fn(),
    selectSignal: vi.fn(() => () => null),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.overrideComponent(SignIn, { set: { template: '' } });
    TestBed.configureTestingModule({
      imports: [SignIn],
      providers: [{ provide: Store, useValue: store }],
    });
  });

  it('starts Google sign-in', () => {
    const component = TestBed.createComponent(SignIn).componentInstance;

    component.signIn();

    expect(store.dispatch).toHaveBeenCalledWith(expect.any(SignInWithGoogle));
  });
});
