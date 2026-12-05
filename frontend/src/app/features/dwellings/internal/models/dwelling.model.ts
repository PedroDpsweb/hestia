export interface DwellingDetails {
  name: string;
  cadastralReference: string | null;
}

export interface Dwelling extends DwellingDetails {
  id: string;
}

export interface SaveDwellingDetails extends DwellingDetails {
  notaSimple?: File;
}

export interface DwellingDocument {
  id: string;
  title: string;
  mimeType: string;
  createdAt: string;
}
