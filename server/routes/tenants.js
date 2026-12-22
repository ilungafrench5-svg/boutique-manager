const express = require('express');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../middleware/auth');
const { sendWelcomeEmail } = require('../services/mailer');
const router = express.Router();

// POST /api/tenants/register — Inscription d'un nouveau business
router.post('/register', async (req, res) => {
  try {
    const { businessName, ownerName, email, password, phone } = req.body;
    if (!businessName || !email || !password) {
      return res.status(400).json({ error: 'Champs requis manquants' });
    }
    
    // Vérifier si l'email existe
    const existing = await req.pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Email déjà utilisé' });
    }
    
    const tenantId = uuidv4();
    const shopId = uuidv4();
    const userId = uuidv4();
    
    // Créer le tenant
    await req.pool.query('INSERT INTO tenants (id, name, email, phone, plan, active) VALUES ($1, $2, $3, $4, $5, $6)', 
      [tenantId, businessName, email, phone || '', 'trial', 1]);
    
    // Créer la boutique par défaut
    await req.pool.query('INSERT INTO shops (id, tenantId, name, address, currency) VALUES ($1, $2, $3, $4, $5)', 
      [shopId, tenantId, businessName, '', 'CDF']);
    
    // Créer l'utilisateur admin
    const hashedPassword = bcrypt.hashSync(password, 10);
    await req.pool.query('INSERT INTO users (id, tenantId, email, password, name, role, shopId) VALUES ($1, $2, $3, $4, $5, $6, $7)', 
      [userId, tenantId, email, hashedPassword, ownerName || email, 'admin', shopId]);
    
    // Générer le token
    const token = jwt.sign({ id: userId, email, role: 'admin', shopId, tenantId, name: ownerName || email }, JWT_SECRET, { expiresIn: '7d' });
    
    res.status(201).json({ 
      token, 
      user: { id: userId, email, name: ownerName || email, role: 'admin', shopId, tenantId },
      tenant: { id: tenantId, name: businessName, plan: 'trial' }
    });
    sendWelcomeEmail({ to: email, name: ownerName || email, businessName });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/tenants/info — Info du tenant actuel
router.get('/info', async (req, res) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) return res.status(401).json({ error: 'Token requis' });
    const decoded = jwt.verify(token, JWT_SECRET);
    const tenant = (await req.pool.query('SELECT * FROM tenants WHERE id = $1', [decoded.tenantId])).rows[0];
    const shopCount = (await req.pool.query('SELECT COUNT(*) as count FROM shops WHERE tenantId = $1', [decoded.tenantId])).rows[0].count;
    res.json({ ...tenant, shopCount: parseInt(shopCount) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
