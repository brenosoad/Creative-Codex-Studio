/* Consentimento de cookies / armazenamento local (LGPD) */
(function () {
  var d = document, K = 'cc_consent', en = (d.documentElement.lang || '').toLowerCase().indexOf('en') === 0;
  var T = en ? {
    t: 'Cookies and privacy', p: 'We use local storage to count visits and improve the site. You choose.', a: 'Accept', r: 'Decline', l: 'Privacy Policy', m: 'Cookie preferences'
  } : {
    t: 'Cookies e privacidade', p: 'Usamos armazenamento local para contar visitas e melhorar o site. Você escolhe.', a: 'Aceitar', r: 'Recusar', l: 'Política de Privacidade', m: 'Preferências de cookies'
  };
  function get() { try { return localStorage.getItem(K); } catch (e) { return null; } }
  function set(v) { try { localStorage.setItem(K, v); } catch (e) {} }
  function track() {
    try {
      var h = location.hostname;
      if (h !== 'creativecodex.com.br' && h !== 'www.creativecodex.com.br') return;
      if (localStorage.getItem('cc_owner')) return;
      var id = localStorage.getItem('cc_vid');
      if (!id) { id = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('cc_vid', id); }
      var b = JSON.stringify({ id: id, path: location.pathname, ref: d.referrer });
      if (navigator.sendBeacon) navigator.sendBeacon('/api/track', new Blob([b], { type: 'application/json' }));
      else fetch('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: b, keepalive: true });
    } catch (e) {}
  }
  function apply(v) {
    set(v);
    if (v === 'yes') track();
    else { try { localStorage.removeItem('cc_vid'); } catch (e) {} }
  }
  function close(box) { box.classList.remove('on'); setTimeout(function () { box.remove(); }, 400); }
  function show() {
    if (d.getElementById('ccBanner')) return;
    var box = d.createElement('div');
    box.id = 'ccBanner'; box.className = 'cc-banner'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', T.t);
    box.innerHTML = '<b>' + T.t + '</b><p>' + T.p + ' <a href="privacidade.html">' + T.l + '</a>.</p><div class="cc-act"><button type="button" class="cc-no">' + T.r + '</button><button type="button" class="cc-yes">' + T.a + '</button></div>';
    d.body.appendChild(box);
    requestAnimationFrame(function () { box.classList.add('on'); });
    box.querySelector('.cc-yes').addEventListener('click', function () { apply('yes'); close(box); });
    box.querySelector('.cc-no').addEventListener('click', function () { apply('no'); close(box); });
  }
  function init() {
    var v = get();
    if (v === 'yes') track(); else if (!v) setTimeout(show, 1200);
    var foot = d.querySelector('.foot-bot span:last-child');
    if (foot) {
      var a = d.createElement('a'); a.href = '#'; a.textContent = T.m;
      a.addEventListener('click', function (e) { e.preventDefault(); show(); });
      foot.appendChild(a);
    }
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init); else init();
})();
