// 고양이용 꿀벌 잡기. 외부 자원 없이 canvas로만 그린다. 길이 단위는 CSS px, 시간은 초.
(() => {
  'use strict';
  const yt = window.ytgame; // SDK가 막힌 환경(로컬 파일 등)에서는 undefined
  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

  // 같은 seed면 같은 움직임이 나온다(검수·녹화용).
  let seed = Date.now() >>> 0;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rand = (a, b) => a + (b - a) * rnd();

  // ---- 고양이마다 배우기 ----
  // 어떤 움직임 뒤에 앞발이 나왔는지 세어, 반응이 좋은 쪽을 더 자주 고른다. 모든 선택지는 계속 조금씩 섞는다.
  // 기록은 유튜브 저장 기능에만 남긴다(외부 전송 없음, 개인정보 없음).
  const ARMS = { move: ['dash', 'walk', 'loop'], entry: ['enter', 'peek'], rest: ['short', 'normal', 'long'], pace: ['slow', 'normal', 'fast'] };
  const CREDIT = { move: 5, entry: 6, rest: 5, pace: 20 }; // 고른 뒤 몇 초 안의 앞발질까지 그 선택 덕분으로 볼지
  const brain = { v: 1, arms: {}, total: { sessions: 0, seconds: 0, swats: 0, catches: 0, bats: 0 }, history: [] };
  for (const g in ARMS) { brain.arms[g] = {}; for (const k of ARMS[g]) brain.arms[g][k] = [0, 0]; } // [고른 횟수, 반응 횟수]
  const now = { seconds: 0, swats: 0, catches: 0, bats: 0, last: 0 }; // 이번 놀이
  const recent = []; // 아직 반응을 기다리는 선택들. 길게 걸리는 동작이 유리해지지 않게 각자 같은 시간만큼 기다린다
  function choose(group, prior) {
    const arms = brain.arms[group], keys = Object.keys(prior).filter((k) => prior[k] > 0);
    const score = (k) => (arms[k][1] + 1.5) / (arms[k][0] + 6);
    const mean = keys.reduce((s, k) => s + score(k), 0) / keys.length;
    const weight = keys.map((k) => prior[k] * clamp((score(k) / mean) ** 2, 0.3, 3));
    let x = rnd() * weight.reduce((a, b) => a + b, 0), pick = keys[keys.length - 1];
    for (let i = 0; i < keys.length; i++) { x -= weight[i]; if (x <= 0) { pick = keys[i]; break; } }
    const awake = clock - lastNear < 40; // 고양이가 벌을 노리고 있을 때만 배운다
    if (awake) {
      arms[pick][0]++; recent.push({ group, pick, at: clock });
      if (arms[pick][0] > 80) for (const k in arms) arms[k] = arms[k].map((n) => n / 2); // 오래된 반응은 천천히 잊는다
    }
    return pick;
  }
  function reward() {
    for (const c of recent) if (clock - c.at < CREDIT[c.group]) brain.arms[c.group][c.pick][1]++;
    recent.length = 0; // 한 선택은 한 번만 보상받는다
  }
  const PACE = { slow: 0.85, normal: 1, fast: 1.18 }, REST = { short: 0.65, normal: 1, long: 1.45 };

  let W = 0, H = 0, L = 50; // L: 몸길이
  let clock = 0;
  let missStreak = 0, catchStreak = 0, sinceTouch = 0, lastNear = -99; // lastNear: 벌 가까이를 친 마지막 시각
  let level = 0; // 0 보통 ~ 1 잘 잡는 고양이. 잡으면 오르고 놓치거나 쉬면 내려간다
  const struggling = () => missStreak >= 5; // 계속 놓치는 고양이에게는 확실히 잡을 기회를 준다

  // walk: 걸은 거리(몸길이 배수), z: 떠 있는 높이 0~1, size: 이번 벌의 크기
  const bug = { x: 0, y: 0, dir: 0, speed: 0, want: 0, tx: 0, ty: 0, turnRate: 9, state: 'hidden', t: 0.5, age: 0, flip: 0, alpha: 1, pace: 1, vx: 0, vy: 0, roll: 0, bats: 0, walk: 0, z: 0, size: 1 };

  const offscreen = (m) => bug.x < -m || bug.y < -m || bug.x > W + m || bug.y > H + m;
  const go = (state, t) => { bug.state = state; bug.t = t; bug.age = 0; };

  function aimInside(near) {
    const m = L * 1.1;
    for (let i = 0; i < 12; i++) {
      const a = rand(0, TAU), d = rand(2.5, near ? 5 : 9) * L;
      const x = bug.x + Math.cos(a) * d, y = bug.y + Math.sin(a) * d;
      if (x > m && y > m && x < W - m && y < H - m) { bug.tx = x; bug.ty = y; return; }
    }
    bug.tx = rand(0.3, 0.7) * W; bug.ty = rand(0.3, 0.7) * H;
  }

  function enter(quick) {
    const e = Math.floor(rand(0, 4)), out = L * 0.9;
    if (e < 2) { bug.x = e ? W + out : -out; bug.y = rand(0.2, 0.8) * H; }
    else { bug.x = rand(0.2, 0.8) * W; bug.y = e === 3 ? H + out : -out; }
    bug.tx = lerp(bug.x, W / 2, 0.3) + rand(-1, 1) * L;
    bug.ty = lerp(bug.y, H / 2, 0.3) + rand(-1, 1) * L;
    bug.dir = Math.atan2(bug.ty - bug.y, bug.tx - bug.x);
    bug.speed = 0; bug.want = (quick ? 7 : 2.6) * L; bug.turnRate = 8;
    bug.flip = 0; bug.alpha = 1;
    bug.z = 0; bug.size = rand(0.9, 1.15); bug.pace = PACE[choose('pace', { slow: 1, normal: 2, fast: 1 })];
    go(quick ? 'enter' : 'walk', 5); // 잡힌 직후에는 다음 벌이 바로 날아 들어온다
  }

  // 화면 끝에서 머리만 내밀고 눈치를 본다
  function peek() {
    const e = Math.floor(rand(0, 4)), side = rand(0.2, 0.8), out = 0.8 * L, sit = 0.05 * L;
    const at = (d) => (e === 0 ? [d, side * H] : e === 1 ? [W - d, side * H] : e === 2 ? [side * W, d] : [side * W, H - d]);
    [bug.x, bug.y] = at(-out); [bug.tx, bug.ty] = at(sit);
    bug.dir = [0, Math.PI, Math.PI / 2, -Math.PI / 2][e];
    bug.speed = 0; bug.flip = 0; bug.alpha = 1; bug.z = 0; bug.size = rand(0.9, 1.15); bug.pace = PACE[choose('pace', { slow: 1, normal: 2, fast: 1 })];
    go('peek', rand(1.2, 2.2));
  }

  // 한 동작이 끝나면 다음 동작을 고른다.
  function decide() {
    if (sinceTouch > 6 && rnd() < 0.55) { // 반응이 없으면 가운데로 나와 유인한다
      bug.tx = rand(0.35, 0.65) * W; bug.ty = rand(0.35, 0.65) * H;
      if (Math.hypot(bug.tx - bug.x, bug.ty - bug.y) < 2 * L) return go('lure', rand(1, 1.8));
      bug.want = 5 * L; bug.turnRate = 9; return go('walk', 4);
    }
    if (struggling()) { aimInside(true); bug.want = 1.4 * L; bug.turnRate = 5; return go('walk', rand(0.4, 0.9)); }
    const edge = Math.min(bug.x, bug.y, W - bug.x, H - bug.y);
    const pace = 1 + Math.min(catchStreak, 6) * 0.05;
    if (rnd() < 0.08) { // 화면 밖으로 숨기
      const left = bug.x, top = bug.y, right = W - bug.x, bottom = H - bug.y;
      const m = Math.min(left, top, right, bottom), o = 1.5 * L;
      bug.tx = m === left ? -o : m === right ? W + o : bug.x;
      bug.ty = m === left || m === right ? bug.y : m === top ? -o : H + o;
      bug.want = 6 * L; bug.turnRate = 10; return go('leave', 6);
    }
    const move = choose('move', { loop: edge > 2.2 * L ? 0.35 : 0, dash: 0.325 + 0.217 * level, walk: 0.325 - 0.217 * level });
    if (move === 'loop') { // 제자리에서 빙글빙글 난다
      bug.spin = rnd() < 0.5 ? -8 : 8; bug.want = 8.5 * L; bug.tx = bug.x + 99 * L; bug.ty = bug.y;
      go('loop', rand(1.4, 1.9));
    } else if (move === 'dash') { aimInside(false); bug.want = rand(7, 10) * L * pace; bug.turnRate = 13; go('dash', rand(0.35, 0.9)); }
    else { aimInside(true); bug.want = rand(1.6, 3) * L * pace; bug.turnRate = 5; go('walk', rand(0.7, 2)); }
  }

  function flee(px, py) {
    const easy = missStreak >= 3; // 계속 놓치면 덜 도망가서 잡을 수 있게 한다
    const a = Math.atan2(bug.y - py, bug.x - px) + rand(-0.45, 0.45);
    const d = (struggling() ? 1.2 : easy ? 3 : rand(5, 7)) * L;
    bug.tx = bug.x + Math.cos(a) * d; bug.ty = bug.y + Math.sin(a) * d;
    if (easy || rnd() < 0.7) { // 벽 쪽으로 몰리면 옆으로 꺾는다
      const m = L;
      bug.tx = clamp(bug.tx, m, W - m); bug.ty = clamp(bug.ty, m, H - m);
      if (Math.hypot(bug.tx - bug.x, bug.ty - bug.y) < 1.5 * L) aimInside(easy);
    }
    bug.want = (struggling() ? 3 : easy ? 8 : 14) * L; bug.turnRate = 26;
    go('flee', easy ? 0.4 : rand(0.5, 0.8));
  }

  function step(dt) {
    clock += dt; sinceTouch += dt; if (now.swats && sinceTouch < 40) now.seconds += dt; // 실제로 논 시간만 센다
    if (sinceTouch > 15) { level = Math.max(0, level - dt * 0.1); missStreak = 0; }
    bug.t -= dt; bug.age += dt;
    const s = bug.state;
    if (s === 'hidden') { if (bug.t <= 0) { const p = bug.quick ? 0.3 : 0.5; if (choose('entry', { enter: 1 - p, peek: p }) === 'peek') peek(); else enter(bug.quick); bug.quick = false; } return; }
    if (s === 'caught') {
      const slow = Math.exp(-dt * 4), m = L * 0.6; // 발로 치면 미끄러지며 구르다 멈춘다. 화면 끝에서는 튕긴다
      bug.x += bug.vx * dt; bug.y += bug.vy * dt; bug.dir += bug.roll * dt;
      bug.vx *= slow; bug.vy *= slow; bug.roll *= slow;
      if ((bug.x < m && bug.vx < 0) || (bug.x > W - m && bug.vx > 0)) bug.vx *= -0.7;
      if ((bug.y < m && bug.vy < 0) || (bug.y > H - m && bug.vy > 0)) bug.vy *= -0.7;
      bug.flip = Math.min(1, bug.age / 0.16); bug.z *= Math.exp(-dt * 20);
      const seen = clamp((2.3 - bug.age) / 0.4, 0, 1);
      bug.alpha = seen > bug.alpha ? Math.min(seen, bug.alpha + dt * 5) : seen; // 사라지다 맞으면 서서히 다시 진해진다
      if (bug.age > 2.3) { bug.quick = true; go('hidden', rand(0.05, 0.2)); }
      return;
    }
    if (s === 'peek') {
      const k = Math.min(1, dt * 5);
      bug.x += (bug.tx - bug.x) * k; bug.y += (bug.ty - bug.y) * k;
      if (bug.age > 0.5) bug.dir += Math.cos(clock * 9) * 2.6 * dt; // 고개를 갸웃거린다
      for (const [x, y, size] of held.values()) paw(x, y, size, false);
      if (bug.state === 'peek' && bug.t <= 0) {
        if (rnd() < 0.35) { bug.tx = bug.x - Math.cos(bug.dir) * 3 * L; bug.ty = bug.y - Math.sin(bug.dir) * 3 * L; bug.want = 7 * L; bug.turnRate = 14; go('leave', 3); }
        else { aimInside(false); bug.want = 9 * L; bug.turnRate = 13; go('dash', 0.8); }
      }
      return;
    }
    const still = s === 'pause' || s === 'lure' || s === 'flinch';
    const dx = bug.tx - bug.x, dy = bug.ty - bug.y, dist = Math.hypot(dx, dy);
    let want = still ? 0 : s === 'loop' ? bug.want : bug.want * (struggling() ? 1 : bug.pace);
    if (s === 'lure') { // 제자리에서 짧게 몸을 튼다
      bug.dir += Math.sin(clock * 17) * 2.4 * dt * (Math.sin(clock * 3.1) > 0 ? 1 : 0.15);
    } else if (s === 'flinch') {
      bug.dir += turn(bug.dir, bug.face) * Math.min(1, dt * 16);
    } else if (s === 'loop') bug.dir += bug.spin * dt;
    else if (!still) {
      const zig = s === 'flee' ? Math.sin(bug.age * 21) * 0.6 : Math.sin(clock * 5.3) * 0.22;
      const d = turn(bug.dir, Math.atan2(dy, dx) + zig);
      bug.dir += clamp(d, -bug.turnRate * dt, bug.turnRate * dt);
      if (Math.abs(d) > 1.2) want *= 0.45;
    }
    bug.speed += (want - bug.speed) * Math.min(1, dt * (want > bug.speed ? 16 : 24));
    if (bug.speed < 1) bug.speed = 0;
    bug.x += Math.cos(bug.dir) * bug.speed * dt;
    bug.y += Math.sin(bug.dir) * bug.speed * dt;
    bug.walk += (bug.speed * dt) / L;
    const flying = s === 'flee' || s === 'dash' || s === 'leave' || s === 'enter' || s === 'loop';
    bug.z += ((flying ? 1 : 0) - bug.z) * Math.min(1, dt * (flying ? 14 : 9));
    for (const [x, y, size] of held.values()) paw(x, y, size, false); // 올려 둔 발 밑으로 들어와도 잡힌다
    if (bug.state === 'caught') return;
    if (bug.age > 0.3 && s !== 'walk' && s !== 'enter' && offscreen(L * 0.85)) return go('hidden', rand(0.9, 2));
    if (still) { if (bug.t <= 0) decide(); }
    else if (dist < 0.4 * L || bug.t <= 0) {
      if (s === 'leave' && !offscreen(L * 0.85) && bug.t > 0) return;
      const inside = bug.x > 0 && bug.y > 0 && bug.x < W && bug.y < H;
      if (!inside) { aimInside(false); bug.want = 4 * L; return go('walk', 4); }
      const rest = struggling() ? rand(2, 3.2) : missStreak >= 3 ? rand(1.2, 2.4) : (s === 'flee' ? rand(0.5, 1.1) : rand(0.4, 1.7) * REST[choose('rest', { short: 1, normal: 2, long: 1 })]) * (1 - 0.6 * level);
      go('pause', rest);
    }
  }

  // 앞발 입력
  let lastMiss = -1, lastCatch = -99;
  const held = new Map(); // 화면에 올려 둔 발
  const alive = () => bug.state !== 'hidden' && bug.state !== 'caught';
  // 잡은 벌을 툭툭 치면 굴러간다. 칠 때마다 사라지는 때가 미뤄지고, 12번이면 끝난다
  let lastBat = -1;
  function bat(px, py, size) {
    const dx = bug.x - px, dy = bug.y - py, d = Math.hypot(dx, dy);
    if (bug.age < 0.25 || clock - lastBat < 0.12 || bug.bats >= 12 || bug.alpha < 0.5) return;
    if (d > L * 1.6 + Math.min(size / 2, 95)) return; // 잡은 벌은 조금 빗나가도 굴러간다
    lastBat = clock; bug.bats++; now.bats++; bug.age = Math.min(bug.age, 0.6);
    const a = d < 4 ? rand(0, TAU) : Math.atan2(dy, dx) + rand(-0.3, 0.3), v = rand(7, 10) * L;
    bug.vx = Math.cos(a) * v; bug.vy = Math.sin(a) * v; bug.roll = (rnd() < 0.5 ? -1 : 1) * rand(12, 20);
  }
  let lastSwat = -1;
  const NEAR = 3; // 벌에서 몸길이 3배 안쪽만 벌을 노린 앞발질로 본다(고양이 기록 2회: 그보다 먼 27번은 한 번도 못 잡음)
  function paw(px, py, size, down) {
    const d = Math.hypot(px - bug.x, py - bug.y), near = d < NEAR * L;
    if (down) {
      sinceTouch = 0; if (near) lastNear = clock;
      if (clock - lastSwat > 0.15) { now.swats++; now.last = now.seconds; }
      if (near && alive()) reward();
      lastSwat = clock;
    }
    if (bug.state === 'caught') return bat(px, py, size);
    if (!alive() || offscreen(0)) return; // 화면 밖에서는 잡히는 모습이 안 보이므로 판정하지 않는다
    const reach = Math.max(30, L * 0.62) + Math.min(size / 2, 95) + (struggling() ? L * 0.7 : missStreak >= 3 ? L * 0.25 : 0);
    if (d <= reach) {
      missStreak = 0; catchStreak++; now.catches++; 
      level = clock - lastCatch < 9 ? Math.min(1, level + 0.2) : level * 0.4; // 빠르게 연달아 잡을 때만 어려워진다
      lastCatch = clock;
      bug.speed = 0; bug.hitDir = bug.dir;
      bug.vx = bug.vy = bug.roll = bug.bats = 0;
      go('caught', 9);
    } else if (down && near) {
      if (clock - lastMiss > 0.15) { missStreak++; level = Math.max(0, level - 0.25); } // 발가락 여러 개가 함께 닿아도 한 번으로 센다
      lastMiss = clock; catchStreak = 0;
      flee(px, py);
    } else if (down && (bug.state === 'pause' || bug.state === 'lure')) {
      bug.face = bug.dir + clamp(turn(bug.dir, Math.atan2(bug.y - py, bug.x - px)), -0.9, 0.9);
      go('flinch', rand(0.35, 0.7));
    }
  }
  let paused = false;
  const drop = (e) => held.delete(e.pointerId);
  for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, drop);
  const spot = (e, down) => {
    if (paused) return;
    const size = e.pointerType === 'touch' ? Math.max(e.width, e.height) : 0;
    held.set(e.pointerId, [e.clientX, e.clientY, size]);
    paw(e.clientX, e.clientY, size, down);
  };
  canvas.addEventListener('pointerdown', (e) => spot(e, true));
  canvas.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') spot(e, false); });
  for (const n of ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'contextmenu', 'dblclick', 'selectstart'])
    document.addEventListener(n, (e) => e.preventDefault(), { passive: false });

  // ---- 그리기 (몸길이 = 1, 오른쪽이 머리) ----
  const INK = '#23262e';
  const YELLOW = ['#ffc928', '#ffd54a', '#f7b80f', '#ffdf73'], DARK = ['#23262e', '#30343e', '#1a1c22'], CREAM = ['#fff0c2', '#ffe7a3', '#fff6da'];
  function ellipse(c, x, y, rx, ry, fill, rot = 0) { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fillStyle = fill; c.fill(); }
  function line(c, w, color, x0, y0, x1, y1, x2, y2) {
    c.beginPath(); c.moveTo(x0, y0);
    if (x2 === undefined) c.lineTo(x1, y1); else c.quadraticCurveTo(x1, y1, x2, y2);
    c.lineWidth = w; c.strokeStyle = color; c.lineCap = 'round'; c.stroke();
  }

  // 털은 선이 수천 개라 매번 그리지 않고, 화면 크기가 정해질 때 그림 두 장(등·배)으로 만들어 둔다.
  const BOX = 1.3;
  let topSprite, bellySprite;
  function sprite(paint) {
    const s = document.createElement('canvas'), px = Math.ceil(L * 1.15 * 1.12 * BOX * dpr);
    s.width = s.height = px;
    const c = s.getContext('2d'); c.scale(px / BOX, px / BOX); c.translate(BOX / 2, BOX / 2);
    let k = 5; const R = () => (k = (k * 16807) % 2147483647) / 2147483647; // 털 모양은 항상 같게
    const any = (a) => a[Math.floor(R() * a.length)];
    const fur = (cx, cy, rx, ry, n, len, pick) => {
      const hairs = Array.from({ length: n }, () => { const a = R() * TAU; return [Math.sqrt(R()), a]; }).sort((p, q) => q[0] - p[0]);
      for (const [q, a] of hairs) {
        const x = cx + Math.cos(a) * rx * q, y = cy + Math.sin(a) * ry * q, o = a + (R() - 0.5) * 0.7, l = len * (0.6 + R() * 0.6);
        line(c, 0.013, any(pick(x)), x, y, x + Math.cos(o) * l, y + Math.sin(o) * l);
      }
    };
    paint(c, fur); return s;
  }
  function makeSprites() {
    const stripe = (x) => (x < -0.38 || (x > -0.27 && x < -0.13) || (x > 0.02 && x < 0.15) ? DARK : YELLOW);
    const body = (c, fur) => { ellipse(c, -0.08, 0, 0.4, 0.31, '#f7b80f'); fur(-0.08, 0, 0.4, 0.31, 1900, 0.055, stripe); };
    const head = (c, fur) => { ellipse(c, 0.36, 0, 0.15, 0.17, INK); fur(0.36, 0, 0.14, 0.16, 260, 0.035, () => DARK); };
    topSprite = sprite((c, fur) => {
      body(c, fur); head(c, fur);
      for (const s of [-1, 1]) {
        ellipse(c, 0.43, 0.08 * s, 0.05, 0.05, '#fff'); ellipse(c, 0.44, 0.08 * s, 0.034, 0.034, '#15181f');
        ellipse(c, 0.451, 0.08 * s - 0.0125, 0.012, 0.012, '#fff');
      }
    });
    bellySprite = sprite((c, fur) => {
      body(c, fur); fur(-0.08, 0, 0.27, 0.2, 900, 0.045, () => CREAM); head(c, fur);
      for (const s of [-1, 1]) { c.beginPath(); c.arc(0.43, 0.08 * s, 0.047, -1.2, 1.2); c.lineWidth = 0.02; c.strokeStyle = '#fff'; c.lineCap = 'round'; c.stroke(); }
    });
  }
  const stamp = (s) => ctx.drawImage(s, -BOX / 2, -BOX / 2, BOX, BOX);

  function antennae(lively) {
    for (const s of [-1, 1]) {
      const w = (Math.sin(clock * 9 + s * 1.3) * 0.022 + Math.sin(clock * 2.3 + s) * 0.018) * lively;
      line(ctx, 0.024, INK, 0.4, 0.06 * s, 0.49, 0.09 * s, 0.55, (0.17 + w) * s);
      ellipse(ctx, 0.555, (0.18 + w) * s, 0.032, 0.032, INK);
    }
  }
  function wings(spread, alpha) {
    for (const s of [-1, 1]) {
      ctx.save(); ctx.scale(1, s); ctx.translate(0.1, 0.08); ctx.rotate(spread); ctx.globalAlpha = bug.alpha * alpha;
      ellipse(ctx, 0.21, 0, 0.23, 0.115, 'rgba(196,222,245,.82)');
      ctx.lineWidth = 0.012; ctx.strokeStyle = 'rgba(95,135,175,.8)'; ctx.stroke();
      line(ctx, 0.008, 'rgba(95,135,175,.6)', 0.03, 0, 0.36, 0.01);
      ctx.restore();
    }
  }
  function drawTop() {
    antennae(1);
    for (const s of [-1, 1]) [0.2, -0.02, -0.22].forEach((x, i) => { // 짧은 발. 날 때는 몸 밑으로 접는다
      const swing = Math.sin(bug.walk * 11 + (i % 2 ? Math.PI : 0) + (s > 0 ? Math.PI : 0)) * 0.06 * Math.min(1, bug.speed / L);
      ellipse(ctx, x + swing * (1 - bug.z), (0.31 - 0.09 * bug.z) * s, 0.055, 0.075, INK);
    });
    stamp(topSprite);
    if (bug.z > 0.15) { // 빠른 날갯짓은 두 자리에 겹쳐 그려 떨림으로 보이게 한다
      const beat = Math.sin(clock * 95) * 0.28;
      wings(1.75 + beat, 0.75); wings(1.75 - beat, 0.35);
    } else wings(2.35 + (bug.state === 'lure' ? Math.sin(clock * 60) * 0.12 : 0), 1);
  }
  function drawBelly() {
    const kick = clamp((1.5 - bug.age) / 0.5, 0, 1); // 버둥거리다 멈춘다
    antennae(kick);
    for (const s of [-1, 1]) { ctx.save(); ctx.globalAlpha = bug.alpha * 0.75; ellipse(ctx, 0, 0.4 * s, 0.27, 0.13, '#cfe3f5', 0.35 * s); ctx.restore(); }
    stamp(bellySprite);
    for (const s of [-1, 1]) [0.14, -0.06, -0.24].forEach((x, i) => {
      const w = Math.sin(clock * 24 + i * 2.1 + s) * 0.045 * kick;
      line(ctx, 0.05, INK, x, 0.13 * s, x + 0.03 + w, 0.2 * s); ellipse(ctx, x + 0.035 + w, 0.215 * s, 0.045, 0.045, INK);
    });
  }

  let dpr = 1;
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    if (bug.state === 'hidden') return;
    const size = L * bug.size, z = bug.z;
    ctx.globalAlpha = bug.alpha * (1 - 0.35 * z);
    ctx.save(); // 그림자: 높이 뜰수록 멀고 옅다
    ctx.translate(bug.x + (0.04 + 0.16 * z) * size, bug.y + (0.09 + 0.34 * z) * size); ctx.rotate(bug.dir); ctx.scale(size, size * 0.8);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.56);
    g.addColorStop(0, 'rgba(35,40,60,.26)'); g.addColorStop(1, 'rgba(35,40,60,0)');
    ellipse(ctx, 0, 0, 0.56, 0.56, g); ctx.restore();
    ctx.globalAlpha = bug.alpha; ctx.imageSmoothingQuality = 'high';
    ctx.save(); ctx.translate(bug.x, bug.y);
    ctx.rotate(bug.dir + Math.sin(bug.walk * 11) * 0.07 * (1 - z) * Math.min(1, bug.speed / L)); // 뒤뚱뒤뚱
    const k = size * (1 + 0.12 * z);
    ctx.scale(k, k * (0.6 + 0.4 * Math.abs(Math.cos(bug.flip * Math.PI)))); // 통통한 몸이 구르듯 뒤집힌다
    if (bug.flip > 0.5) drawBelly(); else drawTop();
    ctx.restore(); ctx.globalAlpha = 1;
  }

  function resize() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    if (W) { const kx = w / W, ky = h / H; bug.x *= kx; bug.y *= ky; bug.tx *= kx; bug.ty *= ky; }
    W = w; H = h; dpr = Math.min(3, window.devicePixelRatio || 1);
    L = clamp(Math.min(W, H) * 0.12, 44, 84);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    makeSprites();
    if (!paused) draw(); // 유튜브가 멈춘 동안에는 그리지 않는다
  }
  window.addEventListener('resize', resize);

  // 저장. loadData가 성공한 뒤에만 saveData를 부른다(필수 요건)
  let canSave = false, savedAt = '', saveClock = 0;
  function snapshot() {
    const t = {}; for (const k in brain.total) t[k] = Math.round(brain.total[k] + (k === 'sessions' ? (now.swats ? 1 : 0) : now[k]));
    const mine = now.swats ? [['seconds', 'swats', 'catches', 'bats', 'last'].map((k) => Math.round(now[k]))] : []; // [논 시간, 앞발질, 잡음, 굴리기, 마지막 앞발질]
    return { v: 1, arms: brain.arms, total: t, history: brain.history.concat(mine).slice(-200) };
  }
  function restore(text) {
    if (!text) return true;
    let o; try { o = JSON.parse(text); } catch { return true; } // 깨진 기록은 버리고 처음부터 배운다
    if (o?.v > 1) return false; // 더 새로운 판의 기록은 덮어쓰지 않는다
    if (!o || o.v !== 1) return true;
    const num = (n) => (Number.isFinite(n) && n >= 0 ? n : 0);
    for (const g in ARMS) for (const k of ARMS[g]) { const a = o.arms?.[g]?.[k]; if (Array.isArray(a)) { const n = Math.min(num(a[0]), 200); brain.arms[g][k][0] += n; brain.arms[g][k][1] += Math.min(num(a[1]), n); } }
    for (const k in brain.total) brain.total[k] = num(o.total?.[k]);
    if (Array.isArray(o.history)) brain.history = o.history.filter((h) => Array.isArray(h) && h.length === 5).map((h) => h.map(num)).slice(-200);
    return true;
  }
  async function save() {
    if (!canSave || !now.swats) return;
    const text = JSON.stringify(snapshot()); if (text === savedAt) return;
    try { await yt.game.saveData(text); savedAt = text; } catch { yt?.health?.logWarning?.(); }
  }
  let loading = false, loaded = false;
  async function load() { // 실패하면 다음 저장 때 다시 시도하고, 성공은 한 번만 한다
    if (loading || loaded || !yt?.game?.loadData) return;
    loading = true;
    try { const text = await yt.game.loadData(); loaded = true; canSave = restore(text) && typeof yt.game.saveData === 'function'; } catch { yt.health?.logWarning?.(); }
    loading = false;
  }

  let raf = 0, last = 0;
  function frame(time) {
    raf = requestAnimationFrame(frame);
    let dt = Math.min(0.05, (time - last) / 1000); last = time;
    while (dt > 0) { const d = Math.min(dt, 1 / 120); step(d); dt -= d; }
    draw();
    if (time - saveClock > 20000) { saveClock = time; if (loaded) save(); else load(); }
  }
  function resume() { if (raf) return; paused = false; last = performance.now(); raf = requestAnimationFrame(frame); }
  function pause() { save(); paused = true; held.clear(); cancelAnimationFrame(raf); raf = 0; }

  resize();
  yt?.system?.onPause?.(pause);
  yt?.system?.onResume?.(resume);
  resume(); load();
  requestAnimationFrame(() => { yt?.game?.firstFrameReady?.(); yt?.game?.gameReady?.(); });

  window.beeGame = { bug, version: '989291a1' }; // read by log.js
})();
