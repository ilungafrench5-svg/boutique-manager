const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { authMiddleware } = require('../middleware/auth');
const router = express.Router();

router.get('/catalogue', async (req, res) => {
  try {
    const { shopId } = req.query;
    if (!shopId) return res.status(400).json({ error: 'shopId requis' });
    const products = (await req.pool.query('SELECT id,name,sku,category,price,stock,image FROM products p LEFT JOIN shop_products sp ON p.id=sp.productId AND sp.shopId=$1 WHERE COALESCE(sp.stock,0)>0 ORDER BY category,name', [shopId])).rows;
    const shop = (await req.pool.query('SELECT name,address FROM shops WHERE id=$1', [shopId])).rows[0];
    res.json({ shop, products });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/order', async (req, res) => {
  try {
    const { shopId, customerName, customerPhone, customerAddress, items } = req.body;
    if (!shopId || !customerName || !items?.length) return res.status(400).json({ error: 'Champs requis' });
    let total = 0;
    for (const item of items) {
      const p = (await req.pool.query('SELECT price FROM products WHERE id=$1', [item.productId])).rows[0];
      total += (p?.price || 0) * item.qty;
    }
    const id = uuidv4();
    await req.pool.query('INSERT INTO online_orders (id,shopId,customerName,customerPhone,customerAddress,items,total) VALUES ($1,$2,$3,$4,$5,$6,$7)', [id, shopId, customerName, customerPhone, customerAddress, JSON.stringify(items), total]);
    res.status(201).json({ id, total, status: 'pending' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.use(authMiddleware);

router.get('/orders', async (req, res) => {
  try {
    const { shopId, status } = req.query;
    let sql = 'SELECT * FROM online_orders WHERE tenantId=$1';
    const params = [req.tenantId];
    if (shopId) { params.push(shopId); sql += ` AND shopId=$${params.length}`; }
    if (status) { params.push(status); sql += ` AND status=$${params.length}`; }
    sql += ' ORDER BY createdAt DESC';
    const orders = (await req.pool.query(sql, params)).rows;
    orders.forEach(o => { try { o.items = JSON.parse(o.items); } catch {} });
    res.json(orders);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.put('/orders/:id/status', async (req, res) => {
  await req.pool.query('UPDATE online_orders SET status=$1 WHERE id=$2', [req.body.status, req.params.id]);
  res.json({ success: true });
});

module.exports = router;
