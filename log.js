// Play log (no names) for improving the game (this web page only; never inside YouTube).
// Sends: a random browser number (to count players), paw taps, catches and bee movements. No name, email, location or device ID.
(() => {
  'use strict';
  const g = window.beeGame;
  if (!g || window.ytgame?.IN_PLAYABLES_ENV || navigator.webdriver || navigator.globalPrivacyControl) return;
  addEventListener('hashchange', () => /log=(on|off)/.test(location.hash) && location.reload());
  const URL_ = 'https://firestore.googleapis.com/v1/projects/bee-pounce-for-cats/databases/(default)/documents/plays?documentId=';
  const ME = 'bee-pounce-player', QUEUE = 'bee-pounce-unsent', SAVED = 'bee-pounce-for-cats';
  const id = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  let me; try { if (/log=(on|off)/.test(location.hash)) localStorage.setItem('bee-pounce-log', RegExp.$1); if (localStorage.getItem('bee-pounce-log') === 'off') { localStorage.removeItem('bee-pounce-unsent'); return; } me = JSON.parse(localStorage.getItem(ME)); if (!/^[0-9a-f]{32}$/.test(me?.id)) me = { id: id(), visits: 0 }; me.visits++; localStorage.setItem(ME, JSON.stringify(me)); } catch { return; } // no storage: play normally, log nothing
  let play = id(), saved = ''; try { saved = (localStorage.getItem(SAVED) || '').slice(0, 10000); } catch {}
  // Unsent parts wait in this browser, so closing the page or losing Wi-Fi does not lose them.
  const read = () => { try { const q = JSON.parse(localStorage.getItem(QUEUE)); return Array.isArray(q) ? q : []; } catch { return []; } };
  const write = (q) => { try { localStorage.setItem(QUEUE, JSON.stringify(q.length > 60 ? [...q.slice(0, -59).filter((x) => x.id.endsWith('_0')).slice(-20), ...q.slice(-59)] : q)); } catch {} };
  let n = 0, seconds = 0, hiddenAt = 0, last = performance.now(), events = [], lastPaw = -99, busy = false;
  const at = () => Math.round(seconds * 10) / 10;
  const L = () => Math.min(84, Math.max(44, Math.min(innerWidth, innerHeight) * 0.12));

  const off = () => { try { return localStorage.getItem('bee-pounce-log') === 'off'; } catch { return true; } }; // may change in another tab
  function pack() { // move what happened into the queue
    if (off()) { events = []; return; }
    if (n && !events.some((e) => 'pcba'.includes(e[1]))) { events = []; return; } // nobody is playing
    const f = { user: { stringValue: me.id }, play: { stringValue: play }, n: { integerValue: String(n) }, ver: { stringValue: g.version }, when: { integerValue: String(Date.now()) }, sec: { integerValue: String(Math.round(seconds)) }, events: { stringValue: JSON.stringify(events) } };
    if (!n) Object.assign(f, { w: { integerValue: String(Math.max(1, innerWidth)) }, h: { integerValue: String(Math.max(1, innerHeight)) }, visits: { integerValue: String(me.visits) }, saved: { stringValue: saved } });
    const q = read(); q.push({ id: `${play}_${n}`, fields: f }); write(q); n++; events = [];
  }
  async function send() {
    if (busy || off()) return; busy = true;
    try {
      for (let q = read(); q.length && !off(); q = read()) {
        const { id: doc, fields } = q[0];
        const r = await fetch(URL_ + doc, { method: 'POST', body: JSON.stringify({ fields }), keepalive: true, signal: AbortSignal.timeout?.(15000) });
        if (!r.ok && ![400, 403, 409].includes(r.status)) break; // try again later; 409 = already stored, 400/403 = never accepted
        write(read().filter((x) => x.id !== doc));
      }
    } catch {} // offline: keep the queue
    busy = false;
  }

  addEventListener('pointerdown', (e) => { // [seconds, 'p', x%, y%, distance from the bee in body lengths, what the bee was doing]
    lastPaw = seconds; const b = g.bug;
    events.push([at(), 'p', Math.round(e.clientX / innerWidth * 100), Math.round(e.clientY / innerHeight * 100), Math.round(Math.hypot(e.clientX - b.x, e.clientY - b.y) / L() * 10) / 10, b.state]);
    if (events.length > 300) pack();
  }, true);
  addEventListener('bee-call', (e) => events.push([at(), 'a', ...e.detail])); // sound.js called the cat (or stayed silent for comparison)
  let state = g.bug.state, bats = 0;
  function watch(time) {
    requestAnimationFrame(watch); seconds += Math.min(0.5, Math.max(0, (time - last) / 1000)); last = time;
    const b = g.bug;
    if (b.state === 'caught' && b.bats > bats && state === 'caught') events.push([at(), 'b']); // batting a caught bee
    bats = b.bats;
    if (b.state !== state) { state = b.state; if (state === 'caught') events.push([at(), 'c']); else if (seconds - lastPaw < 30) events.push([at(), 's', state]); }
  }
  requestAnimationFrame(watch);
  pack(); send();
  setInterval(() => { pack(); send(); }, 20000);
  const leave = () => { hiddenAt ||= Date.now(); pack(); send(); };
  const back = () => { // after a long break it is a new visit, even if the tab stayed open
    if (hiddenAt && Date.now() - hiddenAt > 30 * 60e3) {
      play = id(); n = 0; seconds = 0; lastPaw = -99; events = []; me.visits++; dispatchEvent(new Event('bee-visit')); // sound.js chooses again
      try { localStorage.setItem(ME, JSON.stringify(me)); saved = (localStorage.getItem(SAVED) || '').slice(0, 10000); } catch {}
      pack(); send();
    }
    hiddenAt = 0; last = performance.now();
  };
  document.addEventListener('visibilitychange', () => (document.hidden ? leave() : back())); addEventListener('pagehide', leave); addEventListener('pageshow', back); addEventListener('online', send);
})();
