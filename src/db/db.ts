import Dexie, { type Table } from 'dexie';

export interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  price: number;
  costPrice: number;
  stock: number;
  minStock: number;
  unit: string;
  taxRate: number;
  image?: string;
}

export interface Sale {
  id: string;
  clientId?: string;
  items: SaleItem[];
  total: number;
  paymentMethod: 'cash' | 'card' | 'mobile_money' | 'credit';
  status: 'synced' | 'pending' | 'failed';
  timestamp: number;
  sellerId: string;
  shopId: string;
}

export interface SaleItem {
  productId: string;
  qty: number;
  price: number;
  tax: number;
}

export interface StockMovement {
  id: string;
  productId: string;
  type: 'in' | 'out' | 'sale' | 'return';
  qty: number;
  reason: string;
  timestamp: number;
  userId: string;
}

export class LuminaDB extends Dexie {
  products!: Table<Product>;
  sales!: Table<Sale>;
  stockMovements!: Table<StockMovement>;

  constructor() {
    super('LuminaDB');
    this.version(1).stores({
      products: 'id, sku, category',
      sales: 'id, status, timestamp, sellerId',
      stockMovements: 'id, productId, timestamp'
    });
  }
}

export const db = new LuminaDB();
