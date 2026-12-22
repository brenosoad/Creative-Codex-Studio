const { pipeline } = require('./_redis');
const { isAdmin, deny, newKey, hash } = require('./_auth');

const SLUG = /^[a-z0-9-]{1,32}$/;
const HEX = /^#[0-9a-f]{6}$/i;
const MAX_BODY = 150 * 1024;
const TIPOS = new Set(['capa', 'destaque', 'parceiro']);

const str = (v, n = 300) => (typeof v === 'string' ? v.slice(0, n) : '');
const link = v => {
  const t = str(v, 600).trim();
  if (!t) return '';
  if (/^(https?:\/\/|#)/i.test(t)) return t;
  if (/^[\w-]+\.[\w.-]+/.test(t) || /^www\./i.test(t)) return 'https://' + t;
  const d = t.replace(/\D/g, '');
  if (/^\+?[\d\s()-]{10,18}$/.test(t)) return 'https://wa.me/' + (d.length <= 11 ? '55' + d : d);
  return '';
};
const imgRef = v => (/^(img:[a-z0-9._-]{1,60}|img\/[\w./-]{1,80}|https?:\/\/\S{1,300})$/i.test(str(v, 400)) ? str(v, 400) : '');
const num = v => (Number.isFinite(+v) && +v > 0 && +v < 10000 ? Math.round(+v) : undefined);

function uniq(list) { const seen = new Set(); return list.map(c => { let id = c.id; while (seen.has(id)) id = (id + 'x').slice(0, 32); seen.add(id); return id === c.id ? c : { ...c, id }; }); }
function cleanCard(c, i) {
  if (!c || !TIPOS.has(c.tipo)) return null;
  const o = {
    tipo: c.tipo,
    id: SLUG.test(c.id || '') ? c.id : `card-${i + 1}`,
    cat: SLUG.test(c.cat || '') ? c.cat : undefined,
    titulo: str(c.titulo, 120), texto: str(c.texto, 280), selo: str(c.selo, 30),
    kicker: str(c.kicker, 40), cta: str(c.cta, 40), aria: str(c.aria, 120),
    marca: str(c.marca, 60), valor: str(c.valor, 12), sufixo: str(c.sufixo, 20),
    cupom: str(c.cupom, 30), link: link(c.link), botao: str(c.botao, 30),
    imagem: imgRef(c.imagem), alt: str(c.alt, 140), posicao: /^[\d.%a-z\s-]{1,30}$/i.test(c.posicao || '') ? c.posicao : undefined,
    alinhar: c.alinhar === 'centro' || c.alinhar === 'direita' ? c.alinhar : undefined,
    bg: HEX.test(c.bg) ? c.bg : undefined, btn: HEX.test(c.btn) ? c.btn : undefined,
    imagemCel: imgRef(c.imagemCel), wc: num(c.wc), hc: num(c.hc),
    w: num(c.w), h: num(c.h),
    claro: c.claro ? true : undefined, destaqueBotao: c.destaqueBotao ? true : undefined
  };
  Object.keys(o).forEach(k => (o[k] === '' || o[k] === undefined) && delete o[k]);
  return o;
}

const LARG = { pc: ['quarto', 'terco', 'meia', 'cheia'], cel: ['meia', 'cheia'] };
function cleanLayout(l) {
  const out = {};
  for (const m of ['pc', 'cel']) {
    const x = l && l[m]; if (!x || typeof x !== 'object') continue;
    const ordem = (Array.isArray(x.ordem) ? x.ordem : []).filter(i => typeof i === 'string' && SLUG.test(i)).slice(0, 40);
    const larg = {};
    Object.entries(x.larg && typeof x.larg === 'object' ? x.larg : {}).slice(0, 40).forEach(([k, v]) => { if (SLUG.test(k) && LARG[m].includes(v)) larg[k] = v; });
    if (ordem.length || Object.keys(larg).length) out[m] = { ordem: ordem.length ? ordem : undefined, larg: Object.keys(larg).length ? larg : undefined };
  }
  return Object.keys(out).length ? out : undefined;
}

function cleanTam(t) {
  const o = {};
  Object.entries(t && typeof t === 'object' ? t : {}).slice(0, 60).forEach(([k, v]) => {
    const n = Math.round(+v * 100) / 100;
    if (/^[A-Za-z0-9_-]{1,40}(\.[A-Za-z0-9]{1,12}){1,3}$/.test(k) && n >= 0.5 && n <= 2.5 && n !== 1) o[k] = n;
  });
  return Object.keys(o).length ? o : undefined;
}
const FONTES = ['Anton', 'Bebas Neue', 'Oswald', 'Montserrat', 'Poppins', 'Playfair Display', 'Dancing Script', 'Cinzel'];
const KEY = /^[A-Za-z0-9_-]{1,40}(\.[A-Za-z0-9]{1,12}){1,3}$/;
function cleanFontes(t) {
  const o = {};
  Object.entries(t && typeof t === 'object' ? t : {}).slice(0, 60).forEach(([k, v]) => { if (KEY.test(k) && FONTES.includes(v)) o[k] = v; });
  return Object.keys(o).length ? o : undefined;
}
function cleanPos(t) {
  const o = {};
  Object.entries(t && typeof t === 'object' ? t : {}).slice(0, 60).forEach(([k, v]) => {
    if (!KEY.test(k) || !v || typeof v !== 'object') return;
    const r = {};
    ['pc', 'cel'].forEach(m => { const a = v[m]; if (Array.isArray(a)) { const x = Math.round(+a[0]), y = Math.round(+a[1]); if (Math.abs(x) <= 1500 && Math.abs(y) <= 3000 && (x || y)) r[m] = [x, y]; } });
    if (Object.keys(r).length) o[k] = r;
  });
  return Object.keys(o).length ? o : undefined;
}
function clean(c) {
  const t = c.tema || {}, cats = {};
  Object.entries(c.categorias || {}).slice(0, 8).forEach(([k, v]) => { if (SLUG.test(k)) cats[k] = str(v, 30); });
  const logo = c.logo?.arquivo ? { arquivo: imgRef(c.logo.arquivo), w: num(c.logo.w), h: num(c.logo.h), largura: (+c.logo.largura >= 60 && +c.logo.largura <= 400) ? Math.round(+c.logo.largura) : undefined } : undefined;
  const fab = c.botaoFlutuante?.texto ? { texto: str(c.botaoFlutuante.texto, 24), id: 'fab', link: link(c.botaoFlutuante.link), aria: str(c.botaoFlutuante.aria, 120), cor: HEX.test(c.botaoFlutuante.cor) ? c.botaoFlutuante.cor : undefined } : undefined;
  return {
    nome: str(c.nome, 80), titulo: str(c.titulo, 120), descricao: str(c.descricao, 300), tagline: str(c.tagline, 160), mostrarNome: c.mostrarNome === true ? true : undefined,
    tema: { cor: HEX.test(t.cor) ? t.cor : '#EE5A0C', cor2: HEX.test(t.cor2) ? t.cor2 : '#FF8A3D', fundo: HEX.test(t.fundo) ? t.fundo : '#101214', numeros: HEX.test(t.numeros) ? t.numeros : undefined },
    logo, favicon: imgRef(c.favicon) || undefined, iconeApple: imgRef(c.iconeApple) || undefined, og: imgRef(c.og) || undefined,
    numeros: (Array.isArray(c.numeros) ? c.numeros : []).slice(0, 4).map(n => ({ valor: str(n?.valor, 16), rotulo: str(n?.rotulo, 24) })).filter(n => n.valor),
    categorias: cats, botaoFlutuante: fab, layout: cleanLayout(c.layout), tamanhos: cleanTam(c.tamanhos), fontes: cleanFontes(c.fontes), posicoes: cleanPos(c.posicoes),
    cards: uniq((Array.isArray(c.cards) ? c.cards : []).slice(0, 40).map(cleanCard).filter(Boolean))
  };
}

const TTL = 7 * 24 * 3600;
const tk = (slug, k) => `bbtrash:${slug}:${k}`;

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const slug = String(req.query.c || '');
  try {
    if (req.method === 'GET' && req.query.list) {
      if (!(await isAdmin(req))) return deny(req, res);
      const [members] = await pipeline([['SMEMBERS', 'bbidx:clients']]);
      const slugs = [...members].sort();
      const cfgs = slugs.length ? await pipeline(slugs.map(s => ['GET', `bbcfg:${s}`])) : [];
      return res.status(200).json({ clients: slugs.map((s, i) => { let n = s; try { n = JSON.parse(cfgs[i]).nome || s; } catch {} return { slug: s, nome: n }; }) });
    }
    if (req.method === 'POST' && req.query.action === 'adminkey') {
      if (!(await isAdmin(req))) return deny(req, res);
      let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = null; } }
      const k = String((b && b.key) || '');
      if (!/^[A-Za-z0-9_-]{12,64}$/.test(k)) return res.status(400).json({ error: 'chave_invalida' });
      await pipeline([['SET', 'bbadminhash', hash(k)]]);
      return res.status(200).json({ ok: true });
    }
    if (req.method === 'GET' && req.query.trash) {
      if (!(await isAdmin(req))) return deny(req, res);
      const [mk] = await pipeline([['KEYS', 'bbtrashmeta:*']]);
      const vals = mk.length ? await pipeline([...mk.map(k => ['GET', k]), ...mk.map(k => ['TTL', k])]) : [];
      const items = mk.map((k, i) => { try { const m = JSON.parse(vals[i]); return { slug: k.slice(12), nome: m.nome || k.slice(12), at: m.at, ttl: vals[mk.length + i] }; } catch { return null; } }).filter(Boolean).sort((a, b) => b.at - a.at);
      return res.status(200).json({ items });
    }
    if (!SLUG.test(slug)) return res.status(400).json({ error: 'slug' });
    if (['painel', 'clients', 'assets', 'api', 'index'].includes(slug) && req.method !== 'GET' && req.method !== 'DELETE') return res.status(400).json({ error: 'slug_reservado' });

    if (req.method === 'POST' && req.query.action === 'restore') {
      if (!(await isAdmin(req))) return deny(req, res);
      const [mv] = await pipeline([['GET', `bbtrashmeta:${slug}`]]);
      if (!mv) return res.status(404).json({ error: 'not_found' });
      const [taken] = await pipeline([['EXISTS', `bbcfg:${slug}`]]);
      if (taken) return res.status(409).json({ error: 'slug_em_uso' });
      let meta; try { meta = JSON.parse(mv); } catch { return res.status(500).json({ error: 'meta' }); }
      const keys = (Array.isArray(meta.keys) ? meta.keys : []).filter(k => typeof k === 'string');
      await pipeline([...keys.flatMap(k => [['RENAME', tk(slug, k), k], ['PERSIST', k]]), ['SADD', 'bbidx:clients', slug], ['DEL', `bbtrashmeta:${slug}`]]);
      return res.status(200).json({ ok: true });
    }

    if (req.query.action === 'key') {
      if (!(await isAdmin(req))) return deny(req, res);
      const [cur] = await pipeline([['GET', `bbkey:${slug}`]]);
      if (req.method === 'GET') return res.status(200).json({ key: cur || null });
      if (req.method !== 'POST') return res.status(405).end();
      const key = newKey();
      await pipeline([...(cur ? [['DEL', `bbkeyidx:${cur}`]] : []), ['SET', `bbkey:${slug}`, key], ['SET', `bbkeyidx:${key}`, slug]]);
      return res.status(200).json({ key });
    }

    if (req.method === 'GET') {
      const [v] = await pipeline([['GET', `bbcfg:${slug}`]]);
      if (!v) return res.status(404).json({ error: 'not_found' });
      res.setHeader('Content-Type', 'application/json');
      return res.status(200).end(v);
    }
    if (!(await isAdmin(req))) return deny(req, res);

    if (req.method === 'POST' || req.method === 'PUT') {
      let b = req.body;
      if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = null; } }
      if (!b || typeof b !== 'object') return res.status(400).json({ error: 'body' });
      const cfg = clean(b);
      if (!cfg.nome) return res.status(400).json({ error: 'nome_obrigatorio' });
      const json = JSON.stringify(cfg);
      if (json.length > MAX_BODY) return res.status(413).json({ error: 'grande' });
      await pipeline([['SET', `bbcfg:${slug}`, json], ['SADD', 'bbidx:clients', slug]]);
      return res.status(200).json({ ok: true, cfg });
    }
    if (req.method === 'DELETE') {
      const [imgs, stats, cur] = await Promise.all([pipeline([['KEYS', `bbimg:${slug}:*`]]), pipeline([['KEYS', `bb:${slug}:*`]]), pipeline([['GET', `bbkey:${slug}`]])]).then(r => [r[0][0], r[1][0], r[2][0]]);
      const own = [`bbcfg:${slug}`, `bbkey:${slug}`, `bbfin:${slug}`, ...(cur ? [`bbkeyidx:${cur}`] : []), ...imgs, ...stats];
      const ex = await pipeline(own.map(k => ['EXISTS', k]));
      const keys = own.filter((k, i) => ex[i]);
      if (!keys.includes(`bbcfg:${slug}`)) return res.status(404).json({ error: 'not_found' });
      let nome = slug; try { nome = JSON.parse((await pipeline([['GET', `bbcfg:${slug}`]]))[0]).nome || slug; } catch {}
      await pipeline([
        ...keys.flatMap(k => [['RENAME', k, tk(slug, k)], ['EXPIRE', tk(slug, k), TTL]]),
        ['SET', `bbtrashmeta:${slug}`, JSON.stringify({ nome, at: Date.now(), keys }), 'EX', TTL],
        ['SREM', 'bbidx:clients', slug]
      ]);
      return res.status(200).json({ ok: true, restoravelAte: Date.now() + TTL * 1000 });
    }
    res.status(405).end();
  } catch {
    res.status(500).json({ error: 'db' });
  }
};
