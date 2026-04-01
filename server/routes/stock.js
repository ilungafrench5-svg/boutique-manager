const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { authMiddleware } = require('../middleware/auth');
const router = express.Router();
router.use(authMiddleware);

router.get('/movements', async (req, res) => {
  try {
    const { productId, limit } = req.query;
    let sql = 'SELECT sm.*, p.name as "productName" FROM stock_movements sm JOIN products p ON sm.productId=p.id';
    const params = [];
    if (productId) { params.push(productId); sql += ` WHERE sm.productId=$${params.length}`; }
    sql += ' ORDER BY sm.timestamp DESC';
    if (limit) { params.push(parseInt(limit)); sql += ` LIMIT $${params.length}`; }
    res.json((await req.pool.query(sql, params)).rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/movements', async (req, res) => {
  try {
    const { productId, type, qty, reason, shopId } = req.body;
    const id = uuidv4();
    const sid = shopId || req.user.shopId;
    await req.pool.query('INSERT INTO shop_products (id,shopId,productId,stock) VALUES ($1,$2,$3,0) ON CONFLICT DO NOTHING', [uuidv4(), sid, productId]);
    if (type === 'in') await req.pool.query('UPDATE shop_products SET stock=stock+$1 WHERE productId=$2 AND shopId=$3', [Math.abs(qty), productId, sid]);
    else if (type === 'out' || type === 'sale') await req.pool.query('UPDATE shop_products SET stock=stock-$1 WHERE productId=$2 AND shopId=$3', [Math.abs(qty), productId, sid]);
    else if (type === 'return') await req.pool.query('UPDATE shop_products SET stock=stock+$1 WHERE productId=$2 AND shopId=$3', [Math.abs(qty), productId, sid]);
    await req.pool.query('INSERT INTO stock_movements (id,tenantId,productId,shopId,type,qty,reason,userId) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [id, req.tenantId, productId, sid, type, qty, reason, req.user.id]);
    res.status(201).json({ id, productId, shopId: sid, type, qty, reason });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/low', async (req, res) => {
  try {
    const { shopId } = req.query;
    if (shopId) {
      return res.json((await req.pool.query('SELECT p.*, sp.stock FROM shop_products sp JOIN products p ON sp.productId=p.id WHERE sp.shopId=$1 AND sp.stock<=p.minStock ORDER BY sp.stock ASC', [shopId])).rows);
    }
    res.json((await req.pool.query('SELECT * FROM products WHERE stock<=minStock ORDER BY stock ASC')).rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
