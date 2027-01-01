/* Only in the phone and iPad app: works offline, home screen tip, sharing the link. */
{
const el = id => document.getElementById(id), HIDE = 'retirement-planner-tip';
const inApp = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
let closed = false; try { closed = !!localStorage.getItem(HIDE); } catch {}
const tip = text => { if (closed || inApp) return; el('tiptext').textContent = text; el('tip').hidden = false; };
if (apple) tip('Keep this as an app: tap the Share button (it may be behind the ••• button), then Add to Home Screen. Do it before you enter your figures, because the app keeps its own copy and Safari can clear a plan that has not been opened for a week.');
let ask = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; el('install').hidden = false; tip('Keep this as an app. It gets its own icon and works without internet.'); });
addEventListener('appinstalled', () => { el('tip').hidden = true; });
el('install').addEventListener('click', async () => { if (!ask) return; const a = ask; ask = null; el('tip').hidden = true; a.prompt(); await a.userChoice; });
el('tipclose').addEventListener('click', () => { el('tip').hidden = true; try { localStorage.setItem(HIDE, '1'); } catch {} });
if (navigator.share) {
  el('share').hidden = false;
  // Shares the blank app's address only, never the figures in it.
  el('share').addEventListener('click', () => navigator.share({ title: 'Retirement planner', url: new URL('./', location.href).href }).catch(() => {}));
}
if (navigator.standalone) el('print').hidden = true;   // printing is unreliable from an iPhone home screen app
// Ask the browser not to clear the plan when it is short of space, once there is something to keep.
document.addEventListener('change', () => { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); }, { once: true });
}
