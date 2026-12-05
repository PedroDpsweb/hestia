import { Room } from './rooms.service';

export interface RoomsStateModel {
  version: number;
  dwellingId: string | null;
  dwellingName: string | null;
  floorId: string | null;
  rooms: Room[];
  isLoading: boolean;
  error: { key: string } | null;
}

export const INITIAL_ROOMS_STATE: RoomsStateModel = {
  version: 0,
  dwellingId: null,
  dwellingName: null,
  floorId: null,
  rooms: [],
  isLoading: false,
  error: null,
};
