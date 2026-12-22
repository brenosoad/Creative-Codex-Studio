const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { pipeline } = require('./_redis');
const { isAdmin, deny } = require('./_auth');

const SLUG = /^[a-z0-9-]{1,32}$/;
const NAME = /^[a-f0-9]{12}\.(webp|png|jpg)$/;
const DATA = /^data:image\/(webp|png|jpeg);base64,([A-Za-z0-9+/=]+)$/;
const EXT = { webp: 'webp', png: 'png', jpeg: 'jpg' };
const MIME = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg' };
const MAX_B64 = 800 * 1000; // limite do Redis REST (~1 MB por requisição)

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      const c = String(req.query.c || ''), f = String(req.query.f || '');
      const FILE = /^[A-Za-z0-9_-]{1,60}\.(webp|png|jpg)$/;
      if (!SLUG.test(c) || !(NAME.test(f) || FILE.test(f))) return res.status(400).end();
      let v = null;
      if (NAME.test(f)) [v] = await pipeline([['GET', `bbimg:${c}:${f}`]]);
      if (!v) {
        for (const d of ['img', '']) {
          try { v = fs.readFileSync(path.join(process.cwd(), 'blinkbio', 'clients', c, d, f)).toString('base64'); break; } catch {}
        }
      }
      if (!v) return res.status(404).end();
      res.setHeader('Content-Type', MIME[f.split('.')[1]]);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return res.status(200).end(Buffer.from(v, 'base64'));
    }
    if (req.method !== 'POST') return res.status(405).end();
    if (!(await isAdmin(req))) return deny(req, res);
    let b = req.body;
    if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = null; } }
    const m = DATA.exec(String(b?.data || ''));
    if (!b || !SLUG.test(b.c || '') || !m) return res.status(400).json({ error: 'dados' });
    if (m[2].length > MAX_B64) return res.status(413).json({ error: 'imagem_grande' });
    const head = Buffer.from(m[2].slice(0, 24), 'base64'), hx = head.toString('hex');
    const okSig = m[1] === 'png' ? hx.startsWith('89504e470d0a1a0a') : m[1] === 'jpeg' ? hx.startsWith('ffd8ff') : head.slice(0, 4).toString() === 'RIFF' && head.slice(8, 12).toString() === 'WEBP';
    if (!okSig) return res.status(400).json({ error: 'imagem_invalida' });
    const name = crypto.createHash('sha1').update(m[2]).digest('hex').slice(0, 12) + '.' + EXT[m[1]];
    await pipeline([['SET', `bbimg:${b.c}:${name}`, m[2]]]);
    res.status(200).json({ ref: 'img:' + name });
  } catch {
    res.status(500).json({ error: 'db' });
  }
};
