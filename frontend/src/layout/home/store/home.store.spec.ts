import { TestBed } from '@angular/core/testing';
import { Store, provideStore } from '@ngxs/store';
import { firstValueFrom } from 'rxjs';
import { SupabaseService } from '@kernel/supabase/services/supabase.service';
import { CheckForDwellings } from './home.actions';
import { HomeQuery } from './home.query';
import { HomeStore } from './home.store';

describe('HomeStore', () => {
  const request = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    is: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    throwOnError: vi.fn(),
  };
  let store: Store;

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        provideStore([HomeStore]),
        { provide: SupabaseService, useValue: { client: { from: () => request } } },
      ],
    });
    store = TestBed.inject(Store);
  });

  it.each([
    [[], false],
    [[{ id: 'dwelling-id' }], true],
  ])('checks only whether an owned root dwelling exists', async (data, hasDwellings) => {
    request.throwOnError.mockResolvedValue({ data });

    await firstValueFrom(store.dispatch(new CheckForDwellings()));

    expect(request.select).toHaveBeenCalledWith('id');
    expect(request.eq).toHaveBeenCalledWith('kind', 'dwelling');
    expect(request.is).toHaveBeenCalledWith('parent_id', null);
    expect(request.limit).toHaveBeenCalledWith(1);
    expect(store.selectSnapshot(HomeQuery.hasDwellings)).toBe(hasDwellings);
  });

  it('does not treat a failed query as an empty list', async () => {
    request.throwOnError.mockRejectedValue(new Error('Offline'));

    await firstValueFrom(store.dispatch(new CheckForDwellings()));

    expect(store.selectSnapshot(HomeQuery.hasDwellings)).toBeNull();
    expect(store.selectSnapshot(HomeQuery.isLoading)).toBe(false);
    expect(store.selectSnapshot(HomeQuery.error)).toBe('Offline');
  });
});
