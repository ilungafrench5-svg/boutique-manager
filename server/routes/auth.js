const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../middleware/auth');
const router = express.Router();

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email et mot de passe requis' });
    const result = await req.pool.query('SELECT * FROM users WHERE email = $1 AND active = 1', [email]);
    const user = result.rows[0];
    if (!user || !bcrypt.compareSync(password, user.password)) return res.status(401).json({ error: 'Identifiants incorrects' });
    const token = jwt.sign({ id: user.id, email: user.email, role: user.role, shopId: user.shopid, tenantId: user.tenantid, name: user.name }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, email: user.email, name: user.name, role: user.role, shopId: user.shopid, tenantId: user.tenantid } });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/register', async (req, res) => {
  try {
    const { v4: uuidv4 } = require('uuid');
    const { email, password, name, role, shopId } = req.body;
    const id = uuidv4();
    const hashedPassword = bcrypt.hashSync(password, 10);
    await req.pool.query('INSERT INTO users (id,email,password,name,role,shopId) VALUES ($1,$2,$3,$4,$5,$6)', [id, email, hashedPassword, name, role || 'vendeur', shopId]);
    res.status(201).json({ id, email, name, role: role || 'vendeur' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
