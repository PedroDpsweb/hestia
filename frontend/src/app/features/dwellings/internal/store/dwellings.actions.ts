import { SaveDwellingDetails } from '@app/features/dwellings/internal/models/dwelling.model';

export class LoadDwellings {
  static readonly type = '[Dwellings] Load dwellings';
}

export class SaveDwelling {
  static readonly type = '[Dwellings] Save dwelling';

  constructor(
    readonly details: SaveDwellingDetails,
    readonly id: string | null,
  ) {}
}

export class DeleteDwelling {
  static readonly type = '[Dwellings] Delete dwelling';

  constructor(readonly id: string) {}
}
