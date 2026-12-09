const crypto = require('crypto');
const { pipeline } = require('./_redis');

// Chave do criador: variável de ambiente > chave trocada no painel (guardada com hash) > chave inicial.
// A chave inicial vale só até a primeira troca. Troque em "Trocar chave de acesso" no painel.
const INITIAL_KEY = process.env.BLINKBIO_ADMIN_KEY || 'blink-f5reRTAMyXbHjBXO';
const hash = k => crypto.createHash('sha256').update('bb-admin:' + String(k)).digest('hex');

const same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

const KEY_RE = /^[A-Za-z0-9_-]{8,64}$/;
const ip = req => String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || 'x').split(',')[0].trim().slice(0, 64);

// Limite de tentativas erradas por IP (10 min). Estourou: bloqueia até a chave certa.
async function blocked(req) {
  try { const [n] = await pipeline([['GET', `bbfail:${ip(req)}`]]); return +n >= 30; } catch { return false; }
}
async function fail(req) {
  try { const k = `bbfail:${ip(req)}`; const [n] = await pipeline([['INCR', k]]); if (+n === 1) await pipeline([['EXPIRE', k, 600]]); } catch {}
}

async function isAdmin(req) {
  const k = String(req.headers['x-key'] || '');
  if (!k) return false;
  if (await blocked(req)) return false;
  let ok = false;
  try {
    const [h] = await pipeline([['GET', 'bbadminhash']]);
    ok = h ? same(hash(k), h) : same(k, INITIAL_KEY);
    if (!ok && process.env.BLINKBIO_ADMIN_KEY) ok = same(k, process.env.BLINKBIO_ADMIN_KEY);
  } catch { ok = same(k, INITIAL_KEY); }
  return ok;
}

// Slug do cliente dono da chave enviada (ou null).
async function clientFor(req) {
  const k = String(req.headers['x-key'] || '');
  if (!KEY_RE.test(k)) return null;
  if (await blocked(req)) return null;
  const [slug] = await pipeline([['GET', `bbkeyidx:${k}`]]);
  if (!slug) await fail(req);
  return slug || null;
}

async function deny(req, res) { await fail(req); return res.status(401).json({ error: 'unauthorized' }); }

module.exports = { isAdmin, clientFor, deny, hash, ip, newKey: () => crypto.randomBytes(12).toString('base64url') };
