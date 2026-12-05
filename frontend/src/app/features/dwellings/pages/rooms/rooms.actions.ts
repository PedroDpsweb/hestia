export class LoadRooms {
  static readonly type = '[Rooms] Load rooms';
  constructor(
    readonly dwellingId: string,
    readonly floorId?: string,
  ) {}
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

export class SaveFloor {
  static readonly type = '[Rooms] Save floor';
  constructor(
    readonly dwellingId: string,
    readonly id: string | null,
    readonly name: string,
  ) {}
}

export class DeleteFloor {
  static readonly type = '[Rooms] Delete floor';
  constructor(
    readonly dwellingId: string,
    readonly id: string,
    readonly name: string,
    readonly roomIds: string[],
  ) {}
}
