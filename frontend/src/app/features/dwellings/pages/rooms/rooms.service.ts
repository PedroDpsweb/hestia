import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '@kernel/supabase/services/supabase.service';

export interface Room {
  id: string;
  name: string;
}

@Injectable()
export class RoomsService {
  private readonly client = inject(SupabaseService).client;

  async load(dwellingId: string) {
    const { data: dwelling } = await this.client
      .from('spaces')
      .select('name')
      .eq('id', dwellingId)
      .eq('kind', 'dwelling')
      .is('parent_id', null)
      .single()
      .throwOnError();
    const { data: floorId } = await this.client
      .rpc('ensure_main_floor', { dwelling_id: dwellingId })
      .throwOnError();
    const { data: rooms } = await this.client
      .from('spaces')
      .select('id,name')
      .eq('parent_id', floorId)
      .eq('kind', 'room')
      .order('name')
      .order('id')
      .throwOnError();
    return {
      dwellingName: dwelling.name as string,
      floorId: floorId as string,
      rooms: rooms as Room[],
    };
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
