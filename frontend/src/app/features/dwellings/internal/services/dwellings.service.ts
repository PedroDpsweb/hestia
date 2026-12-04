import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '@kernel/supabase/services/supabase.service';
import { DwellingDetails } from '@app/features/dwellings/internal/models/dwelling.model';

const dwellingColumns = 'id,name,cadastral_reference';

interface DwellingRow {
  id: string;
  name: string;
  cadastral_reference: string | null;
}

function toDwelling(row: DwellingRow) {
  return { id: row.id, name: row.name, cadastralReference: row.cadastral_reference };
}

@Injectable()
export class DwellingsService {
  private readonly client = inject(SupabaseService).client;

  async list() {
    const { data } = await this.client
      .from('spaces')
      .select(dwellingColumns)
      .eq('kind', 'dwelling')
      .is('parent_id', null)
      .order('created_at')
      .order('id')
      .throwOnError();

    return data.map(toDwelling);
  }

  async save(details: DwellingDetails, id: string | null) {
    const values = { name: details.name, cadastral_reference: details.cadastralReference };
    const spaces = this.client.from('spaces');
    const write =
      id === null
        ? spaces.insert({ ...values, kind: 'dwelling', parent_id: null })
        : spaces.update(values).eq('id', id).eq('kind', 'dwelling').is('parent_id', null);
    const { data } = await write.select(dwellingColumns).single().throwOnError();

    return toDwelling(data);
  }

  async delete(id: string) {
    await this.client
      .from('spaces')
      .delete()
      .eq('id', id)
      .eq('kind', 'dwelling')
      .is('parent_id', null)
      .select('id')
      .single()
      .throwOnError();
  }
}
