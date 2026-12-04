export interface DwellingDetails {
  name: string;
  cadastralReference: string | null;
}

export interface Dwelling extends DwellingDetails {
  id: string;
}
