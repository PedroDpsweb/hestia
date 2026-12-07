import { Floor, Room } from './rooms.service';

export interface RoomsStateModel {
  version: number;
  dwellingId: string | null;
  dwellingName: string | null;
  cadastralReference: string | null;
  floors: Floor[];
  floorId: string | null;
  rooms: Room[];
  isLoading: boolean;
  error: { key: string } | null;
}

export const INITIAL_ROOMS_STATE: RoomsStateModel = {
  version: 0,
  dwellingId: null,
  dwellingName: null,
  cadastralReference: null,
  floors: [],
  floorId: null,
  rooms: [],
  isLoading: false,
  error: null,
};
