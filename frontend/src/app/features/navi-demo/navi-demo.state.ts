export interface DemoExpense {
  id: string;
  kind: 'tax' | 'fee' | 'utility' | 'insurance_premium' | 'other';
  description: string;
  amount: string;
  currency: string;
  period_start: string;
  period_end: string;
}

export interface NaviDemoState {
  request: 'loading' | 'ready' | 'unavailable' | 'failed';
  expenses: DemoExpense[];
}

export const initialNaviDemoState: NaviDemoState = { request: 'loading', expenses: [] };
