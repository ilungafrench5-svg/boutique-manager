const express = require('express');
const { authMiddleware } = require('../middleware/auth');
const router = express.Router();
router.use(authMiddleware);

router.post('/send', async (req, res) => {
  const { to, message } = req.body;
  if (!to || !message) return res.status(400).json({ error: 'Numéro et message requis' });
  console.log(`📱 SMS à ${to}: ${message}`);
  res.json({ success: true, message: 'SMS envoyé (simulation)', to });
});

router.post('/bulk', async (req, res) => {
  const { phones, message } = req.body;
  if (!phones?.length || !message) return res.status(400).json({ error: 'Numéros et message requis' });
  console.log(`📱 SMS en masse à ${phones.length} destinataires`);
  res.json({ success: true, sent: phones.length });
});

module.exports = router;
