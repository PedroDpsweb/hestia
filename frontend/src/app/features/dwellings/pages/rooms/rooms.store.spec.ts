import { TestBed } from '@angular/core/testing';
import { Store, provideStore } from '@ngxs/store';
import { firstValueFrom } from 'rxjs';
import { DeleteRoom, LoadRooms, SaveRoom } from './rooms.actions';
import { RoomsQuery } from './rooms.query';
import { RoomsService } from './rooms.service';
import { RoomsStore } from './rooms.store';

describe('RoomsStore', () => {
  const service = { load: vi.fn(), save: vi.fn(), delete: vi.fn() };
  const room = { id: 'room', name: 'Kitchen' };
  let store: Store;

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [provideStore([RoomsStore]), { provide: RoomsService, useValue: service }],
    });
    store = TestBed.inject(Store);
  });

  it('uses only the resolved floor and leaves rooms intact if a write fails', async () => {
    service.load.mockResolvedValue({ dwellingName: 'Home', floorId: 'floor', rooms: [] });
    service.save
      .mockResolvedValueOnce(room)
      .mockResolvedValueOnce({ ...room, name: 'Dining room' });
    service.delete.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(undefined);
    await firstValueFrom(store.dispatch(new LoadRooms('home')));
    await firstValueFrom(store.dispatch(new SaveRoom('home', null, 'Kitchen')));
    expect(service.save).toHaveBeenCalledWith('floor', null, 'Kitchen');
    await firstValueFrom(store.dispatch(new SaveRoom('home', 'room', 'Dining room')));
    expect(service.save).toHaveBeenCalledWith('floor', 'room', 'Dining room');

    await firstValueFrom(store.dispatch(new DeleteRoom('different-home', 'room')));
    expect(service.delete).not.toHaveBeenCalled();

    await firstValueFrom(store.dispatch(new DeleteRoom('home', 'room')));
    expect(store.selectSnapshot(RoomsQuery.page).rooms).toEqual([{ ...room, name: 'Dining room' }]);
    expect(store.selectSnapshot(RoomsQuery.page).error?.key).toBe('writeError');

    await firstValueFrom(store.dispatch(new DeleteRoom('home', 'room')));
    expect(service.delete).toHaveBeenLastCalledWith('floor', 'room');
    expect(store.selectSnapshot(RoomsQuery.page).rooms).toEqual([]);
  });

  it('blocks room writes before selecting a floor', async () => {
    service.load.mockResolvedValue({
      dwellingName: 'Home',
      floors: [{ id: 'a' }, { id: 'b' }],
      floorId: null,
      rooms: [],
    });
    await firstValueFrom(store.dispatch(new LoadRooms('home')));
    expect(store.selectSnapshot(RoomsQuery.page).floorId).toBeNull();
    await firstValueFrom(store.dispatch(new SaveRoom('home', null, 'Kitchen')));
    expect(service.save).not.toHaveBeenCalled();
  });
});
