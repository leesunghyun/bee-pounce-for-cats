// Small bee sounds, as a trial on this web page only (never inside YouTube).
// Visits take turns with and without sound, so they can be compared.
// #sound=on or #sound=off chooses for this visit.
(() => {
  'use strict';
  const g = window.beeGame;
  if (!g || window.ytgame?.IN_PLAYABLES_ENV) return;
  const KEY = 'bee-pounce-sound', forced = /sound=(on|off)/.exec(location.hash)?.[1];
  const plain = g.version;
  let on = false;
  function newVisit() { // the first visit is a coin toss, then the two kinds take turns
    on = forced === 'on';
    if (!forced) try { const before = localStorage.getItem(KEY); on = before ? before !== 'on' : Math.random() < 0.5; localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { on = false; }
    g.version = plain + (forced ? 'f' : on ? 's' : ''); // log.js sends the version, so the kinds of visit stay apart. f: chosen by hand, not compared
  }
  newVisit();

  // Browsers allow sound only after a touch.
  const Ctx = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  const wake = () => { if (!on || !Ctx || document.hidden) return; try { ctx ||= new Ctx(); if (ctx.state !== 'running') ctx.resume()?.catch?.(() => {}); } catch { ctx = null; } };
  for (const n of ['pointerdown', 'pointerup', 'touchend', 'click']) addEventListener(n, wake, true);

  // A soft wing buzz that comes from the bee's side. Slow start and low volume, so it does not startle.
  function buzz(c, at, len, loud, pan) {
    const out = c.createGain(), tone = c.createBiquadFilter(), side = c.createStereoPanner?.();
    tone.type = 'bandpass'; tone.frequency.value = 1500; tone.Q.value = 0.5;
    out.gain.setValueAtTime(0.0001, at); out.gain.linearRampToValueAtTime(loud, at + Math.min(0.08, len / 3)); out.gain.setValueAtTime(loud, at + len * 0.6); out.gain.linearRampToValueAtTime(0.0001, at + len);
    for (const [hz, wave] of [[215, 'sawtooth'], [221, 'sawtooth'], [430, 'square']]) {
      const o = c.createOscillator(), v = c.createGain(); o.type = wave; v.gain.value = wave === 'square' ? 0.15 : 0.5;
      o.frequency.setValueAtTime(hz * 0.9, at); o.frequency.linearRampToValueAtTime(hz * 1.12, at + len * 0.4); o.frequency.linearRampToValueAtTime(hz * 0.95, at + len);
      o.connect(v).connect(tone); o.start(at); o.stop(at + len + 0.02);
    }
    if (side) { side.pan.value = pan; tone.connect(out).connect(side).connect(c.destination); } else tone.connect(out).connect(c.destination);
  }
  // A dry rustle, like small feet in leaves: a few short bursts of high noise.
  function rustle(c, at, loud, pan) {
    const side = c.createStereoPanner?.(), end = side || c.destination; if (side) { side.pan.value = pan; side.connect(c.destination); }
    for (const [t, len, v] of [[0, 0.09, 0.7], [0.16, 0.06, 1], [0.27, 0.11, 0.8], [0.55, 0.07, 0.9], [0.66, 0.12, 0.6]]) {
      const b = c.createBuffer(1, Math.ceil(len * c.sampleRate), c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / d.length) ** 2 * (Math.random() < 0.5 ? 1 : 0.35);
      const s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(); s.buffer = b; f.type = 'highpass'; f.frequency.value = 3500; a.gain.value = loud * v;
      s.connect(f).connect(a).connect(end); s.start(at + t);
    }
  }
  const pan = () => Math.max(-0.7, Math.min(0.7, (g.bug.x / innerWidth) * 1.4 - 0.7));
  const ready = () => on && ctx?.state === 'running' && !document.hidden;
  const wings = (len, loud) => { if (ready()) try { buzz(ctx, ctx.currentTime + 0.01, len, loud, pan()); } catch {} };

  // When the cat stops touching the screen, call it back a few times, then stay quiet. A silent visit keeps the same times for comparison.
  const CALLS = [20, 45, 80, 125, 180, 240];
  let quiet = -1, called = 0, last = performance.now(), state = g.bug.state, lastWings = -99, clock = 0; // quiet: seconds since a paw came down or left, -1 before the first
  const paws = new Set(); // a paw resting on the screen is not called
  addEventListener('pointerdown', (e) => { paws.add(e.pointerId); quiet = 0; called = 0; }, true);
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { if (paws.delete(e.pointerId)) { quiet = 0; called = 0; } }, true);
  const rest = () => { paws.clear(); quiet = -1; called = 0; }; // after a break, wait for a touch again, with or without sound
  document.addEventListener('visibilitychange', () => { if (document.hidden) { rest(); ctx?.suspend?.()?.catch?.(() => {}); } }); // the next touch wakes it
  addEventListener('bee-visit', () => { rest(); newVisit(); }); // log.js: back after a long break
  function watch(time) {
    requestAnimationFrame(watch); const dt = Math.min(0.5, Math.max(0, (time - last) / 1000)); last = time; clock += dt;
    const s = g.bug.state;
    if (s !== state) {
      state = s;
      if (quiet >= 0 && quiet < 20 && clock - lastWings > 2.5 && ['caught', 'flee', 'dash', 'enter', 'loop'].includes(s)) { lastWings = clock; if (s === 'caught') wings(0.22, 0.1); else wings(0.35, 0.07); }
    }
    if (quiet < 0) return;
    quiet += dt;
    if (!paws.size && called < CALLS.length && quiet >= CALLS[called] && !['hidden', 'caught'].includes(s)) {
      const kind = Math.random() < 0.5 ? 'rustle' : 'buzz'; called++;
      if (ready()) try { if (kind === 'buzz') buzz(ctx, ctx.currentTime + 0.01, 0.9, 0.12, pan()); else rustle(ctx, ctx.currentTime + 0.01, 0.12, pan()); } catch {}
      dispatchEvent(new CustomEvent('bee-call', { detail: [ready() ? kind : on ? 'blocked' : 'none', called] }));
    }
  }
  requestAnimationFrame(watch);
  g.sound = { on: () => on, buzz, rustle, state: () => ctx?.state || 'none' }; // for checks
})();
