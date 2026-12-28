const fs = require('fs');
const path = require('path');
const { pipeline } = require('./_redis');

const SLUG = /^[a-z0-9-]{1,32}$/;
const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const read = p => fs.readFileSync(path.join(process.cwd(), p), 'utf8');

module.exports = async (req, res) => {
  const slug = String(req.query.c || '').toLowerCase();
  let html;
  try { html = read('blinkbio/index.html'); } catch { return res.status(500).end('Erro ao carregar a página.'); }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (!SLUG.test(slug)) return res.status(404).end(html);

  let cfg = null;
  try {
    const [v] = await pipeline([['GET', `bbcfg:${slug}`]]);
    if (v) cfg = typeof v === 'string' ? JSON.parse(v) : v;
  } catch {}
  if (!cfg) { try { cfg = JSON.parse(read(`blinkbio/clients/${slug}/config.json`)); } catch {} }
  if (!cfg) return res.status(404).end(html.replace('<head>', () => `<head>\n<base href="/blinkbio/">\n<script>window.BB_SLUG=${JSON.stringify(slug)}</script>`));

  const NEW = /^(www\.)?blinkbio\.com\.br$/i.test(String(req.headers.host || '').split(':')[0]); // só dois domínios aceitos: evita injeção pelo cabeçalho Host
  const host = NEW ? 'https://blinkbio.com.br' : 'https://www.creativecodex.com.br';
  const pageUrl = NEW ? `${host}/${slug}/` : `${host}/b/${slug}/`;
  const og = String(cfg.og || '');
  const ogUrl = !og ? '' : /^img:/.test(og) ? `${host}/og/${slug}/${encodeURIComponent(og.slice(4))}`
    : /^https?:\/\//.test(og) ? og : og.startsWith('/') ? host + og : `${host}/og/${slug}/${encodeURIComponent(og.split('/').pop())}`;
  const title = String(cfg.titulo || cfg.nome || 'BlinkBio');
  const desc = String(cfg.descricao || String(cfg.tagline || '').replace(/[{}]/g, '') || '');
  const tags = [
    desc && `<meta name="description" content="${esc(desc)}" data-bb="1">`,
    `<meta property="og:title" content="${esc(title)}" data-bb="1">`,
    desc && `<meta property="og:description" content="${esc(desc)}" data-bb="1">`,
    ogUrl && `<meta property="og:image" content="${esc(ogUrl)}" data-bb="1">`,
    ogUrl && `<meta property="og:image:secure_url" content="${esc(ogUrl)}" data-bb="1">`,
    ogUrl && `<meta property="og:image:width" content="1200" data-bb="1">`,
    ogUrl && `<meta property="og:image:height" content="630" data-bb="1">`,
    ogUrl && `<meta name="twitter:image" content="${esc(ogUrl)}" data-bb="1">`,
    `<meta property="og:type" content="website" data-bb="1">`,
    `<meta property="og:site_name" content="${esc(String(cfg.nome || title))}" data-bb="1">`,
    `<meta property="og:locale" content="pt_BR" data-bb="1">`,
    `<meta name="twitter:card" content="${ogUrl ? 'summary_large_image' : 'summary'}" data-bb="1">`,
    `<meta name="twitter:title" content="${esc(title)}" data-bb="1">`,
    desc && `<meta name="twitter:description" content="${esc(desc)}" data-bb="1">`,
    `<link rel="canonical" href="${esc(pageUrl)}" data-bb="1">`,
    `<meta property="og:url" content="${esc(pageUrl)}" data-bb="1">`,
    `<base href="/blinkbio/">`,
    `<script>window.BB_SLUG=${JSON.stringify(slug).replace(/</g, '\\u003c')}</script>`
  ].filter(Boolean).join('\n');
  const HX = /^#[0-9a-f]{6}$/i, t = cfg.tema || {}, vars = [];
  if (HX.test(t.cor)) vars.push(`--orange:${t.cor}`, `--o-rgb:${[1, 3, 5].map(i => parseInt(t.cor.slice(i, i + 2), 16)).join(', ')}`);
  if (HX.test(t.cor2)) vars.push(`--orange-2:${t.cor2}`);
  if (HX.test(t.numeros)) vars.push(`--num:${t.numeros}`);
  if (HX.test(t.fundo)) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(t.fundo.slice(i, i + 2), 16));
    const light = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > .55;
    vars.push(`--bg:${t.fundo}`, `--sep:${light ? 'rgba(0,0,0,.32)' : 'rgba(255,255,255,.1)'}`, `--page-ink:${light ? '#111111' : '#ffffff'}`, `--page-mut:${light ? '#3d3d3d' : '#8a8a8a'}`);
  }
  const themeStyle = vars.length ? `<style>:root{${vars.join(';')}}</style>\n<script>document.documentElement.classList.add('ready')</script>` : '';
  const titleTag = `<title>${esc(title)}</title>`, headTags = `<head>\n<meta charset="UTF-8">\n${titleTag}\n${tags}\n${themeStyle}`;
  html = html.replace('<title>Carregando…</title>', () => '').replace('<head>', () => headTags);
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  return res.status(200).end(html);
};
