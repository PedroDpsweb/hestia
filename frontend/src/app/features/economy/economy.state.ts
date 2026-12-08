import { EconomyDwelling, ExpenseGroup, Invoice } from './economy.model';

export interface EconomyState {
  dwellings: EconomyDwelling[];
  groups: ExpenseGroup[];
  invoices: Invoice[];
  request: 'loading' | 'ready' | 'failed';
  isSaving: boolean;
  error: string | null;
}

export const initialEconomyState: EconomyState = {
  dwellings: [],
  groups: [],
  invoices: [],
  request: 'loading',
  isSaving: false,
  error: null,
};
