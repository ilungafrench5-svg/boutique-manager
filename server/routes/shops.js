const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { authMiddleware } = require('../middleware/auth');
const router = express.Router();
router.use(authMiddleware);

router.get('/', async (req, res) => {
  res.json((await req.pool.query('SELECT * FROM shops WHERE tenantId=$1 ORDER BY name', [req.tenantId])).rows);
});
router.post('/', async (req, res) => {
  const { name, address, currency } = req.body;
  const id = uuidv4();
  await req.pool.query('INSERT INTO shops (id,tenantId,name,address,currency) VALUES ($1,$2,$3,$4,$5)', [id, req.tenantId, name, address, currency||'CDF']);
  res.status(201).json((await req.pool.query('SELECT * FROM shops WHERE id=$1', [id])).rows[0]);
});
router.put('/:id', async (req, res) => {
  const { name, address, currency } = req.body;
  await req.pool.query('UPDATE shops SET name=$1,address=$2,currency=$3 WHERE id=$4', [name, address, currency, req.params.id]);
  res.json((await req.pool.query('SELECT * FROM shops WHERE id=$1', [req.params.id])).rows[0]);
});
module.exports = router;
