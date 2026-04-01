const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { authMiddleware } = require('../middleware/auth');
const router = express.Router();
router.use(authMiddleware);

router.get('/', async (req, res) => {
  try {
    const { shopId, search } = req.query;
    let sql = 'SELECT * FROM customers WHERE tenantId=$1';
    const params = [req.tenantId];
    if (shopId) { params.push(shopId); sql += ` AND shopId=$${params.length}`; }
    if (search) { params.push(`%${search}%`); sql += ` AND (name ILIKE $${params.length} OR phone ILIKE $${params.length})`; }
    sql += ' ORDER BY name';
    res.json((await req.pool.query(sql, params)).rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/', async (req, res) => {
  try {
    const { name, phone, email, address, notes, shopId } = req.body;
    const id = uuidv4();
    const sid = shopId || req.user.shopId;
    await req.pool.query('INSERT INTO customers (id,tenantId,shopId,name,phone,email,address,notes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [id, req.tenantId, sid, name, phone||'', email||'', address||'', notes||'']);
    res.status(201).json((await req.pool.query('SELECT * FROM customers WHERE id=$1', [id])).rows[0]);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/:id', async (req, res) => {
  await req.pool.query('DELETE FROM customers WHERE id=$1', [req.params.id]);
  res.json({ success: true });
});
module.exports = router;
