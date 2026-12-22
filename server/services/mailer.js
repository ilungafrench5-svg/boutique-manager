// Envoi des mails : API HTTPS Brevo si BREVO_API_KEY est définie, sinon SMTP.
// (Railway bloque le SMTP sortant sous le plan Pro.)
const nodemailer = require('nodemailer');

function sender() {
  const from = process.env.MAIL_FROM || process.env.SMTP_USER || '';
  const m = from.match(/^\s*"?(.*?)"?\s*<(.+)>\s*$/);
  return m ? { name: m[1] || 'Boutique Manager', email: m[2] } : { name: 'Boutique Manager', email: from.trim() };
}

async function sendMail({ to, subject, text }) {
  const from = sender();

  if (process.env.BREVO_API_KEY) {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ sender: from, to: [{ email: to }], subject, textContent: text }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Brevo ${res.status}: ${await res.text()}`);
    return;
  }

  if (!process.env.SMTP_HOST) throw new Error('Aucun envoi configuré (SMTP_HOST ou BREVO_API_KEY)');
  const port = Number(process.env.SMTP_PORT) || 587;
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });
  await transport.sendMail({ from: { name: from.name, address: from.email }, to, subject, text });
}

// N'échoue jamais : l'inscription ne doit pas dépendre du serveur de mail.
function sendWelcomeEmail({ to, name, businessName }) {
  const url = process.env.APP_PUBLIC_URL;
  const text = [
    `Bonjour ${String(name).slice(0, 80)},`,
    '',
    `Votre compte Boutique Manager pour « ${String(businessName).slice(0, 80)} » est créé.`,
    `Connectez-vous avec votre adresse e-mail${url ? ` : ${url}` : '.'}`,
  ].join('\n');
  sendMail({ to, subject: 'Bienvenue sur Boutique Manager', text })
    .then(() => console.log('Mail de bienvenue envoyé'))
    .catch(e => console.error('Mail de bienvenue non envoyé:', e.code || '', e.message));
}

module.exports = { sendWelcomeEmail };
