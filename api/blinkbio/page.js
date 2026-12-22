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

  const host = 'https://www.creativecodex.com.br'; // fixo: evita injeção pelo cabeçalho Host (a resposta fica em cache)
  const og = String(cfg.og || '');
  const ogUrl = !og ? '' : /^img:/.test(og) ? `${host}/api/blinkbio/img?c=${slug}&f=${encodeURIComponent(og.slice(4))}`
    : /^https?:\/\//.test(og) ? og : og.startsWith('/') ? host + og : `${host}/blinkbio/clients/${slug}/${og}`;
  const title = String(cfg.titulo || cfg.nome || 'BlinkBio');
  const desc = String(cfg.descricao || String(cfg.tagline || '').replace(/[{}]/g, '') || '');
  const tags = [
    `<base href="/blinkbio/">`,
    `<script>window.BB_SLUG=${JSON.stringify(slug).replace(/</g, '\\u003c')}</script>`,
    desc && `<meta data-bb name="description" content="${esc(desc)}">`,
    `<meta data-bb property="og:title" content="${esc(title)}">`,
    desc && `<meta data-bb property="og:description" content="${esc(desc)}">`,
    ogUrl && `<meta data-bb property="og:image" content="${esc(ogUrl)}">`,
    ogUrl && `<meta data-bb property="og:image:secure_url" content="${esc(ogUrl)}">`,
    ogUrl && `<meta data-bb property="og:image:width" content="1200">`,
    ogUrl && `<meta data-bb property="og:image:height" content="630">`,
    ogUrl && `<meta data-bb name="twitter:image" content="${esc(ogUrl)}">`,
    `<meta data-bb property="og:type" content="website">`,
    `<meta data-bb property="og:site_name" content="${esc(String(cfg.nome || title))}">`,
    `<meta data-bb property="og:locale" content="pt_BR">`,
    `<meta data-bb name="twitter:card" content="${ogUrl ? 'summary_large_image' : 'summary'}">`,
    `<meta data-bb name="twitter:title" content="${esc(title)}">`,
    desc && `<meta data-bb name="twitter:description" content="${esc(desc)}">`,
    `<link data-bb rel="canonical" href="${esc(`${host}/blinkbio/${slug}/`)}">`,
    `<meta data-bb property="og:url" content="${esc(`${host}/blinkbio/${slug}/`)}">`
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
  const titleTag = `<title>${esc(title)}</title>`, headTags = `<head>\n${tags}\n${themeStyle}`;
  html = html.replace('<title>Carregando…</title>', () => titleTag).replace('<head>', () => headTags);
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  return res.status(200).end(html);
};
