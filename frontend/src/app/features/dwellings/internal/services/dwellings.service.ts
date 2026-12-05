import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '@kernel/supabase/services/supabase.service';
import {
  SaveDwellingDetails,
  DwellingDocument,
} from '@app/features/dwellings/internal/models/dwelling.model';

const dwellingColumns = 'id,name,cadastral_reference';

interface DwellingRow {
  id: string;
  name: string;
  cadastral_reference: string | null;
}

function toDwelling(row: DwellingRow) {
  return { id: row.id, name: row.name, cadastralReference: row.cadastral_reference };
}

export const MAX_NOTA_SIMPLE_SIZE = 10 * 1024 * 1024;

export class DwellingDocumentError extends Error {
  constructor(readonly code: 'invalid_pdf' | 'file_too_large') {
    super(code);
  }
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

  async save(details: SaveDwellingDetails, id: string | null) {
    const notaSimple = id === null ? details.notaSimple : undefined;
    let ownerId: string | undefined;
    if (notaSimple) {
      await validateNotaSimple(notaSimple);
      const { data, error } = await this.client.auth.getUser();
      if (error) throw error;
      ownerId = data.user?.id;
      if (!ownerId) throw new Error('No authenticated owner');
    }
    const values = { name: details.name, cadastral_reference: details.cadastralReference };
    const spaces = this.client.from('spaces');
    const write =
      id === null
        ? spaces.insert({ ...values, kind: 'dwelling', parent_id: null })
        : spaces.update(values).eq('id', id).eq('kind', 'dwelling').is('parent_id', null);
    const { data } = await write.select(dwellingColumns).single().throwOnError();

    if (notaSimple && ownerId) await this.attachNotaSimple(ownerId, data.id, notaSimple);
    return toDwelling(data);
  }

  async delete(dwellingId: string): Promise<void> {
    await this.client
      .from('spaces')
      .select('id')
      .eq('id', dwellingId)
      .eq('kind', 'dwelling')
      .is('parent_id', null)
      .single()
      .throwOnError();
    const spaceIds = new Set([dwellingId]);
    const pendingSpaceIds = [dwellingId];
    for (const parentId of pendingSpaceIds) {
      const { data: children, error: childrenError } = await this.client
        .from('spaces')
        .select('id')
        .eq('parent_id', parentId);
      if (childrenError) {
        throw childrenError;
      }
      for (const child of children) {
        if (!spaceIds.has(child.id)) {
          spaceIds.add(child.id);
          pendingSpaceIds.push(child.id);
        }
      }
    }

    const { data: documents, error: documentsError } = await this.client
      .from('documents')
      .select('storage_path')
      .in('space_id', [...spaceIds]);
    if (documentsError) {
      throw documentsError;
    }

    const storagePaths = documents.map((document) => document.storage_path);
    if (storagePaths.length > 0) {
      const { error: storageError } = await this.client.storage
        .from('documents')
        .remove(storagePaths);
      if (storageError) {
        throw storageError;
      }
    }

    await this.client
      .from('spaces')
      .delete()
      .eq('id', dwellingId)
      .eq('kind', 'dwelling')
      .is('parent_id', null)
      .select('id')
      .single()
      .throwOnError();
  }

  async getDocuments(): Promise<DwellingDocument[]> {
    const { data, error } = await this.client
      .from('documents')
      .select('id,title,mime_type,created_at')
      .order('created_at', { ascending: false });
    if (error) {
      throw error;
    }
    return data.map((row) => ({
      id: row.id,
      title: row.title,
      mimeType: row.mime_type,
      createdAt: row.created_at,
    }));
  }

  async downloadDocument(documentId: string): Promise<void> {
    const { data, error } = await this.client
      .from('documents')
      .select('storage_path,title')
      .eq('id', documentId)
      .single();
    if (error) {
      throw error;
    }

    const { data: signedUrl, error: signedUrlError } = await this.client.storage
      .from('documents')
      .createSignedUrl(data.storage_path, 60, { download: data.title });
    if (signedUrlError) {
      throw signedUrlError;
    }

    window.location.assign(signedUrl.signedUrl);
  }

  private async attachNotaSimple(ownerId: string, dwellingId: string, file: File): Promise<void> {
    const storagePath = `${ownerId}/${crypto.randomUUID()}.pdf`;

    try {
      const { error: uploadError } = await this.client.storage
        .from('documents')
        .upload(storagePath, file, { contentType: 'application/pdf', upsert: false });
      if (uploadError) {
        throw uploadError;
      }
      const { error: documentError } = await this.client.from('documents').insert({
        title: file.name,
        storage_path: storagePath,
        mime_type: 'application/pdf',
        space_id: dwellingId,
      });
      if (documentError) {
        throw documentError;
      }
    } catch (error) {
      const cleanupErrors: unknown[] = [];
      try {
        const { error: removeError } = await this.client.storage
          .from('documents')
          .remove([storagePath]);
        if (removeError) {
          cleanupErrors.push(removeError);
        }
      } catch (removeError) {
        cleanupErrors.push(removeError);
      }
      try {
        const { error: dwellingDeleteError } = await this.client
          .from('spaces')
          .delete()
          .eq('id', dwellingId)
          .eq('kind', 'dwelling');
        if (dwellingDeleteError) {
          cleanupErrors.push(dwellingDeleteError);
        }
      } catch (dwellingDeleteError) {
        cleanupErrors.push(dwellingDeleteError);
      }
      if (cleanupErrors.length > 0) {
        throw new AggregateError(cleanupErrors, 'Document attachment cleanup failed', {
          cause: error,
        });
      }
      throw error;
    }
  }
}

async function validateNotaSimple(file: File): Promise<void> {
  if (file.size > MAX_NOTA_SIMPLE_SIZE) {
    throw new DwellingDocumentError('file_too_large');
  }
  if (!file.name.toLowerCase().endsWith('.pdf')) {
    throw new DwellingDocumentError('invalid_pdf');
  }
  const header = await file.slice(0, 1024).text();
  if (!header.includes('%PDF-')) {
    throw new DwellingDocumentError('invalid_pdf');
  }
}
