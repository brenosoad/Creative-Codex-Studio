// Só a raiz de blinkbio.com.br: mostra a home do BlinkBio sem mudar o endereço.
// (o index.html estático da Creative Codex ganha de rewrites do vercel.json, então isto roda antes.)
export const config = { matcher: '/' };

export default function middleware(request) {
  try {
    const host = String(request.headers.get('host') || '').split(':')[0].toLowerCase();
    if (host === 'blinkbio.com.br') {
      return new Response(null, { headers: { 'x-middleware-rewrite': new URL('/blinkbio/inicio/', request.url).toString() } });
    }
  } catch (e) {}
  return new Response(null, { headers: { 'x-middleware-next': '1' } });
}
