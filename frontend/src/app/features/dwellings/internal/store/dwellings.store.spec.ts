import { TestBed } from '@angular/core/testing';
import { Store, provideStore } from '@ngxs/store';
import { firstValueFrom, Subject } from 'rxjs';
import { DwellingsService } from '@app/features/dwellings/internal/services/dwellings.service';
import { DeleteDwelling, LoadDwellings, SaveDwelling } from './dwellings.actions';
import { DwellingsQuery } from './dwellings.query';
import { DwellingsStore } from './dwellings.store';

describe('DwellingsStore', () => {
  const dwelling = { id: 'dwelling-id', name: 'Test dwelling', cadastralReference: null };
  const service = { list: vi.fn(), save: vi.fn(), delete: vi.fn() };
  let store: Store;

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [provideStore([DwellingsStore]), { provide: DwellingsService, useValue: service }],
    });
    store = TestBed.inject(Store);
  });

  it('distinguishes a failed load from a successfully loaded empty list', async () => {
    service.list.mockRejectedValueOnce(new Error('Connection failed')).mockResolvedValueOnce([]);
    await firstValueFrom(store.dispatch(new LoadDwellings()));
    expect(store.selectSnapshot(DwellingsQuery.hasLoaded)).toBe(false);
    expect(store.selectSnapshot(DwellingsQuery.isLoading)).toBe(false);
    expect(store.selectSnapshot(DwellingsQuery.error)).toBe('Connection failed');

    await firstValueFrom(store.dispatch(new LoadDwellings()));
    expect(store.selectSnapshot(DwellingsQuery.hasLoaded)).toBe(true);
    expect(store.selectSnapshot(DwellingsQuery.dwellings)).toEqual([]);
    expect(store.selectSnapshot(DwellingsQuery.error)).toBeNull();
  });

  it('uses confirmed server rows to create and edit a dwelling', async () => {
    const edited = { ...dwelling, cadastralReference: 'TEST-REFERENCE' };
    service.list.mockResolvedValue([]);
    service.save.mockResolvedValueOnce(dwelling).mockResolvedValueOnce(edited);
    await firstValueFrom(store.dispatch(new LoadDwellings()));
    const details = { name: dwelling.name, cadastralReference: null };
    await firstValueFrom(store.dispatch(new SaveDwelling(details, null)));
    expect(service.save).toHaveBeenCalledWith(details, null);
    expect(store.selectSnapshot(DwellingsQuery.dwellings)).toEqual([dwelling]);

    await firstValueFrom(store.dispatch(new SaveDwelling(edited, dwelling.id)));
    expect(store.selectSnapshot(DwellingsQuery.dwellings)).toEqual([edited]);
  });

  it('reloads after a pending write finishes and ignores a duplicate submit', async () => {
    service.list.mockResolvedValueOnce([]).mockResolvedValueOnce([dwelling]);
    const pending = new Subject<typeof dwelling>();
    service.save.mockReturnValueOnce(firstValueFrom(pending));
    await firstValueFrom(store.dispatch(new LoadDwellings()));

    const details = { name: dwelling.name, cadastralReference: null };
    const save = firstValueFrom(store.dispatch(new SaveDwelling(details, null)));
    const reload = firstValueFrom(store.dispatch(new LoadDwellings()));
    await firstValueFrom(store.dispatch(new SaveDwelling(details, null)));
    expect(service.save).toHaveBeenCalledTimes(1);
    expect(service.list).toHaveBeenCalledTimes(1);

    pending.next(dwelling);
    await Promise.all([save, reload]);
    expect(service.list).toHaveBeenCalledTimes(2);
    expect(store.selectSnapshot(DwellingsQuery.dwellings)).toEqual([dwelling]);
  });

  it('preserves the list on a refused write and removes a dwelling after a confirmed delete', async () => {
    service.list.mockResolvedValue([dwelling]);
    service.save.mockRejectedValue(new Error('Write refused'));
    service.delete
      .mockRejectedValueOnce(new Error('No matching row'))
      .mockResolvedValueOnce(undefined);
    await firstValueFrom(store.dispatch(new LoadDwellings()));

    await firstValueFrom(
      store.dispatch(new SaveDwelling({ name: 'Changed', cadastralReference: null }, 'other-id')),
    );
    expect(store.selectSnapshot(DwellingsQuery.error)).toBe('Write refused');
    expect(store.selectSnapshot(DwellingsQuery.dwellings)).toEqual([dwelling]);

    await firstValueFrom(store.dispatch(new DeleteDwelling(dwelling.id)));
    expect(store.selectSnapshot(DwellingsQuery.error)).toBe('No matching row');
    expect(store.selectSnapshot(DwellingsQuery.dwellings)).toEqual([dwelling]);

    await firstValueFrom(store.dispatch(new DeleteDwelling(dwelling.id)));
    expect(store.selectSnapshot(DwellingsQuery.error)).toBeNull();
    expect(store.selectSnapshot(DwellingsQuery.dwellings)).toEqual([]);
  });
});
