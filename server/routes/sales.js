const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { authMiddleware } = require('../middleware/auth');
const router = express.Router();
router.use(authMiddleware);

router.get('/', async (req, res) => {
  try {
    const { shopId, limit } = req.query;
    let sql = 'SELECT * FROM sales WHERE tenantId=$1';
    const params = [req.tenantId];
    if (shopId) { params.push(shopId); sql += ` AND shopId=$${params.length}`; }
    sql += ' ORDER BY timestamp DESC';
    if (limit) { params.push(parseInt(limit)); sql += ` LIMIT $${params.length}`; }
    const sales = (await req.pool.query(sql, params)).rows;
    for (const sale of sales) {
      sale.items = (await req.pool.query('SELECT * FROM sale_items WHERE saleId=$1', [sale.id])).rows;
    }
    res.json(sales);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/', async (req, res) => {
  try {
    const { items, total, paymentMethod, shopId, clientId } = req.body;
    const saleId = uuidv4();
    const sid = shopId || req.user.shopId;
    await req.pool.query('INSERT INTO sales (id,tenantId,shopId,sellerId,total,paymentMethod) VALUES ($1,$2,$3,$4,$5,$6)', [saleId, req.tenantId, sid, req.user.id, total, paymentMethod]);
    for (const item of items) {
      const p = (await req.pool.query('SELECT name FROM products WHERE id=$1', [item.productId])).rows[0];
      await req.pool.query('INSERT INTO sale_items (id,saleId,productId,productName,qty,price,tax) VALUES ($1,$2,$3,$4,$5,$6,$7)', [uuidv4(), saleId, item.productId, p?.name, item.qty, item.price, item.tax||0]);
      await req.pool.query('UPDATE shop_products SET stock=stock-$1 WHERE productId=$2 AND shopId=$3', [item.qty, item.productId, sid]);
      await req.pool.query('INSERT INTO stock_movements (id,tenantId,productId,shopId,type,qty,reason,userId) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [uuidv4(), req.tenantId, item.productId, sid, 'sale', -item.qty, `Vente #${saleId.slice(0,8)}`, req.user.id]);
    }
    const sale = (await req.pool.query('SELECT * FROM sales WHERE id=$1', [saleId])).rows[0];
    sale.items = (await req.pool.query('SELECT * FROM sale_items WHERE saleId=$1', [saleId])).rows;
    res.status(201).json(sale);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/stats', async (req, res) => {
  try {
    const { shopId } = req.query;
    let where = 'WHERE 1=1';
    const params = [];
    if (shopId) { params.push(shopId); where += ` AND shopId=$${params.length}`; }
    const stats = (await req.pool.query(`SELECT COUNT(*) as "totalSales", COALESCE(SUM(total),0) as revenue, COALESCE(AVG(total),0) as "avgBasket" FROM sales ${where}`, params)).rows[0];
    res.json(stats);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
