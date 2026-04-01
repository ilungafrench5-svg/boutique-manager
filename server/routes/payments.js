const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { authMiddleware } = require('../middleware/auth');
const router = express.Router();

// Config Mobile Money
const MM_CONFIG = {
  provider: process.env.MM_PROVIDER || 'mpesa', // mpesa, airtel, orange
  apiKey: process.env.MM_API_KEY || '',
  apiSecret: process.env.MM_API_SECRET || '',
  shortcode: process.env.MM_SHORTCODE || '',
  callbackUrl: process.env.MM_CALLBACK_URL || '',
};

// POST /api/payments/initiate — Initier un paiement
router.post('/initiate', authMiddleware, async (req, res) => {
  try {
    const { amount, phone, provider, description } = req.body;
    
    if (!amount || !phone) {
      return res.status(400).json({ error: 'Montant et numéro requis' });
    }
    
    const paymentId = uuidv4();
    const ref = `PAY-${Date.now()}`;
    
    // Enregistrer le paiement
    await req.pool.query(
      'INSERT INTO payments (id, tenantId, shopId, amount, phone, provider, status, reference, description, userId) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [paymentId, req.tenantId, req.user.shopId, amount, phone, provider || 'mpesa', 'pending', ref, description || 'Paiement', req.user.id]
    );
    
    // Simuler l'initiation du paiement
    // En production, ceci ferait un appel API au provider Mobile Money
    console.log(`💳 Paiement initié: ${amount} CDF via ${provider || 'mpesa'} au ${phone}`);
    
    res.status(201).json({
      paymentId,
      reference: ref,
      amount,
      phone,
      provider: provider || 'mpesa',
      status: 'pending',
      message: 'Paiement initié. Le client recevra une notification sur son téléphone.',
      note: 'Mode simulation — configurez MM_API_KEY pour les vrais paiements'
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// POST /api/payments/callback — Callback du provider
router.post('/callback', async (req, res) => {
  try {
    const { reference, status, transactionId } = req.body;
    
    await req.pool.query(
      'UPDATE payments SET status=$1, transactionId=$2, updatedAt=EXTRACT(EPOCH FROM NOW())::BIGINT WHERE reference=$3',
      [status, transactionId, reference]
    );
    
    console.log(`💳 Callback reçu: ${reference} -> ${status}`);
    res.json({ received: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Routes protégées
router.use(authMiddleware);

// GET /api/payments
router.get('/', async (req, res) => {
  try {
    const { shopId, status } = req.query;
    let sql = 'SELECT * FROM payments WHERE tenantId=$1';
    const params = [req.tenantId];
    if (shopId) { params.push(shopId); sql += ` AND shopId=$${params.length}`; }
    if (status) { params.push(status); sql += ` AND status=$${params.length}`; }
    sql += ' ORDER BY createdAt DESC';
    res.json((await req.pool.query(sql, params)).rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/payments/stats
router.get('/stats', async (req, res) => {
  try {
    const { shopId } = req.query;
    let where = 'WHERE tenantId=$1';
    const params = [req.tenantId];
    if (shopId) { params.push(shopId); where += ` AND shopId=$${params.length}`; }
    
    const stats = (await req.pool.query(`
      SELECT 
        COUNT(*) as total,
        COALESCE(SUM(CASE WHEN status='completed' THEN amount ELSE 0 END),0) as completed,
        COALESCE(SUM(CASE WHEN status='pending' THEN amount ELSE 0 END),0) as pending
      FROM payments ${where}
    `, params)).rows[0];
    
    res.json(stats);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
