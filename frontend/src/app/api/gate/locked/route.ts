/**
 * What a device without admin access sees at /admin (the proxy rewrites here): a plain
 * "page not found", status 404. Two exceptions, both in the browser only:
 *  - opened from the access link (/admin#k=<key>): it unlocks the device and reloads;
 *  - inside the installed app (no address bar to open the link): a field for the key.
 */
const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#0C5856">
<title>Page introuvable | Imara Pay</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;
    font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#f7f8f8;color:#1a202c}
  main{max-width:380px;width:100%;text-align:center}
  .code{font-size:64px;font-weight:800;color:#0C5856;margin:0;line-height:1}
  h1{font-size:20px;margin:12px 0 6px}
  p{color:#4a5568;font-size:15px;margin:0 0 20px}
  a{color:#0C5856;font-weight:600}
  form{display:none;margin-top:28px;text-align:left;background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:18px}
  label{font-size:14px;font-weight:600;display:block;margin-bottom:8px}
  input{width:100%;padding:12px;border:1px solid #cbd5e0;border-radius:10px;font-size:15px}
  button{margin-top:12px;width:100%;padding:12px;border:0;border-radius:10px;background:#0C5856;color:#fff;font-size:15px;font-weight:700}
  .err{color:#c53030;font-size:13px;margin-top:10px;display:none}
</style>
</head>
<body>
<main>
  <p class="code">404</p>
  <h1>Page introuvable</h1>
  <p>Cette page n’existe pas. · This page doesn’t exist.</p>
  <a href="/">Imara Pay</a>
  <form id="f">
    <label for="k">Access key</label>
    <input id="k" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" required>
    <button type="submit">Open</button>
    <div class="err" id="e">This key doesn’t work.</div>
  </form>
</main>
<script>
(function () {
  var form = document.getElementById('f'), err = document.getElementById('e');
  function unlock(key) {
    return fetch('/api/gate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: key }) })
      .then(function (r) { if (r.ok) { location.replace(location.pathname); return true; } return false; })
      .catch(function () { return false; });
  }
  function fromLink() {
    var m = /^#k=([^&\\s]{24,300})$/.exec(location.hash);
    if (!m) return false;
    history.replaceState(null, '', location.pathname); // the key leaves the address bar and history
    unlock(decodeURIComponent(m[1]));
    return true;
  }
  // also when the link is opened in a tab already showing this page (only the # changes)
  window.addEventListener('hashchange', fromLink);
  if (fromLink()) return;
  var app = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (!app) return;
  form.style.display = 'block';
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    err.style.display = 'none';
    unlock(document.getElementById('k').value.trim()).then(function (ok) { if (!ok) err.style.display = 'block'; });
  });
})();
</script>
</body>
</html>`;

export function GET() {
  return new Response(html, {
    status: 404,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
  });
}

export const HEAD = GET;
