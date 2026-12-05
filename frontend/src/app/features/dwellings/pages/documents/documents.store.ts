import { Injectable, inject } from '@angular/core';
import { Action, State, StateContext, createSelector } from '@ngxs/store';
import { DwellingsService } from '../../internal/services/dwellings.service';
import { DwellingDocument } from '../../internal/models/dwelling.model';

export class LoadDwellingDocuments {
  static readonly type = '[Documents] Load documents';
}

export class DownloadDwellingDocument {
  static readonly type = '[Documents] Download document';
  constructor(readonly id: string) {}
}

interface DocumentsStateModel {
  documents: DwellingDocument[];
  isLoading: boolean;
  isDownloading: boolean;
  hasError: boolean;
}

@State<DocumentsStateModel>({
  name: 'dwellingDocuments',
  defaults: { documents: [], isLoading: false, isDownloading: false, hasError: false },
})
@Injectable()
export class DocumentsStore {
  private readonly service = inject(DwellingsService);
  static readonly page = createSelector([DocumentsStore], (state: DocumentsStateModel) => state);

  @Action(LoadDwellingDocuments, { cancelUncompleted: true })
  async load(context: StateContext<DocumentsStateModel>) {
    context.patchState({ documents: [], isLoading: true, hasError: false });
    try {
      context.patchState({ documents: await this.service.getDocuments(), isLoading: false });
    } catch {
      context.patchState({ isLoading: false, hasError: true });
    }
  }

  @Action(DownloadDwellingDocument)
  async download(context: StateContext<DocumentsStateModel>, { id }: DownloadDwellingDocument) {
    if (context.getState().isDownloading) return;
    context.patchState({ isDownloading: true, hasError: false });
    try {
      await this.service.downloadDocument(id);
    } catch {
      context.patchState({ hasError: true });
    } finally {
      context.patchState({ isDownloading: false });
    }
  }
}
