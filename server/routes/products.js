const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { authMiddleware } = require('../middleware/auth');
const router = express.Router();
router.use(authMiddleware);

router.get('/', async (req, res) => {
  try {
    const { shopId, category, search } = req.query;
    const tid = req.tenantId;
    if (shopId) {
      let sql = 'SELECT p.*, COALESCE(sp.stock,0) as stock, COALESCE(sp.price,p.price) as "shopPrice" FROM products p LEFT JOIN shop_products sp ON p.id=sp.productId AND sp.shopId=$1 WHERE p.tenantId=$2';
      const params = [shopId, tid];
      if (category) { params.push(category); sql += ` AND p.category=$${params.length}`; }
      if (search) { params.push(`%${search}%`); sql += ` AND (p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length})`; }
      sql += ' ORDER BY p.name';
      const r = await req.pool.query(sql, params);
      r.rows.forEach(p => p.price = p.shopPrice || p.price);
      return res.json(r.rows);
    }
    let sql = 'SELECT * FROM products WHERE tenantId=$1';
    const params = [tid];
    if (search) { params.push(`%${search}%`); sql += ` AND (name ILIKE $${params.length} OR sku ILIKE $${params.length})`; }
    sql += ' ORDER BY name';
    res.json((await req.pool.query(sql, params)).rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/', async (req, res) => {
  try {
    const { name, sku, category, price, costPrice, stock, minStock, unit, taxRate, shopId } = req.body;
    const id = uuidv4();
    const sid = shopId || req.user.shopId;
    await req.pool.query('INSERT INTO products (id,tenantId,name,sku,category,price,costPrice,minStock,unit,taxRate) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [id, req.tenantId, name, sku||'', category||'Autre', price||0, costPrice||0, minStock||5, unit||'pce', taxRate||0]);
    await req.pool.query('INSERT INTO shop_products (id,tenantId,shopId,productId,stock,price) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (shopId,productId) DO UPDATE SET stock=$5,price=$6', [uuidv4(), req.tenantId, sid, id, stock||0, price||0]);
    res.status(201).json((await req.pool.query('SELECT * FROM products WHERE id=$1', [id])).rows[0]);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.put('/:id', async (req, res) => {
  try {
    const { name, sku, category, price, costPrice, minStock, unit, taxRate } = req.body;
    await req.pool.query('UPDATE products SET name=$1,sku=$2,category=$3,price=$4,costPrice=$5,minStock=$6,unit=$7,taxRate=$8,updatedAt=EXTRACT(EPOCH FROM NOW())::BIGINT WHERE id=$9', [name, sku, category, price, costPrice, minStock, unit, taxRate, req.params.id]);
    res.json((await req.pool.query('SELECT * FROM products WHERE id=$1', [req.params.id])).rows[0]);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/:id', async (req, res) => {
  await req.pool.query('DELETE FROM products WHERE id=$1', [req.params.id]);
  res.json({ success: true });
});

router.post('/copy', async (req, res) => {
  try {
    const { fromShopId, toShopId } = req.body;
    const sp = (await req.pool.query('SELECT sp.*, p.price as basePrice FROM shop_products sp JOIN products p ON sp.productId=p.id WHERE sp.shopId=$1', [fromShopId])).rows;
    let count = 0;
    for (const s of sp) {
      const exists = (await req.pool.query('SELECT id FROM shop_products WHERE shopId=$1 AND productId=$2', [toShopId, s.productId])).rows[0];
      if (!exists) {
        await req.pool.query('INSERT INTO shop_products (id,shopId,productId,stock,price) VALUES ($1,$2,$3,0,$4)', [uuidv4(), toShopId, s.productId, s.price || s.baseprice]);
        count++;
      }
    }
    res.json({ success: true, copied: count, total: sp.length });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
