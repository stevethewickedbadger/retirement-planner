/* Only in the phone and iPad app: works offline, home screen steps, sharing the link. */
{
const el = id => document.getElementById(id), HIDE = 'retirement-planner-tip', ua = navigator.userAgent;
const inApp = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), apple = ipad || /iPhone|iPod/.test(ua), android = /Android/.test(ua);
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  // Show a new version straight away, unless someone has already started using the page.
  let used = !navigator.serviceWorker.controller;
  for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { used = true; }, { once: true });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!used) { used = true; location.reload(); } });
}
// In iPhone and iPad browsers, scroll the page inside itself, so Safari never shrinks its toolbar and hides the Share button.
if (apple && !inApp) document.documentElement.classList.add('steady');

// Little pictures of the buttons to look for.
const pic = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const SHARE = pic('<path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/>'), LINES = pic('<path d="M4 7h16M4 12h16M4 17h16"/>'), DOTS = pic('<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="4"/>'), UPDOTS = pic('<path d="M12 5v.01M12 12v.01M12 19v.01" stroke-width="4"/>'), DOWN = pic('<path d="M6 9l6 6 6-6"/>'), PLUS = pic('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/>');
const add = `Tap <b>Add to Home Screen</b> ${PLUS}.`, more = `The panel starts with people and apps to send to. Ignore those and tap <b>View More</b> ${DOWN}. If you don't see it, scroll the panel down.`, done = 'Leave <b>Open as Web App</b> switched on and tap <b>Add</b>.';
// Apple changed where these buttons are in 2025 (version 26) and again in 2026 (version 27).
const WAYS = {
  i27: ['iPhone, Safari, iOS 27', [`Tap the three lines ${LINES} in Safari’s own bar, just left of the website address. If you can't see them, tap the website address once to bring them back.`, `Tap <b>Share</b> ${SHARE}.`, more, add, done]],
  i26: ['iPhone, Safari, iOS 26', [`Look for the Share button ${SHARE} at the bottom of the screen and tap it. If it isn't there, tap the three dots ${DOTS} beside the address, then <b>Share</b>. If both have gone, tap the website address once to bring them back.`, more, add, done]],
  i18: ['iPhone, Safari, iOS 18 or older', [`Tap the Share button ${SHARE} in the middle of the bottom bar. If it has gone, tap the website address once to bring it back.`, 'The panel starts with people and apps to send to. Ignore those and scroll the panel down.', add, 'Tap <b>Add</b>.']],
  p26: ['iPad, Safari, iPadOS 26 or 27', [`Tap the Share button ${SHARE} at the top of the screen, near the right.`, more, add, done]],
  p18: ['iPad, Safari, iPadOS 18 or older', [`Tap the Share button ${SHARE} at the top right.`, 'Scroll the panel down.', add, 'Tap <b>Add</b>.']],
  chrome: ['iPhone or iPad, Chrome', [`Tap the Share button ${SHARE} at the right of the address bar.`, more, add, 'Tap <b>Add</b>.']],
  android: ['Android, Chrome', [`Tap the three dots ${UPDOTS} at the right of the address bar.`, 'Tap <b>Install and create shortcut</b>, then <b>Install</b>. On some phones this is called <b>Add to Home screen</b>.', 'Follow the steps on the screen.']],
  inside: ['Opened from WhatsApp, Mail, Facebook or another app', ['You may be looking at this inside the other app, which often can\'t add it. Tap <b>Copy the link</b> below.', 'Open <b>Safari</b> on an iPhone or iPad, or <b>Chrome</b> on Android.', 'Tap the address bar, paste the link and go to it.', 'Tap <b>Show me how</b> there and follow the steps.']]
};
const version = +(/Version\/(\d+)/.exec(ua) || [])[1] || 0;
const here = apple ? /CriOS/.test(ua) ? 'chrome' : !version || /FxiOS|EdgiOS|GSA|FBA[NV]|Instagram/.test(ua) ? 'inside' : ipad ? (version > 25 ? 'p26' : 'p18') : version > 26 ? 'i27' : version > 25 ? 'i26' : 'i18'
  : /; wv\)|FBA[NV]|Instagram|SamsungBrowser|Firefox/.test(ua) ? 'inside' : 'android';
const steps = k => { el('way').value = k; el('steplist').innerHTML = WAYS[k][1].map(s => `<li>${s}</li>`).join(''); el('carry').hidden = !'i27 i26 i18 p26 p18 chrome inside'.split(' ').includes(k); };
el('way').innerHTML = Object.entries(WAYS).map(([k, [t]]) => `<option value="${k}">${t}</option>`).join('');
el('way').addEventListener('change', e => steps(e.target.value));
const how = () => { steps(here); el('link').value = new URL('./', location.href).href; el('copied').textContent = ''; el('how').showModal(); el('how').scrollTop = 0; };
el('howclose').addEventListener('click', () => el('how').close());
el('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(el('link').value); el('copied').textContent = 'Copied.'; }
  catch { el('link').focus(); el('link').select(); el('copied').textContent = 'Press and hold the link, then tap Copy.'; }
});

let closed = false; try { closed = !!localStorage.getItem(HIDE); } catch {}
if (!inApp && (apple || android)) { el('addhome').hidden = false; el('tip').hidden = closed; }
let ask = null;   // Android and computers can offer a one-tap install
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; el('install').textContent = 'Add it now'; el('addhome').hidden = false; if (!closed) el('tip').hidden = false; });
addEventListener('appinstalled', () => { el('tip').hidden = el('addhome').hidden = true; });
const start = async () => { if (!ask) return how(); const a = ask; ask = null; el('install').textContent = 'Show me how'; a.prompt(); await a.userChoice; };
el('install').addEventListener('click', start); el('addhome').addEventListener('click', start);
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
