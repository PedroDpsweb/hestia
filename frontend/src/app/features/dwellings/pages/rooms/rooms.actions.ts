export class LoadRooms {
  static readonly type = '[Rooms] Load rooms';
  constructor(readonly dwellingId: string) {}
}

export class SaveRoom {
  static readonly type = '[Rooms] Save room';
  constructor(
    readonly dwellingId: string,
    readonly id: string | null,
    readonly name: string,
  ) {}
}

export class DeleteRoom {
  static readonly type = '[Rooms] Delete room';
  constructor(
    readonly dwellingId: string,
    readonly id: string,
  ) {}
}
