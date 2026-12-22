const { Pool } = require('pg');

const connection = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : {
      host: process.env.DB_HOST || 'localhost',
      port: process.env.DB_PORT || 5432,
      database: process.env.DB_NAME || 'boutique_manager',
      user: process.env.DB_USER || 'boutique',
      password: process.env.DB_PASSWORD || 'boutique123',
    };

const pool = new Pool({
  ...connection,
  max: 20, idleTimeoutMillis: 30000,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});

function initDB() {
  pool.query(`
    CREATE TABLE IF NOT EXISTS tenants (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT, phone TEXT, plan TEXT DEFAULT 'trial', active INTEGER DEFAULT 1, createdAt BIGINT DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT);
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, tenantId TEXT, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL, name TEXT NOT NULL, role TEXT DEFAULT 'vendeur', shopId TEXT, createdAt BIGINT DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT, active INTEGER DEFAULT 1);
    CREATE TABLE IF NOT EXISTS shops (id TEXT PRIMARY KEY, tenantId TEXT, name TEXT NOT NULL, address TEXT, currency TEXT DEFAULT 'CDF', createdAt BIGINT DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT);
    CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, tenantId TEXT, name TEXT NOT NULL, sku TEXT NOT NULL, category TEXT, price NUMERIC NOT NULL, costPrice NUMERIC DEFAULT 0, minStock INTEGER DEFAULT 5, unit TEXT DEFAULT 'pce', taxRate NUMERIC DEFAULT 0, image TEXT, createdAt BIGINT DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT, updatedAt BIGINT DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT);
    CREATE TABLE IF NOT EXISTS shop_products (id TEXT PRIMARY KEY, tenantId TEXT, shopId TEXT NOT NULL, productId TEXT NOT NULL, stock INTEGER DEFAULT 0, price NUMERIC, UNIQUE(shopId, productId));
    CREATE TABLE IF NOT EXISTS sales (id TEXT PRIMARY KEY, tenantId TEXT, shopId TEXT NOT NULL, sellerId TEXT NOT NULL, clientId TEXT, total NUMERIC NOT NULL, paymentMethod TEXT NOT NULL, status TEXT DEFAULT 'synced', timestamp BIGINT DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT);
    CREATE TABLE IF NOT EXISTS sale_items (id TEXT PRIMARY KEY, saleId TEXT NOT NULL, productId TEXT NOT NULL, productName TEXT, qty INTEGER NOT NULL, price NUMERIC NOT NULL, tax NUMERIC DEFAULT 0);
    CREATE TABLE IF NOT EXISTS stock_movements (id TEXT PRIMARY KEY, tenantId TEXT, productId TEXT NOT NULL, shopId TEXT NOT NULL, type TEXT NOT NULL, qty INTEGER NOT NULL, reason TEXT, userId TEXT, timestamp BIGINT DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT);
    CREATE TABLE IF NOT EXISTS customers (id TEXT PRIMARY KEY, tenantId TEXT, shopId TEXT NOT NULL, name TEXT NOT NULL, phone TEXT, email TEXT, address TEXT, notes TEXT, totalSpent NUMERIC DEFAULT 0, visitCount INTEGER DEFAULT 0, createdAt BIGINT DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT);
    CREATE TABLE IF NOT EXISTS expenses (id TEXT PRIMARY KEY, tenantId TEXT, shopId TEXT NOT NULL, category TEXT NOT NULL, description TEXT, amount NUMERIC NOT NULL, date BIGINT DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT, userId TEXT);
    CREATE TABLE IF NOT EXISTS online_orders (id TEXT PRIMARY KEY, tenantId TEXT, shopId TEXT NOT NULL, customerName TEXT, customerPhone TEXT, customerAddress TEXT, items TEXT NOT NULL, total NUMERIC NOT NULL, status TEXT DEFAULT 'pending', createdAt BIGINT DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT);
    CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, tenantId TEXT, shopId TEXT, amount NUMERIC NOT NULL, phone TEXT, provider TEXT DEFAULT 'mpesa', status TEXT DEFAULT 'pending', reference TEXT, transactionId TEXT, description TEXT, userId TEXT, createdAt BIGINT DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT);
  `).then(() => {
    console.log('✅ PostgreSQL tables OK (multi-tenant)');
    return pool.query('SELECT COUNT(*) as count FROM users');
  }).then(r => {
    if (parseInt(r.rows[0].count) === 0) {
      const bcrypt = require('bcryptjs');
      const { v4: uuidv4 } = require('uuid');
      const tenantId = uuidv4();
      const shopId = uuidv4();
      pool.query('INSERT INTO tenants (id,name,email) VALUES ($1,$2,$3)', [tenantId, 'Boutique Démo', 'demo@boutique.cd']);
      pool.query('INSERT INTO shops (id,tenantId,name,address,currency) VALUES ($1,$2,$3,$4,$5)', [shopId, tenantId, 'Boutique Principale', 'Lubumbashi', 'CDF']);
      pool.query('INSERT INTO users (id,tenantId,email,password,name,role,shopId) VALUES ($1,$2,$3,$4,$5,$6,$7)', [uuidv4(), tenantId, 'admin@boutique.cd', bcrypt.hashSync('admin123',10), 'Administrateur', 'admin', shopId]);
      pool.query('INSERT INTO users (id,tenantId,email,password,name,role,shopId) VALUES ($1,$2,$3,$4,$5,$6,$7)', [uuidv4(), tenantId, 'vendeur@boutique.cd', bcrypt.hashSync('vendeur123',10), 'Vendeur', 'vendeur', shopId]);
      console.log('✅ Tenant démo + admin créés');
    }
  }).catch(e => console.error('DB init error:', e));
  return pool;
}

module.exports = { initDB, pool };
