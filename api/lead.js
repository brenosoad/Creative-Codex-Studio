import { kv } from '@vercel/kv';
import { randomBytes } from 'node:crypto';

// Formulário público do blinkbio.com.br: entra no painel de vendas como lead "Novo", sem responsável.
const KEY = 'painel_dados';
const MAX_PROSPECTS = 2000;
const HOSTS = new Set(['blinkbio.com.br', 'www.blinkbio.com.br', 'creativecodex.com.br', 'www.creativecodex.com.br']);
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Método não permitido' }); }
  try {
    let host = '';
    try { host = new URL(String(req.headers.origin || '')).hostname; } catch {}
    if (!HOSTS.has(host)) return res.status(403).json({ error: 'Origem não permitida' });

    let b = req.body;
    if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
    b = b || {};
    if (b.site) return res.status(200).json({ ok: true }); // campo-isca: robô preencheu, finge sucesso

    const name = str(b.name, 80);
    const phone = str(b.phone, 30);
    const digits = phone.replace(/\D/g, '');
    const type = str(b.type, 60);
    const msg = str(b.msg, 500);
    if (name.length < 2) return res.status(400).json({ error: 'Informe seu nome.' });
    if (digits.length < 10 || digits.length > 13) return res.status(400).json({ error: 'Informe um WhatsApp válido, com DDD.' });

    const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || 'x').split(',')[0].trim().slice(0, 64);
    const rk = 'lead_rl_' + ip;
    const n = await kv.incr(rk);
    if (n === 1) await kv.expire(rk, 3600);
    if (n > 5) return res.status(429).json({ error: 'Muitos envios. Tente novamente mais tarde.' });

    const now = Date.now();
    const iso = new Date(now - 3 * 3600e3).toISOString().slice(0, 10);
    const prospect = {
      id: 'bb' + now.toString(36) + randomBytes(3).toString('hex'),
      name,
      contact: phone,
      service: 'BlinkBio',
      value: 0,
      recurring: false,
      status: 'novo',
      date: iso,
      closedAt: null,
      nextContact: '',
      notes: ['Veio do site blinkbio.com.br.', type ? 'Tipo de negócio: ' + type + '.' : '', msg ? 'Mensagem: ' + msg : ''].filter(Boolean).join('\n'),
      lostReason: '',
      commissionPaid: false,
      paidAt: '',
      paidNote: '',
      claimedBy: '',
      responsavel: 'dono',
      history: [{ at: new Date(now).toISOString(), type: 'new', text: 'Lead recebido pelo site do BlinkBio' }],
      updatedAt: now
    };

    const cur = (await kv.get(KEY)) || { prospects: [], goal: 0, goals: {} };
    cur.prospects = Array.isArray(cur.prospects) ? cur.prospects : [];
    if (cur.prospects.length >= MAX_PROSPECTS) return res.status(503).json({ error: 'Não foi possível enviar agora. Chame no WhatsApp.' });
    cur.prospects.unshift(prospect);
    await kv.set(KEY, cur);
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('lead', e);
    return res.status(500).json({ error: 'Não foi possível enviar agora. Chame no WhatsApp.' });
  }
}
