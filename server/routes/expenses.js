const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { authMiddleware } = require('../middleware/auth');
const router = express.Router();
router.use(authMiddleware);

router.get('/', async (req, res) => {
  try {
    const { shopId } = req.query;
    let sql = 'SELECT * FROM expenses WHERE tenantId=$1';
    const params = [req.tenantId];
    if (shopId) { params.push(shopId); sql += ` AND shopId=$${params.length}`; }
    sql += ' ORDER BY date DESC';
    res.json((await req.pool.query(sql, params)).rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/stats', async (req, res) => {
  try {
    const { shopId } = req.query;
    let where = 'WHERE tenantId=$1';
    const params = [req.tenantId];
    if (shopId) { params.push(shopId); where += ` AND shopId=$${params.length}`; }
    const total = (await req.pool.query(`SELECT COALESCE(SUM(amount),0) as total FROM expenses ${where}`, params)).rows[0].total;
    const byCategory = (await req.pool.query(`SELECT category, SUM(amount) as total FROM expenses ${where} GROUP BY category ORDER BY total DESC`, params)).rows;
    res.json({ total: parseFloat(total), byCategory });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/', async (req, res) => {
  try {
    const { category, description, amount, shopId } = req.body;
    const id = uuidv4();
    const sid = shopId || req.user.shopId;
    await req.pool.query('INSERT INTO expenses (id,tenantId,shopId,category,description,amount,userId) VALUES ($1,$2,$3,$4,$5,$6,$7)', [id, req.tenantId, sid, category, description, amount, req.user.id]);
    res.status(201).json((await req.pool.query('SELECT * FROM expenses WHERE id=$1', [id])).rows[0]);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/:id', async (req, res) => {
  await req.pool.query('DELETE FROM expenses WHERE id=$1', [req.params.id]);
  res.json({ success: true });
});
module.exports = router;
