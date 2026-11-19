export type PaymentMethod = 'debito' | 'efectivo' | 'tarjeta_credito';

export interface LocalAccount {
  id: string;
  userId: string;
  name: string;
  accountType: string;
  currentBalance: string; // Representación exacta decimal '10000.00'
  status: 'active' | 'archived';
  updatedAt: string;
}

export interface LocalCreditCard {
  id: string;
  userId: string;
  bank: string;
  name: string;
  lastFour: string;
  creditLimit: string;
  currentBalance: string;
  cutDay: number;
  status: 'active' | 'archived';
  updatedAt: string;
}

export interface LocalTransaction {
  id: string; // 'tx_loc_<UUID>' en local o 'tx_<hex>' tras sincronizar
  clientTxId: string;
  userId: string;
  accountId?: string | null;
  cardId?: string | null;
  categoryId?: string | null;
  type: string;
  amount: string;
  description: string;
  merchant?: string;
  paymentMethod: PaymentMethod;
  date: string;
  status: 'pending' | 'synchronized' | 'rejected' | 'conflict';
  createdAt: string;
}

export interface SyncMutation {
  mutationId: string;
  idempotencyKey: string;
  entityName: string;
  operationType: 'CREATE' | 'UPDATE' | 'DELETE';
  payloadJson: string;
  retryCount: number;
  status: 'pending' | 'in_flight' | 'failed' | 'conflict';
  createdAt: string;
}

export interface CreateExpensePayload {
  clientTxId?: string;
  accountId?: string | null;
  cardId?: string | null;
  categoryId?: string | null;
  amount: string;
  description: string;
  merchant?: string;
  paymentMethod: PaymentMethod;
  date: string;
}

export interface SyncResponseItem {
  clientTxId: string;
  serverTxId: string;
  status: string;
  updatedAccountBalance?: string | null;
  updatedCardDebt?: string | null;
  updatedAvailableCredit?: string | null;
}
