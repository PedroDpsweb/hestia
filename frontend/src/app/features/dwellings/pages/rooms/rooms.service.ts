import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '@kernel/supabase/services/supabase.service';

export interface Room {
  id: string;
  name: string;
}

export interface Floor {
  id: string;
  name: string;
}

@Injectable()
export class RoomsService {
  private readonly client = inject(SupabaseService).client;

  async load(dwellingId: string, selectedFloorId?: string) {
    const { data: dwelling } = await this.client
      .from('spaces')
      .select('name,cadastral_reference')
      .eq('id', dwellingId)
      .eq('kind', 'dwelling')
      .is('parent_id', null)
      .single()
      .throwOnError();
    const { data: floorRows } = await this.client
      .rpc('list_dwelling_floors', { dwelling_id: dwellingId })
      .throwOnError();
    const floors = floorRows as Floor[];
    const floorId =
      floors.find(({ id }) => id === selectedFloorId)?.id ??
      (floors.length === 1 ? floors[0].id : null);

    return {
      dwellingName: dwelling.name as string,
      cadastralReference: dwelling.cadastral_reference as string | null,
      floors,
      floorId,
      rooms: floorId ? await this.loadRooms(floorId) : [],
    };
  }

  private async loadRooms(floorId: string) {
    const { data } = await this.client
      .from('spaces')
      .select('id,name')
      .eq('parent_id', floorId)
      .eq('kind', 'room')
      .order('name')
      .order('id')
      .throwOnError();
    return data as Room[];
  }

  async saveFloor(dwellingId: string, id: string | null, name: string) {
    const write =
      id === null
        ? this.client.from('spaces').insert({ kind: 'floor', parent_id: dwellingId, name })
        : this.client
            .from('spaces')
            .update({ name })
            .eq('parent_id', dwellingId)
            .eq('kind', 'floor')
            .eq('id', id);
    const { data } = await write.select('id,name').single().throwOnError();
    return data as Floor;
  }

  async deleteFloor(dwellingId: string, id: string, name: string, roomIds: string[]) {
    await this.client
      .rpc('delete_dwelling_floor', {
        dwelling_id: dwellingId,
        floor_id: id,
        confirmed_name: name,
        confirmed_rooms: roomIds,
      })
      .throwOnError();
  }

  async save(floorId: string, id: string | null, name: string) {
    const write =
      id === null
        ? this.client.from('spaces').insert({ kind: 'room', parent_id: floorId, name })
        : this.client
            .from('spaces')
            .update({ name })
            .eq('parent_id', floorId)
            .eq('kind', 'room')
            .eq('id', id);
    const { data } = await write.select('id,name').single().throwOnError();
    return data as Room;
  }

  async delete(floorId: string, id: string) {
    await this.client
      .from('spaces')
      .delete()
      .eq('parent_id', floorId)
      .eq('kind', 'room')
      .eq('id', id)
      .select('id')
      .single()
      .throwOnError();
  }
}
