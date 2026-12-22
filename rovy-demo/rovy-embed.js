/* rovy-embed.js — loads the Rovy viewer only after the host page is idle.
   Usage:  <script type="module" src="./rovy-embed.js"></script>
   Nothing heavy is fetched until first interaction (or 2.5s after load). */
const V = new URL('./viewer.js', import.meta.url).href;
let started = false;

function mount() {
  if (started) return;
  started = true;
  let host = document.getElementById('rovy-stage');
  if (!host) {
    host = document.createElement('div');
    host.id = 'rovy-stage';
    host.style.cssText = 'position:fixed;inset:auto 0 0 0;height:46vh;pointer-events:none;z-index:60';
    document.body.appendChild(host);
  }
  let cv = document.getElementById('cv');
  if (!cv) {
    cv = document.createElement('canvas');
    cv.id = 'cv';
    cv.style.cssText = 'display:block;width:100%;height:100%';
    host.appendChild(cv);
  }
  const link = document.createElement('link');
  link.rel = 'modulepreload';
  link.href = new URL('./three.module.js', import.meta.url).href;
  document.head.appendChild(link);
  import(V).catch((e) => { host.dataset.error = String(e); });
}

const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1200));
const afterLoad = () => idle(() => setTimeout(mount, 400), { timeout: 2000 });
if (document.readyState === 'complete') afterLoad();
else window.addEventListener('load', afterLoad, { once: true });

['pointerdown', 'touchstart', 'keydown'].forEach((ev) =>
  window.addEventListener(ev, mount, { once: true, passive: true }));

window.Rovy = { mount, get ready() { return started; } };
