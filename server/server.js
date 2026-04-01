const express = require('express');
const cors = require('cors');
const path = require('path');
const { initDB, pool } = require('./models/database');

const app = express();
const PORT = process.env.PORT || 3002;

app.use(cors());
app.use(express.json());

// Injecter pool dans les requêtes
app.use((req, res, next) => {
  req.pool = pool;
  next();
});

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/sales', require('./routes/sales'));
app.use('/api/stock', require('./routes/stock'));
app.use('/api/shops', require('./routes/shops'));
app.use('/api/users', require('./routes/users'));
app.use('/api/customers', require('./routes/customers'));
app.use('/api/expenses', require('./routes/expenses'));
app.use('/api/online', require('./routes/online'));
app.use('/api/sms', require('./routes/sms'));
app.use('/api/tenants', require('./routes/tenants'));
app.use('/api/payments', require('./routes/payments'));

// Init DB
initDB();

app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

app.use(express.static(path.join(__dirname, '../dist')));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, '../dist/index.html')));

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`🏪 Boutique Manager API on port ${PORT} (PostgreSQL)`);
});

process.on('SIGTERM', () => { pool.end(); server.close(); });
process.on('SIGINT', () => { pool.end(); server.close(); });
