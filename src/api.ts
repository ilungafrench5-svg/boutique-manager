const API_URL = '/api';

// ─── TOKEN MANAGEMENT ─────────────────────────────────────────────

function getToken(): string | null {
  return localStorage.getItem('pos_token');
}

function setToken(token: string) {
  localStorage.setItem('pos_token', token);
}

function removeToken() {
  localStorage.removeItem('pos_token');
  localStorage.removeItem('pos_user');
}

// ─── FETCH HELPER ─────────────────────────────────────────────────

async function apiFetch(endpoint: string, options: RequestInit = {}) {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };
  
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  
  const res = await fetch(`${API_URL}${endpoint}`, { ...options, headers });
  
  if (res.status === 401) {
    removeToken();
    window.location.reload();
    throw new Error('Session expirée');
  }
  
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Erreur serveur' }));
    throw new Error(err.error || 'Erreur serveur');
  }
  
  return res.json();
}

// ─── AUTH ──────────────────────────────────────────────────────────

export async function login(email: string, password: string) {
  const data = await apiFetch('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  setToken(data.token);
  localStorage.setItem('pos_user', JSON.stringify(data.user));
  return data;
}

export async function register(businessName: string, ownerName: string, email: string, password: string) {
  const data = await apiFetch('/tenants/register', {
    method: 'POST',
    body: JSON.stringify({ businessName, ownerName, email, password }),
  });
  setToken(data.token);
  localStorage.setItem('pos_user', JSON.stringify(data.user));
  return data;
}

export function logout() {
  removeToken();
  window.location.reload();
}

export function getCurrentUser() {
  const saved = localStorage.getItem('pos_user');
  return saved ? JSON.parse(saved) : null;
}

export function isLoggedIn() {
  return !!getToken();
}

// ─── PRODUCTS ──────────────────────────────────────────────────────

export async function getProducts(shopId?: string, search?: string) {
  const params = new URLSearchParams();
  if (shopId) params.set('shopId', shopId);
  if (search) params.set('search', search);
  return apiFetch(`/products?${params}`);
}

export async function getProduct(id: string) {
  return apiFetch(`/products/${id}`);
}

export async function createProduct(product: any) {
  return apiFetch('/products', {
    method: 'POST',
    body: JSON.stringify(product),
  });
}

export async function updateProduct(id: string, product: any) {
  return apiFetch(`/products/${id}`, {
    method: 'PUT',
    body: JSON.stringify(product),
  });
}

export async function deleteProduct(id: string) {
  return apiFetch(`/products/${id}`, { method: 'DELETE' });
}

export async function copyProducts(fromShopId: string, toShopId: string) {
  return apiFetch('/products/copy', {
    method: 'POST',
    body: JSON.stringify({ fromShopId, toShopId }),
  });
}

// ─── SALES ─────────────────────────────────────────────────────────

export async function getSales(shopId?: string, limit?: number) {
  const params = new URLSearchParams();
  if (shopId) params.set('shopId', shopId);
  if (limit) params.set('limit', String(limit));
  return apiFetch(`/sales?${params}`);
}

export async function createSale(sale: { items: any[], total: number, paymentMethod: string, shopId?: string }) {
  return apiFetch('/sales', {
    method: 'POST',
    body: JSON.stringify(sale),
  });
}

export async function getSalesStats(shopId?: string) {
  const params = new URLSearchParams();
  if (shopId) params.set('shopId', shopId);
  return apiFetch(`/sales/stats?${params}`);
}

// ─── STOCK ─────────────────────────────────────────────────────────

export async function getStockMovements(productId?: string, limit?: number) {
  const params = new URLSearchParams();
  if (productId) params.set('productId', productId);
  if (limit) params.set('limit', String(limit));
  return apiFetch(`/stock/movements?${params}`);
}

export async function createStockMovement(movement: any) {
  return apiFetch('/stock/movements', {
    method: 'POST',
    body: JSON.stringify(movement),
  });
}

export async function getLowStock() {
  return apiFetch('/stock/low');
}

// ─── SHOPS ─────────────────────────────────────────────────────────

export async function getShops() {
  return apiFetch('/shops');
}

export async function createShop(shop: any) {
  return apiFetch('/shops', {
    method: 'POST',
    body: JSON.stringify(shop),
  });
}

// ─── USERS ─────────────────────────────────────────────────────────

export async function getUsers() {
  return apiFetch('/users');
}

export async function createUser(user: any) {
  return apiFetch('/users', {
    method: 'POST',
    body: JSON.stringify(user),
  });
}

// ─── CUSTOMERS ─────────────────────────────────────────────────────

export async function getCustomers(shopId?: string, search?: string) {
  const params = new URLSearchParams();
  if (shopId) params.set('shopId', shopId);
  if (search) params.set('search', search);
  return apiFetch(`/customers?${params}`);
}

export async function createCustomer(customer: any) {
  return apiFetch('/customers', {
    method: 'POST',
    body: JSON.stringify(customer),
  });
}

export async function updateCustomer(id: string, customer: any) {
  return apiFetch(`/customers/${id}`, {
    method: 'PUT',
    body: JSON.stringify(customer),
  });
}

export async function deleteCustomer(id: string) {
  return apiFetch(`/customers/${id}`, { method: 'DELETE' });
}

// ─── EXPENSES ──────────────────────────────────────────────────────

export async function getExpenses(shopId?: string) {
  const params = new URLSearchParams();
  if (shopId) params.set('shopId', shopId);
  return apiFetch(`/expenses?${params}`);
}

export async function getExpensesStats(shopId?: string) {
  const params = new URLSearchParams();
  if (shopId) params.set('shopId', shopId);
  return apiFetch(`/expenses/stats?${params}`);
}

export async function createExpense(expense: any) {
  return apiFetch('/expenses', {
    method: 'POST',
    body: JSON.stringify(expense),
  });
}

export async function deleteExpense(id: string) {
  return apiFetch(`/expenses/${id}`, { method: 'DELETE' });
}

// ─── ONLINE ORDERS ─────────────────────────────────────────────────

export async function getOnlineOrders(shopId?: string, status?: string) {
  const params = new URLSearchParams();
  if (shopId) params.set('shopId', shopId);
  if (status) params.set('status', status);
  return apiFetch(`/online/orders?${params}`);
}

export async function updateOrderStatus(id: string, status: string) {
  return apiFetch(`/online/orders/${id}/status`, {
    method: 'PUT',
    body: JSON.stringify({ status }),
  });
}

// ─── SMS ───────────────────────────────────────────────────────────

export async function sendSMS(to: string, message: string, customerId?: string) {
  return apiFetch('/sms/send', {
    method: 'POST',
    body: JSON.stringify({ to, message, customerId }),
  });
}

export async function sendBulkSMS(phones: string[], message: string) {
  return apiFetch('/sms/bulk', {
    method: 'POST',
    body: JSON.stringify({ phones, message }),
  });
}

// ─── PAYMENTS (Mobile Money) ──────────────────────────────────────

export async function initiatePayment(data: { amount: number, phone: string, provider?: string, description?: string }) {
  return apiFetch('/payments/initiate', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function getPayments(shopId?: string) {
  const params = new URLSearchParams();
  if (shopId) params.set('shopId', shopId);
  return apiFetch(`/payments?${params}`);
}
