const express = require('express');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const { authMiddleware, adminOnly } = require('../middleware/auth');
const router = express.Router();
router.use(authMiddleware);

router.get('/', async (req, res) => {
  res.json((await req.pool.query('SELECT id,email,name,role,shopId,active,createdAt FROM users ORDER BY name')).rows);
});
router.post('/', adminOnly, async (req, res) => {
  const { email, password, name, role, shopId } = req.body;
  const id = uuidv4();
  await req.pool.query('INSERT INTO users (id,email,password,name,role,shopId) VALUES ($1,$2,$3,$4,$5,$6)', [id, email, bcrypt.hashSync(password||'password123',10), name, role||'vendeur', shopId]);
  res.status(201).json({ id, email, name, role: role||'vendeur' });
});
module.exports = router;
