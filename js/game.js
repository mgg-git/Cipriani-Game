/* game.js — ThirdPersonController, BreathingTechnique, combattimento, IA, EnemyScalingSystem (spawn), ciclo di gioco */
(function (G) {
  const T = THREE, M = G.MULT;
  const units = []; G.units = units;
  let P = null, running = false; G.paused = false;
  const proj = [];
  const cam = { yaw: 0, pitch: 0.36, dist: 10.5, pos: new T.Vector3(), look: new T.Vector3() };
  G.cam = cam;
  G.joy = { x: 0, y: 0 };
  const keys = {};
  const sectState = {};
  const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const angTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
  const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
  const lerpAng = (a, b, k) => a + angDiff(a, b) * Math.min(1, k);
  const play = () => G.S.play;

  /* ---------- fazioni ---------- */
  const fac = u => (G.SECTS[u.faction] && G.S.absorbed[u.faction]) ? 'cipriani' : u.faction;
  function hostile(a, b) {
    if (!a || !b || !a.alive || !b.alive || a === b) return false;
    if (a.yield > 0 || b.yield > 0 || a.fleeing || b.fleeing) return false;
    const fa = fac(a), fb = fac(b);
    if (fa === fb) return false;
    if (fa === 'civili' || fb === 'civili' || fa === 'talento' || fb === 'talento') return false;
    if (fa === 'erranti' || fb === 'erranti') { const e = fa === 'erranti' ? a : b, o = e === a ? b : a; return !!e.challenged && (o === P || !!o.isAlly); }
    return true;
  }
  G.hostile = hostile;

  /* ---------- creazione unità ---------- */
  function addUnit(u) {
    Object.assign(u, { alive: true, vx: 0, vz: 0, cd: G.rnd(0.6, 1.6), wind: 0, stag: 0, yield: 0, flash: 0, anim: Math.random() * 6, retarget: 0, target: null });
    if (u.ang == null) u.ang = G.rnd(0, 6.28);
    u.hp = u.maxhp; u.hx = u.hx == null ? u.x : u.hx; u.hz = u.hz == null ? u.z : u.hz;
    u.y = G.groundY(u.x, u.z); u.mesh.root.position.set(u.x, u.y, u.z); G.scene.add(u.mesh.root);
    units.push(u); return u;
  }
  function removeUnit(u) { u.alive = false; G.scene.remove(u.mesh.root); const i = units.indexOf(u); if (i >= 0) units.splice(i, 1); if (P && P.lock === u) P.lock = null; }
  G.spawnMonster = (def, stars, x, z, o) => {
    const m = M[stars - 1], size = def.size * (0.85 + stars * 0.05);
    return addUnit(Object.assign({
      kind: def.shape === 'dragon' ? 'dragon' : 'beast', def, name: def.n, species: def.id, faction: 'mostri', stars,
      maxhp: Math.round(55 * m * def.hp), atk: 6 * m * def.atk, spd: 4.2 * def.spd * (1 + stars * 0.02),
      r: 0.55 * size, reach: 1.1 * size + 0.5, x, z, part: def.part, size, mesh: G.makeBeast(def, size), pers: G.pick(G.PERSONALITIES).n
    }, o || {}));
  };
  G.spawnHuman = (faction, stars, x, z, o) => {
    o = o || {}; const s = G.SECTS[faction], m = M[stars - 1];
    const mesh = G.makeHumanoid({ body: o.col || (s ? s.col : 0x7a7468), trim: o.trim || (s ? 0x2a2a2a : 0x5a4a3a), hair: o.hair || G.pick([0x1a1410, 0x3a2a1a, 0x5a4030, 0x777777]), scale: o.scale || 1, wide: o.wide || 1, blade: o.blade, weapon: o.weapon });
    return addUnit(Object.assign({
      kind: 'human', name: G.pick(G.NAMES) + ' ' + G.pick(G.EPITHETS), faction, rival: !!s, stars,
      maxhp: Math.round(60 * m * (o.hpMul || 1)), atk: 6 * m * (o.atkMul || 1), spd: 4.6, r: 0.45 * (o.scale || 1), reach: 2.1 * (o.scale || 1),
      x, z, mesh, pers: G.pick(G.PERSONALITIES).n, guard: 0.18 + stars * 0.025
    }, o));
  };

  /* ---------- giocatore ---------- */
  function makePlayer(x, z) {
    const L = G.S.look;
    const mesh = G.makeHumanoid({ body: 0xe8e2d4, trim: G.CIPRIANI_COL, hair: L.hair, eyes: L.eyes, wide: L.wide, blade: 0xe6ecf4 });
    P = { isPlayer: true, x, z, y: G.groundY(x, z), ang: Math.PI, r: 0.45, faction: 'cipriani', alive: true, mesh, get stars() { return G.S.stars; },
      hp: G.maxHP(), sp: G.maxSP() * 0.4, st: G.maxST(), act: null, actT: 0, dodgeT: 0, iframe: 0, dodgeStart: -9, perfectUsed: false,
      charging: false, chargeT: 0, form1: false, form7: false, lock: null, tokens: [], leap: null, slow: 0, hurtT: 0, stun: 0, dvx: 0, dvz: 0, anim: 0, combat: 0 };
    mesh.root.position.set(x, P.y, z); G.scene.add(mesh.root);
    G.P = P;
  }

  /* ---------- ThirdPersonController ---------- */
  function camBasis() { return { fx: -Math.sin(cam.yaw), fz: -Math.cos(cam.yaw), rx: Math.cos(cam.yaw), rz: -Math.sin(cam.yaw) }; }
  function updatePlayer(dt) {
    P.iframe -= dt; P.hurtT -= dt; P.stun -= dt; P.combat -= dt;
    const S = G.S;
    let jx = G.joy.x, jy = G.joy.y;
    if (keys.a) jx = -1; if (keys.d) jx = 1; if (keys.w) jy = -1; if (keys.s) jy = 1;
    const jl = Math.hypot(jx, jy); if (jl > 1) { jx /= jl; jy /= jl; }
    const b = camBasis(), mx = b.fx * -jy + b.rx * jx, mz = b.fz * -jy + b.rz * jx, ml = Math.hypot(mx, mz);
    // risorse
    if (P.charging) P.chargeT += dt;
    if (P.form1) { P.sp -= 5 * dt; if (P.sp <= 0) { P.form1 = false; G.toast('Respiro dell\'Eremita esaurito'); } }
    if (P.form7) { P.sp -= 12 * dt; if (P.sp <= 0) { P.form7 = false; G.toast('Cuore del Deserto esaurito'); } }
    P.sp = G.clamp(P.sp, 0, G.maxSP());
    if (P.dodgeT <= 0) P.st = Math.min(G.maxST(), P.st + 24 * (P.form1 ? 1.5 : 1) * dt);
    // balzo del Passo della Montagna
    if (P.leap) {
      const L = P.leap; L.t += dt; const k = Math.min(1, L.t / L.dur);
      P.x = L.sx + (L.tx - L.sx) * k; P.z = L.sz + (L.tz - L.sz) * k;
      P.y = G.groundY(P.x, P.z) + Math.sin(k * Math.PI) * (4 + Math.max(0, L.rise));
      P.iframe = 0.1;
      if (k >= 1) { P.leap = null; landPasso(L); }
      placePlayer(true); return;
    }
    // schivata
    if (P.dodgeT > 0) {
      P.dodgeT -= dt; moveBody(P, P.dvx * dt, P.dvz * dt);
    } else if (P.stun <= 0) {
      let sp = G.speed() * (P.form1 ? 1.25 : 1) * (P.charging ? 0.5 : 1) * (P.act ? 0.3 : 1);
      if (ml > 0.08) {
        moveBody(P, mx * sp * dt, mz * sp * dt);
        if (!P.act) P.ang = lerpAng(P.ang, Math.atan2(mx, mz), dt * 14);
      }
    }
    if (P.lock && (!P.lock.alive || D(P, P.lock) > 32 || P.lock.yield > 0)) P.lock = null;
    if (P.lock && (P.act || ml < 0.08)) P.ang = lerpAng(P.ang, angTo(P, P.lock), dt * 12);
    // azione d'attacco in corso
    if (P.act) {
      const a = P.act; a.t += dt;
      if (!a.hit && a.t >= a.hitAt) { a.hit = true; swing(a); }
      if (a.t >= a.dur) P.act = null;
    }
    placePlayer(false);
    animateHumanoid(P, ml > 0.08 && P.dodgeT <= 0 ? 1 : 0, dt);
  }
  function moveBody(o, dx, dz) {
    const nx = o.x + dx, nz = o.z + dz, step = Math.hypot(dx, dz);
    if (step > 0 && !o.leap) {
      const rise = G.groundY(nx, nz) - G.groundY(o.x, o.z);
      const slope = rise / step;
      if (slope > 0.9) { const k = G.clamp(1.6 - slope * 0.7, 0, 1); dx *= k; dz *= k; } // pendii impervi
    }
    o.x += dx; o.z += dz;
    const W = G.WORLD - 12; o.x = G.clamp(o.x, -W, W); o.z = G.clamp(o.z, -W, W);
    G.collide(o, o.r);
  }
  function placePlayer(air) {
    if (!air) P.y = G.groundY(P.x, P.z);
    P.mesh.root.position.set(P.x, P.y, P.z); P.mesh.root.rotation.y = P.ang;
    P.mesh.body.rotation.x = P.dodgeT > 0 ? 0.5 : 0;
    P.mesh.root.visible = !(P.iframe > 0 && P.dodgeT > 0 && Math.floor(play() * 30) % 2);
  }
  function animateHumanoid(u, moving, dt) {
    const m = u.mesh; u.anim += dt * (moving ? 10 : 2);
    const sw = moving ? Math.sin(u.anim) * 0.7 : 0;
    m.legL.rotation.x = sw; m.legR.rotation.x = -sw; m.armL.rotation.x = -sw * 0.6;
    let arm = -sw * 0.4;
    const a = u.isPlayer ? P.act : null;
    if (a) { const k = a.t / a.dur; arm = a.kind === 'P' ? (k < 0.5 ? -2.6 * k * 2 : -2.6 + (k - 0.5) * 2 * 3.6) : (k < 0.35 ? -1.6 : -1.6 + (k - 0.35) * 4); }
    else if (u.wind > 0) arm = -2.2;
    else if (u.swingT > 0) arm = 0.6;
    m.armR.rotation.x = arm;
    if (u.isPlayer && P.charging) { m.armL.rotation.x = -0.6; m.armR.rotation.x = -0.6; }
  }

  /* ---------- azioni del giocatore ---------- */
  const busy = () => !running || G.paused || !P || P.leap || P.dodgeT > 0 || P.stun > 0;
  function pushToken(k) {
    const t = play(); P.tokens.push({ k, t }); P.tokens = P.tokens.filter(x => t - x.t < 3).slice(-6);
    for (const c of G.COMBOS) {
      if (c.star > G.S.stars) continue;
      const n = c.seq.length; if (P.tokens.length < n) continue;
      const last = P.tokens.slice(-n); if (last.map(x => x.k).join('') !== c.seq) continue;
      let ok = true; for (let i = 1; i < n; i++) if (last[i].t - last[i - 1].t > 0.95) ok = false;
      if (!ok || (c.form && !(P.form1 || P.form7))) continue;
      P.tokens = []; G.bigText(c.n); return c.id;
    }
    return null;
  }
  function startAttack(kind) {
    if (busy() || P.charging) return;
    if (P.act && P.act.t < P.act.cancel) { P.queued = kind; return; }
    if (kind === 'P') { if (P.st < 15) { G.toast('Stamina insufficiente'); return; } P.st -= 15; }
    const combo = pushToken(kind);
    P.act = kind === 'P' ? { kind, t: 0, dur: 0.62, hitAt: 0.32, cancel: 0.5, combo } : { kind, t: 0, dur: 0.36, hitAt: 0.12, cancel: 0.24, combo };
    if (P.lock) P.ang = angTo(P, P.lock);
    else { let best = null, bd = 4.5; for (const u of units) if (hostile(P, u)) { const d = D(P, u); if (d < bd) { bd = d; best = u; } } if (best) P.ang = angTo(P, best); }
  }
  function swing(a) {
    const heavy = a.kind === 'P', reach = (heavy ? 2.9 : 2.4) + (P.form1 ? 0.3 : 0), arc = heavy ? 1.6 : 1.25;
    let mul = (heavy ? 1.8 * (1 + G.bonus('heavy')) : 1) * (P.form7 ? 1.4 : 1);
    if (a.combo === 'caccia') mul *= 3;
    G.fxSlash(P.x, P.y, P.z, P.ang, heavy ? 0xffe9b0 : 0xffffff, heavy);
    let hits = 0;
    for (const u of [...units]) {
      if (!hostile(P, u) && !(u.yield > 0 && D(P, u) < 3)) continue;
      const d = D(P, u); if (d > reach + u.r) continue;
      if (Math.abs(angDiff(P.ang, angTo(P, u))) > arc / 2 + 0.3) continue;
      if (u.yield > 0 && a.kind !== 'P') continue; // un colpo leggero non giustizia chi si arrende
      let m = mul; if (a.combo === 'caccia' && u.size > 1.3) m *= 1.3;
      G.hurtUnit(u, G.atk() * m, P, { heavy, kb: heavy ? 6 : 2 }); hits++;
    }
    if (a.combo === 'fioritura') { burst(3.6, G.atk() * 2.2, 0xe2b54a); }
    if (hits && !P.form7) P.sp = Math.min(G.maxSP(), P.sp + 2 * hits);
    if (P.queued) { const q = P.queued; P.queued = null; setTimeout(() => startAttack(q), Math.max(0, (a.cancel - a.t) * 1000)); }
  }
  function burst(r, dmg, color, o) {
    G.fxBurst(P.x, P.z, r, color);
    for (const u of [...units]) if (hostile(P, u) && D(P, u) < r + u.r) G.hurtUnit(u, dmg * (o && u.hellistar && o.rinascita ? 1.5 : 1), P, Object.assign({ unblockable: true, kb: 8 }, o || {}));
  }
  function dodge() {
    if (!running || G.paused || !P || P.leap || P.dodgeT > 0) return;
    if (P.st < 20) { G.toast('Stamina insufficiente'); return; }
    P.st -= 20; P.act = null; P.queued = null; endBreath(true);
    const long = P.form1 ? 1.25 : 1; P.dodgeT = 0.42 * long; P.iframe = 0.34 * long; P.dodgeStart = play(); P.perfectUsed = false;
    let jx = G.joy.x, jy = G.joy.y; if (keys.a) jx = -1; if (keys.d) jx = 1; if (keys.w) jy = -1; if (keys.s) jy = 1;
    const b = camBasis(); let dx = b.fx * -jy + b.rx * jx, dz = b.fz * -jy + b.rz * jx; const l = Math.hypot(dx, dz);
    if (l < 0.1) { dx = -Math.sin(P.ang); dz = -Math.cos(P.ang); } else { dx /= l; dz /= l; P.ang = Math.atan2(dx, dz); }
    P.dvx = dx * 15; P.dvz = dz * 15; pushToken('D');
  }
  function startBreath() { if (busy() || P.act) return; P.charging = true; P.chargeT = 0; }
  function endBreath(cancel) {
    if (!P || !P.charging) return; P.charging = false;
    if (cancel) return;
    const c = P.chargeT % 2, perfect = c > 1.45 && c < 1.75;
    const gain = (8 + P.chargeT * 14) * (perfect ? 1.6 : 1) * (1 + G.bonus('breath'));
    P.sp = Math.min(G.maxSP(), P.sp + gain);
    G.float(P.x, P.y + 2.6, P.z, (perfect ? 'Respiro perfetto +' : '+') + Math.round(gain) + ' SP', perfect ? 'gold' : 'blue');
  }
  G.breathPhase = () => P && P.charging ? (P.chargeT % 2) / 2 : -1;
  function useForm(id) {
    if (busy()) return;
    const f = G.FORMS.find(x => x.id === id); if (!f) return;
    if (G.S.stars < f.star) { G.toast(f.n + ' si sblocca a Stella ' + f.star); return; }
    if (id === 1) { if (P.form1) { P.form1 = false; return; } if (P.sp < 10) return G.toast('Serve Stamina Spirituale: tieni premuto Respiro'); P.form1 = true; G.float(P.x, P.y + 2.6, P.z, f.n, 'gold'); return; }
    if (id === 7) { if (P.form7) { P.form7 = false; return; } if (P.sp < 20) return G.toast('SP insufficiente'); P.form7 = true; G.float(P.x, P.y + 2.6, P.z, f.n, 'gold'); return; }
    if (id === 3) {
      if (P.sp < 25) return G.toast('SP insufficiente: tieni premuto Respiro');
      P.sp -= 25; const combo = pushToken('W');
      if (P.lock) P.ang = angTo(P, P.lock);
      const mesh = new T.Mesh(new T.TorusGeometry(1.1, 0.12, 4, 14, Math.PI * 0.8), new T.MeshBasicMaterial({ color: combo === 'spezza' ? 0xffe08a : 0xdff4ff, transparent: true, opacity: 0.85 }));
      mesh.rotation.x = Math.PI / 2; const g = new T.Group(); g.add(mesh); g.rotation.y = P.ang - Math.PI * 0.4 + Math.PI * 0.4; g.position.set(P.x, P.y + 1.1, P.z); G.scene.add(g);
      proj.push({ g, x: P.x, z: P.z, vx: Math.sin(P.ang) * 28, vz: Math.cos(P.ang) * 28, life: 0.85, dmg: G.atk() * 1.6 * (combo === 'spezza' ? 2.5 : 1), pierce: 3, hit: new Set(), stagger: combo === 'spezza' });
      return;
    }
    if (id === 5) {
      if (P.sp < 30) return G.toast('SP insufficiente');
      let t = P.lock; if (!t) { let bd = 26; for (const u of units) if (hostile(P, u)) { const d = D(P, u); if (d < bd) { bd = d; t = u; } } }
      if (!t) return G.toast('Nessun bersaglio entro 26 m');
      P.sp -= 30; P.act = null; endBreath(true);
      const a = angTo(t, P), tx = t.x + Math.sin(a) * (t.r + 1.2), tz = t.z + Math.cos(a) * (t.r + 1.2);
      P.leap = { sx: P.x, sz: P.z, tx, tz, t: 0, dur: 0.45, rise: G.groundY(tx, tz) - G.groundY(P.x, P.z), target: t };
      P.ang = angTo(P, t); pushToken('M'); return;
    }
    if (id === 10) {
      if (P.sp < G.maxSP() * 0.98) return G.toast('La Rinascita richiede la Stamina Spirituale piena');
      P.sp = 0; G.bigText('Rinascita dei Cipriani');
      burst(10, G.atk() * 8, 0xe2b54a, { rinascita: true });
      for (const u of units) if (u.hellistar) { u.shieldBreak = play() + 10; G.float(u.x, u.y + 4, u.z, 'Scudo spezzato!', 'gold'); }
    }
  }
  function landPasso(L) {
    G.fxRing(P.x, P.z, 3, 0xe2b54a, 0.4, true);
    for (const u of [...units]) if (hostile(P, u) && D(P, u) < 2.8 + u.r) G.hurtUnit(u, G.atk() * 2, P, { heavy: true, kb: 5 });
  }
  function toggleLock() {
    if (!running || !P) return;
    if (P.lock) { P.lock = null; return; }
    const b = camBasis(); let best = null, bs = -1;
    for (const u of units) {
      if (!hostile(P, u)) continue;
      const d = D(P, u); if (d > 30) continue;
      const dot = ((u.x - P.x) * b.fx + (u.z - P.z) * b.fz) / d;
      const s = dot * 2 - d / 30; if (s > bs) { bs = s; best = u; }
    }
    P.lock = best; if (!best) G.toast('Nessun nemico da agganciare');
  }
  function eye() {
    if (!running || !P) return;
    const b = camBasis(); let best = null, bs = -9;
    for (const u of units) {
      if (u.isAlly) continue; const d = D(P, u); if (d > 30) continue;
      const dot = ((u.x - P.x) * b.fx + (u.z - P.z) * b.fz) / d; const s = dot * 2 - d / 15;
      if (s > bs) { bs = s; best = u; }
    }
    if (!best) return G.toast('L\'Occhio dell\'Anima non vede nessuno vicino');
    best.persKnown = true; G.showEye(best);
  }
  G.act = { light: () => startAttack('L'), heavy: () => startAttack('P'), dodge, breathStart: startBreath, breathEnd: () => endBreath(false), form: useForm, lock: toggleLock, eye, interact: () => G.interact() };

  /* ---------- danni ---------- */
  G.hurtPlayer = (dmg, src) => {
    if (!P || !P.alive) return;
    if (P.leap) return;
    if (P.iframe > 0) {
      if (P.dodgeT > 0 && play() - P.dodgeStart < 0.3 && !P.perfectUsed) {
        P.perfectUsed = true; G.S.perfect++; P.sp = Math.min(G.maxSP(), P.sp + 15); P.slow = 0.5;
        G.float(P.x, P.y + 2.4, P.z, 'Schivata perfetta', 'gold'); pushToken('X');
      }
      return;
    }
    dmg *= (1 - G.def()) * (P.form7 ? 0.7 : 1);
    if (P.charging) { endBreath(true); G.float(P.x, P.y + 2.6, P.z, 'Respiro interrotto', 'blue'); }
    P.hp -= dmg; P.hurtT = 0.3; P.combat = 6;
    if (!P.form7 && dmg > G.maxHP() * 0.12) { P.act = null; P.stun = 0.25; }
    G.float(P.x, P.y + 2.2, P.z, '-' + Math.round(dmg), 'red');
    if (P.hp <= 0) playerDown();
  };
  function playerDown() {
    const lost = Math.round(G.S.gold * 0.2); G.S.gold -= lost;
    G.toast('Sei caduto. Ti risvegli alla Baracca dei Cipriani (-' + lost + ' oro).', 'red');
    for (const u of [...units]) if (!u.isAlly && u.kind !== 'citizen' && u.kind !== 'talent') { u.target = null; if (D(u, G.BASE) < 120) removeUnit(u); }
    P.x = G.BASE.x + 6; P.z = G.BASE.z + 12; P.hp = G.maxHP(); P.sp = G.maxSP() * 0.4; P.form1 = P.form7 = false; P.lock = null; P.act = null;
    for (const u of units) if (u.isAlly) { u.x = P.x + G.rnd(-3, 3); u.z = P.z + G.rnd(-3, 3); }
    G.save();
  }
  G.hurtUnit = (u, dmg, src, o) => {
    o = o || {}; if (!u.alive) return 0;
    const byUs = src === P || (src && src.isAlly);
    if (u.yield > 0) { if (!byUs) return 0; u.hp = 0; }
    else {
      if (u.kind === 'human' && !o.unblockable && u.stag <= 0 && u.wind <= 0 && src && Math.abs(angDiff(u.ang, angTo(u, src))) < 1.1 && Math.random() < u.guard) {
        if (o.heavy) { u.stag = 1.2; G.float(u.x, u.y + 2.6, u.z, 'Guardia spezzata', 'gold'); dmg *= 0.8; }
        else { dmg *= 0.15; G.float(u.x, u.y + 2.6, u.z, 'Parata', 'grey'); }
      }
      if (o.stagger) u.stag = Math.max(u.stag, 1.1);
      if (u.hellistar && u.hp < u.maxhp * 0.65 && !((u.shieldBreak || 0) > play())) dmg *= 0.3;
      if (u.isAlly && u.ab && u.ab.armor) dmg *= u.ab.armor;
      u.hp -= dmg;
    }
    u.flash = 0.12;
    if (src && o.kb && !u.boss) { const a = angTo(src, u); u.vx += Math.sin(a) * o.kb; u.vz += Math.cos(a) * o.kb; }
    if (byUs && dmg > 0) G.float(u.x, u.y + 2 + (u.size || 1), u.z, Math.round(dmg), src === P ? 'white' : 'teal');
    if (byUs && !u.isAlly) {
      if (!u.engT) { u.engT = play(); u.hp0 = P.hp; u.perf0 = G.S.perfect; }
      if (src === P) u.hitByPlayer = true;
      if (u.wind <= 0) u.target = src;
      P.combat = 6;
    }
    if (u.faction === 'erranti' && u.hp <= 0 && !u.yieldTried) u.hp = 1;
    if (u.hp <= 0) { if (u.isAlly) allyDown(u); else killUnit(u, src); return dmg; }
    if (byUs && !u.boss && !u.yieldTried && u.hp < u.maxhp * 0.2 && (u.kind === 'human' || u.kind === 'beast') && !u.talentPack) {
      u.yieldTried = true;
      const ok = u.kind === 'human' ? (u.faction === 'erranti' || Math.random() < 0.65) : (u.stars <= G.S.stars && Math.random() < 0.6);
      if (ok) { u.yield = 15; u.target = null; u.wind = 0; G.float(u.x, u.y + 3, u.z, 'si arrende', 'gold'); if (P.lock === u) P.lock = null; }
    }
    return dmg;
  };
  function killUnit(u, src) {
    removeUnit(u);
    const S = G.S, byUs = u.hitByPlayer || src === P || (src && src.isAlly);
    if (!byUs) return;
    const mult = u.hellistar ? 30 : u.kind === 'dragon' ? 15 : u.patriarch ? 10 : 1;
    G.gainExp(G.soulExp(S.stars, u.stars, mult) * (u.hitByPlayer ? 1 : 0.5));
    for (const a of units) if (a.isAlly && D(a, u) < 40) { const m = a.member; G.memberExp(m, G.soulExp(m.stars, u.stars) * 0.4); m.kills = (m.kills || 0) + 1; if (m.kills >= 15 && !m.known) G.revealAbility(m); }
    const ctx = { dmgRatio: ((u.hp0 || P.hp) - P.hp) / G.maxHP(), ttk: play() - (u.engT || play()), perfect: S.perfect - (u.perf0 || S.perfect) };
    const L = G.loot(u, ctx);
    G.float(u.x, u.y + 2.5, u.z, L.text, 'gold', 2.2);
    if (u.rival) S.rep += 1;
    if (u.patriarch) {
      S.patriarchs[u.patriarch] = true; const s = G.SECTS[u.patriarch];
      G.toast(s.boss + ' è sconfitto. Avvicinati al castello e scegli Ingloba per unire la ' + s.n + ' ai Cipriani.', 'gold');
      if (Math.random() < G.clamp(L.quality * 0.45, 0.25, 0.9)) G.claimArtifact(s.art);
      else G.toast('Il Patriarca ha nascosto il suo tesoro nella cripta: dopo l\'inglobamento potrai cercarlo.');
    }
    if (u.kind === 'dragon') {
      S.dragon = true;
      if (Math.random() < G.clamp(L.quality * 0.5, 0.3, 0.9)) G.claimArtifact(G.DRAGON.art);
      else { S.dragonNext = play() + 240; G.toast('Il Corno del Drago si è spezzato nel crollo. Un altro Drago tornerà alla tana tra 4 minuti.'); }
    }
    if (u.hellistar) { S.hellistar = true; G.save(); setTimeout(() => G.victory(), 1200); }
    G.questTick(); G.save();
  }
  function allyDown(u) {
    const m = u.member; m.down = play() + 60; removeUnit(u);
    G.toast(m.name + ' è ferito e torna alla Base (60 s).', 'red');
    for (const a of units) if (a.isAlly && a.member.pers === 'Codardo') a.member.loy -= 6;
    G.syncAllies();
  }

  /* ---------- IA dei nemici e dei compagni ---------- */
  function findTarget(u) {
    const range = u.boss ? 30 : u.isAlly ? 18 : u.aggro || (12 + u.stars * 0.8);
    let best = null, bd = range;
    const cands = units.concat([P]);
    for (const o of cands) {
      if (!hostile(u, o)) continue;
      let d = D(u, o);
      if (u.isAlly && D(o, P) > 22) continue;
      if (o.isAlly && o.ab && o.ab.taunt && d < 12) d *= 0.4;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  function beginEnemyAttack(u, t) {
    u.atkTarget = t;
    let type = 'hit', wind = u.kind === 'human' ? 0.42 : 0.6;
    if (u.kind === 'beast' && u.mesh.type === 'quad' && Math.random() < 0.35) { type = 'lunge'; wind = 0.7; }
    if (u.kind === 'dragon') { type = Math.random() < 0.45 ? 'fire' : Math.random() < 0.5 ? 'stomp' : 'hit'; wind = type === 'fire' ? 1.1 : type === 'stomp' ? 1 : 0.7; }
    if (u.patriarch || u.hellistar) { const r = Math.random(); type = r < 0.35 ? 'combo' : r < 0.6 ? 'slam' : 'hit'; wind = type === 'slam' ? 0.95 : 0.4; if (u.hellistar && r > 0.85) { type = 'dash'; wind = 0.6; } }
    u.atkType = type; u.wind = wind;
    if (t === P || t.isAlly) {
      if (type === 'slam' || type === 'stomp') u.tele = G.fxRing(u.x, u.z, type === 'slam' ? (u.hellistar ? 7 : 5) : 6, 0xc8402c, wind, false);
      else if (type === 'fire') u.tele = G.fxCone(u.x, u.z, angTo(u, t), 10, 0xff5a2a, wind);
      else if (u.kind !== 'human') u.tele = G.fxRing(u.x, u.z, u.reach + 0.6, 0xc8402c, wind, false);
    }
  }
  function resolveEnemyAttack(u) {
    const t = u.atkTarget, type = u.atkType;
    const hit = (o, mul) => { if (!o || !o.alive || !hostile(u, o)) return; if (o === P) G.hurtPlayer(u.atk * mul, u); else G.hurtUnit(o, u.atk * mul, u, { kb: 2 }); };
    const targets = units.concat([P]).filter(o => hostile(u, o));
    if (type === 'slam' || type === 'stomp') {
      const R = type === 'slam' ? (u.hellistar ? 7 : 5) : 6;
      for (const o of targets) if (D(u, o) < R) hit(o, 1.5);
      if (u.hellistar) u.shieldBreak = Math.max(u.shieldBreak || 0, play() + 3);
    } else if (type === 'fire') {
      for (const o of targets) if (D(u, o) < 10 && Math.abs(angDiff(u.ang, angTo(u, o))) < 0.55) hit(o, 1.4);
    } else if (type === 'lunge' || type === 'dash') {
      u.vx += Math.sin(u.ang) * (type === 'dash' ? 26 : 14); u.vz += Math.cos(u.ang) * (type === 'dash' ? 26 : 14);
      u.lungeHit = { t: 0.3, done: false, mul: type === 'dash' ? 1.6 : 1.3 };
    } else {
      if (t && t.alive && D(u, t) < u.reach + (t.r || 0.5) + 0.9 && Math.abs(angDiff(u.ang, angTo(u, t))) < 1.3) hit(t, u.isAlly ? 1 : 1);
      if (u.kind === 'human' || u.isAlly) { u.swingT = 0.2; G.fxSlash(u.x, u.y, u.z, u.ang, u.isAlly ? 0x9fe0cf : 0xffb0a0, false); }
      if (type === 'combo') { u.comboLeft = (u.comboLeft == null ? 2 : u.comboLeft) - 1; if (u.comboLeft > 0) { u.wind = 0.28; u.atkType = 'combo'; return; } u.comboLeft = null; }
    }
    const haste = u.ab && u.ab.haste || 1;
    u.cd = (u.boss ? 0.9 : u.kind === 'human' || u.isAlly ? 1.25 : 1.5) / haste * G.rnd(0.85, 1.2);
  }
  function updateUnit(u, dt) {
    u.cd -= dt; u.stag -= dt; u.flash -= dt; u.retarget -= dt; u.swingT = (u.swingT || 0) - dt;
    let mvx = 0, mvz = 0, speed = u.spd, moving = 0;
    if (u.fleeing) {
      const a = angTo(P, u); mvx = Math.sin(a); mvz = Math.cos(a); speed = 7; u.fleeT = (u.fleeT || 0) + dt; u.ang = a;
      if (u.fleeT > 4) { removeUnit(u); return; }
    } else if (u.yield > 0) {
      u.yield -= dt; if (u.yield <= 0) { u.fleeing = true; G.float(u.x, u.y + 2.5, u.z, 'fugge', 'grey'); }
    } else if (u.stag > 0) {
    } else {
      if (u.retarget <= 0) { u.retarget = 0.35 + Math.random() * 0.25; u.target = findTarget(u); }
      const t = u.target && hostile(u, u.target) ? u.target : null; if (!t) u.target = null;
      if (u.wind > 0) {
        if (t) u.ang = lerpAng(u.ang, angTo(u, t), dt * 6);
        u.wind -= dt; if (u.wind <= 0) resolveEnemyAttack(u);
      } else if (t) {
        const d = D(u, t), reach = u.reach + (t.r || 0.5);
        u.ang = lerpAng(u.ang, angTo(u, t), dt * 8);
        if (d > reach * 0.85) { mvx = Math.sin(u.ang); mvz = Math.cos(u.ang); }
        if (d < reach + 0.4 && u.cd <= 0) beginEnemyAttack(u, t);
        if (!u.isAlly && D(u, { x: u.hx, z: u.hz }) > (u.leash || 70)) { u.target = null; u.retarget = 3; u.returning = true; }
      } else idle(u, dt, v => { mvx = v.x; mvz = v.z; speed = v.s; });
    }
    if (u.lungeHit) { u.lungeHit.t -= dt; if (!u.lungeHit.done) for (const o of units.concat([P])) if (hostile(u, o) && D(u, o) < u.r + (o.r || 0.5) + 0.6) { u.lungeHit.done = true; if (o === P) G.hurtPlayer(u.atk * u.lungeHit.mul, u); else G.hurtUnit(o, u.atk * u.lungeHit.mul, u, { kb: 4 }); break; } if (u.lungeHit.t <= 0) u.lungeHit = null; }
    if (mvx || mvz) { moveBody(u, mvx * speed * dt, mvz * speed * dt); moving = 1; }
    u.x += u.vx * dt; u.z += u.vz * dt; const damp = Math.pow(0.02, dt); u.vx *= damp; u.vz *= damp;
    if (!u.isAlly && u.kind !== 'citizen' && u.kind !== 'talent') { const d = D(u, G.BASE); if (d < G.BASE.r + 6) { const a = angTo(G.BASE, u); u.x = G.BASE.x + Math.sin(a) * (G.BASE.r + 6); u.z = G.BASE.z + Math.cos(a) * (G.BASE.r + 6); } }
    u.y = G.groundY(u.x, u.z);
    const r = u.mesh.root; r.position.set(u.x, u.y, u.z); r.rotation.y = u.ang;
    const s = u.flash > 0 ? 1.08 : 1; u.mesh.body.scale.setScalar((u.mesh.type === 'human' ? (u.scale || 1) : u.size) * s);
    if (u.mesh.type === 'human') { u.mesh.body.scale.x *= (u.wide || 1); animateHumanoid(u, moving, dt); u.mesh.body.rotation.x = u.yield > 0 ? 0.45 : u.stag > 0 ? -0.25 : 0; u.mesh.body.position.y = u.yield > 0 ? -0.35 : 0; }
    else animateBeast(u, moving, dt);
    if (u.shieldMesh) u.shieldMesh.visible = u.hp < u.maxhp * 0.65 && !((u.shieldBreak || 0) > play());
  }
  function animateBeast(u, moving, dt) {
    const m = u.mesh; u.anim += dt * (moving ? 9 : 1.5);
    if (m.type === 'worm') m.legs.forEach((s, i) => { s.position.x = Math.sin(u.anim - i * 0.8) * 0.18; s.position.y = s.scale.x + Math.max(0, Math.sin(u.anim * 0.5 - i)) * 0.1; });
    else m.legs.forEach((l, i) => l.rotation.x = moving ? Math.sin(u.anim + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI / 2 : 0)) * 0.6 : 0);
    if (m.head) m.head.rotation.x = u.wind > 0 ? -0.35 : Math.sin(u.anim * 0.5) * 0.05;
    if (m.tail) m.tail.rotation.y = Math.sin(u.anim * 0.7) * 0.4;
    if (m.wings) m.wings.forEach((w, i) => w.rotation.z = (i ? 1 : -1) * (0.2 + Math.sin(u.anim * 0.8) * 0.35));
    m.body.rotation.x = u.yield > 0 ? 0.25 : 0; m.body.position.y = u.yield > 0 ? -0.25 * u.size : 0;
  }
  function idle(u, dt, set) {
    if (u.isAlly) {
      const slot = u.slot || 0, a = P.ang + Math.PI + (slot - 1) * 0.8, gx = P.x + Math.sin(a) * 2.8, gz = P.z + Math.cos(a) * 2.8, d = Math.hypot(gx - u.x, gz - u.z);
      if (D(u, P) > 45) { u.x = gx; u.z = gz; return; }
      if (d > 1) { u.ang = Math.atan2(gx - u.x, gz - u.z); set({ x: Math.sin(u.ang), z: Math.cos(u.ang), s: d > 8 ? 11 : G.speed() * 0.95 }); }
      if (u.ab && u.ab.heal && P.combat > 0) P.hp = Math.min(G.maxHP(), P.hp + G.maxHP() * u.ab.heal * dt);
      return;
    }
    if (u.leader && u.leader.alive) {
      const L = u.leader, a = L.ang + Math.PI + (u.slot - 1.5) * 0.7, gx = L.x + Math.sin(a) * 3, gz = L.z + Math.cos(a) * 3, d = Math.hypot(gx - u.x, gz - u.z);
      if (d > 1.2) { u.ang = Math.atan2(gx - u.x, gz - u.z); set({ x: Math.sin(u.ang), z: Math.cos(u.ang), s: u.spd * (d > 6 ? 1.1 : 0.6) }); }
      return;
    }
    u.wt = (u.wt || 0) - dt;
    const R = u.patrol ? u.patrol : u.kind === 'citizen' || u.kind === 'talent' ? 10 : u.boss ? 6 : 25;
    if (u.returning || u.wt <= 0 || u.wx == null) {
      u.wt = G.rnd(3, 7) * (u.patrol ? 2 : 1); const a = G.rnd(0, 6.28), d = G.rnd(0, R);
      u.wx = u.hx + Math.sin(a) * d; u.wz = u.hz + Math.cos(a) * d; u.returning = false;
      if (u.kind === 'talent') { u.wx = u.hx; u.wz = u.hz; }
    }
    const dx = u.wx - u.x, dz = u.wz - u.z, d = Math.hypot(dx, dz);
    if (d > 1.5) { u.ang = lerpAng(u.ang, Math.atan2(dx, dz), dt * 4); set({ x: Math.sin(u.ang), z: Math.cos(u.ang), s: u.spd * (u.patrol ? 0.55 : 0.4) }); }
  }

  /* ---------- compagni di viaggio (gruppo di fuoco da 3) ---------- */
  G.syncAllies = () => {
    if (!P) return;
    const S = G.S, want = S.party.filter(id => { const m = G.memberById(id); return m && !(m.down > S.play) && !S.training.some(t => t.mid === id); });
    for (const u of [...units]) if (u.isAlly && !want.includes(u.member.id)) removeUnit(u);
    want.forEach((id, slot) => {
      let u = units.find(x => x.isAlly && x.member.id === id); const m = G.memberById(id);
      if (u) { u.slot = slot; return; }
      const ab = m.known ? G.ABILITIES.find(a => a.n === m.abil) : null, mul = M[m.stars - 1], loyK = 0.8 + m.loy / 250;
      const x = P.x + G.rnd(-3, 3), z = P.z + G.rnd(-3, 3);
      if (m.beast) {
        const def = Object.values(G.MONSTERS).flat().find(d => d.id === m.species) || G.MONSTERS.pianura[0];
        u = G.spawnMonster(def, m.stars, x, z, { isAlly: true, faction: 'cipriani', member: m, name: m.name, slot, ab, maxhp: Math.round(70 * mul * def.hp), atk: 6.5 * mul * def.atk * (ab && ab.atk || 1) * loyK, spd: 7 });
      } else {
        u = G.spawnHuman('cipriani', m.stars, x, z, { isAlly: true, member: m, name: m.name, slot, ab, col: G.CIPRIANI_COL, trim: 0xc9a03a, hair: m.look || 0x1a1410, maxhp: Math.round(70 * mul * (m.talent ? 1.1 : 1)), atk: 7 * mul * (ab && ab.atk || 1) * loyK, spd: 7, guard: 0 });
      }
    });
  };

  /* ---------- EnemyScalingSystem: popolazione del mondo ---------- */
  let spawnT = 0;
  const nearSite = (x, z, pad) => [G.BASE, ...G.VILLAGES].some(s => Math.hypot(x - s.x, z - s.z) < s.r + pad) || Object.values(G.SECTS).some(s => Math.hypot(x - s.x, z - s.z) < 55 + pad) || Math.hypot(x - G.DRAGON.x, z - G.DRAGON.z) < 60;
  function rollStars(x, z) { let s = G.zoneStar(x, z) + G.pick([-1, 0, 0, 0, 1]); if (Math.random() < 0.05) s += 2; return G.clamp(s, 1, 10); }
  function populate(dt) {
    const S = G.S; spawnT -= dt; if (spawnT > 0) return; spawnT = 0.8;
    // mostri selvaggi
    const wild = units.filter(u => u.faction === 'mostri' && !u.boss && !u.talentPack);
    for (const u of wild) if (D(u, P) > 150 && u.target !== P) removeUnit(u);
    if (wild.length < 14) {
      const a = G.rnd(0, 6.28), d = G.rnd(55, 110), x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d;
      if (Math.abs(x) < G.WORLD - 25 && Math.abs(z) < G.WORLD - 25 && !nearSite(x, z, 25)) {
        const b = G.biomeAt(x, z), def = G.pick(G.MONSTERS[b]), st = rollStars(x, z), n = Math.round(G.rnd(def.pack[0], def.pack[1]));
        for (let i = 0; i < n; i++) G.spawnMonster(def, st, x + G.rnd(-4, 4), z + G.rnd(-4, 4));
      }
    }
    // sette rivali: pattuglie autonome, guarnigione e patriarca
    for (const k in G.SECTS) {
      const s = G.SECTS[k], st = sectState[k] || (sectState[k] = { next: 0, garrison: false }), d = Math.hypot(P.x - s.x, P.z - s.z);
      const mine = units.filter(u => u.faction === k && !u.isAlly);
      if (S.absorbed[k] || d > 330) { mine.forEach(removeUnit); st.garrison = false; continue; }
      const leaders = mine.filter(u => u.isLeader);
      if (leaders.length < 2 && play() > st.next && k !== 'abisso') {
        st.next = play() + 60;
        const gate = { x: s.x + G.rnd(-8, 8), z: s.z + 30 };
        const L = G.spawnHuman(k, G.clamp(s.star - 1 + G.pick([0, 0, 1]), 1, 10), gate.x, gate.z, { isLeader: true, patrol: 190, hx: s.x, hz: s.z, leash: 260 });
        L.name = 'Capo pattuglia ' + L.name.split(' ')[0];
        for (let i = 0; i < 2 + (s.star > 6 ? 1 : 0); i++) G.spawnHuman(k, G.clamp(s.star - 1 + G.pick([-1, 0, 0]), 1, 10), gate.x + G.rnd(-3, 3), gate.z + G.rnd(-3, 3), { leader: L, slot: i, hx: s.x, hz: s.z, leash: 260 });
      }
      if (d < 150 && !st.garrison) {
        st.garrison = true;
        const big = k === 'abisso';
        for (let i = 0; i < (big ? 5 : 3); i++) { const a = i / (big ? 5 : 3) * 6.28; G.spawnHuman(k, G.clamp(s.star + G.pick([0, 0, 1]), 1, 10), s.x + Math.sin(a) * 9, s.z + Math.cos(a) * 9, { leash: 45, aggro: 18 }); }
        if (!big && !S.patriarchs[k]) {
          const b = G.spawnHuman(k, G.clamp(s.star + 1, 1, 10), s.x, s.z - 5, { boss: true, patriarch: k, name: s.boss, hpMul: 6, atkMul: 1.4, scale: 1.15, leash: 40, guard: 0.45, blade: 0xe2b54a });
          b.ang = 0;
        }
        if (big && !S.hellistar) {
          const h = G.spawnHuman('abisso', 10, s.x, s.z - 8, { boss: true, hellistar: true, name: 'Hellistar', hpMul: 16, atkMul: 2, scale: 1.4, wide: 1.1, col: 0x1a0a10, trim: 0x8f1d2c, hair: 0xd8d8d8, blade: 0xc8402c, leash: 50, guard: 0.5 });
          h.shieldMesh = new T.Mesh(new T.SphereGeometry(1.6, 14, 10), new T.MeshBasicMaterial({ color: 0xc8402c, transparent: true, opacity: 0.22, depthWrite: false }));
          h.shieldMesh.position.y = 1.3; h.mesh.body.add(h.shieldMesh); h.shieldMesh.visible = false;
        }
      }
    }
    // drago cinereo
    const dl = Math.hypot(P.x - G.DRAGON.x, P.z - G.DRAGON.z);
    const dragonAlive = units.some(u => u.kind === 'dragon');
    if (dl < 140 && !dragonAlive && (!S.dragon || (!S.arts.includes(G.DRAGON.art) && play() > (S.dragonNext || 0)))) G.spawnMonster(G.DRAGON, 10, G.DRAGON.x, G.DRAGON.z, { boss: true, leash: 45, aggro: 26 });
    if (dl > 220) units.filter(u => u.kind === 'dragon').forEach(removeUnit);
    // villaggi: cittadini e guerrieri erranti
    G.VILLAGES.forEach((v, i) => {
      const d = Math.hypot(P.x - v.x, P.z - v.z), here = units.filter(u => u.village === i);
      if (d > 230) { here.forEach(removeUnit); return; }
      if (d < 160) {
        const st = G.clamp(G.zoneStar(v.x, v.z) - 2, 1, 8);
        if (here.filter(u => u.kind === 'citizen').length < 4 && Math.random() < 0.3) {
          const c = G.spawnHuman('civili', G.clamp(st + G.pick([-1, 0]), 1, 8), v.x + G.rnd(-14, 14), v.z + G.rnd(-14, 14), { kind: 'citizen', village: i, weapon: false, col: G.pick([0x8a6a4a, 0x6a7a5a, 0x9a6a6a, 0x5a6a8a]), trim: 0x3a2a1a, hpMul: 0.6 });
          c.name = G.pick(G.NAMES) + ' ' + G.pick(['il Contadino', 'la Tessitrice', 'il Vagabondo', 'il Pescatore', 'la Mercante', 'il Taglialegna']);
        }
        if (!here.some(u => u.faction === 'erranti') && Math.random() < 0.2) {
          const a = G.rnd(0, 6.28);
          const e = G.spawnHuman('erranti', G.clamp(G.zoneStar(v.x, v.z) + G.pick([-1, 0, 1]), 1, 10), v.x + Math.sin(a) * 38, v.z + Math.cos(a) * 38, { village: i, col: 0x4a4a52, trim: 0x8a1a1a, leash: 60 });
          e.name = G.pick(G.NAMES) + ' ' + G.pick(['Spada Solitaria', 'il Ronin', 'Lama Errante', 'Senza Setta']);
        }
      }
    });
    // giovani talenti
    G.TALENTS.forEach((t, i) => {
      if (S.talents[i]) return;
      const d = Math.hypot(P.x - t.x, P.z - t.z), here = units.filter(u => u.talentIdx === i || u.talentPack === i + 1);
      if (d > 200) { here.forEach(removeUnit); return; }
      if (d < 130 && !here.length) {
        G.spawnHuman('talento', t.star, t.x, t.z, { kind: 'talent', talentIdx: i, name: t.n, weapon: false, col: 0xd8d0c0, trim: 0x2f7d6d, hpMul: 1 });
        const def = Object.values(G.MONSTERS).flat().find(x => x.id === t.pack);
        for (let k = 0; k < 3; k++) { const a = k / 3 * 6.28; G.spawnMonster(def, t.star, t.x + Math.sin(a) * 7, t.z + Math.cos(a) * 7, { talentPack: i + 1, aggro: 16, leash: 40 }); }
      }
    });
    // cittadini e talenti non possono essere colpiti: restano neutrali
  }
  G.talentPackAlive = i => units.some(u => u.talentPack === i + 1);
  G.absorb = k => {
    const S = G.S, s = G.SECTS[k];
    S.absorbed[k] = true; S.rep += 30; G.recolorCastle(k);
    units.filter(u => u.faction === k).forEach(removeUnit);
    let n = 0;
    for (let i = 0; i < 3; i++) {
      if (G.capacityCheck(false)) break;
      const m = G.makeMember({ name: G.pick(G.NAMES) + ' ' + G.pick(G.EPITHETS), stars: s.star - 1 - (i ? 1 : 0), pers: G.pick(G.PERSONALITIES).n, kind: 'human', score: 55, origin: s.short, warrior: true });
      m.prova = true; n++;
    }
    G.toast('La ' + s.n + ' è ora parte dei Cipriani. ' + (n ? n + ' suoi guerrieri si uniscono alla setta. ' : '') + 'La sua cripta è aperta.', 'gold');
    G.questTick(); G.save();
  };

  /* ---------- contesto e interazioni ---------- */
  let ctxT = 0;
  function updateContext(dt) {
    ctxT -= dt; if (ctxT > 0) return; ctxT = 0.2;
    let c = null; const S = G.S;
    for (const u of units) {
      const d = D(u, P);
      if (u.yield > 0 && d < 5) { c = { type: 'recruit', label: 'Recluta', u }; break; }
      if (u.kind === 'talent' && d < 5) { c = { type: 'talent', label: 'Parla', u }; break; }
      if (u.kind === 'citizen' && d < 4) { c = { type: 'citizen', label: 'Parla', u }; break; }
      if (u.faction === 'erranti' && !u.challenged && d < 5) { c = { type: 'duel', label: 'Sfida a duello', u }; break; }
    }
    for (const s of G.shrineMeshes) {
      const sh = s.sh, d = Math.hypot(P.x - sh.x, P.z - sh.z), avail = !sh.sect || S.absorbed[sh.sect];
      s.g.visible = avail && d < 55 && !S.arts.includes(sh.art);
      if (s.g.visible && !S.shrines[sh.art]) { S.shrines[sh.art] = 'visto'; G.toast('Hai scoperto: ' + sh.n + '. Un sigillo antico custodisce un artefatto.', 'gold'); }
      if (!c && s.g.visible && d < 6) c = { type: 'shrine', label: 'Spezza il sigillo', sh };
    }
    if (!c && D(P, G.BASE) < G.BASE.r + 6) c = { type: 'base', label: 'Base' };
    if (!c) for (const k in G.SECTS) { const s = G.SECTS[k]; if (k !== 'abisso' && S.patriarchs[k] && !S.absorbed[k] && Math.hypot(P.x - s.x, P.z - s.z) < 75) c = { type: 'absorb', label: 'Ingloba la setta', k }; }
    G.context = c; G.setActionButton(c);
  }
  G.interact = () => {
    const c = G.context; if (!c || !running || G.paused) return;
    if (c.type === 'recruit') G.openRecruit(c.u, 'yield');
    if (c.type === 'citizen') G.openRecruit(c.u, 'citizen');
    if (c.type === 'talent') {
      if (G.talentPackAlive(c.u.talentIdx)) { G.toast(c.u.name + ': «Aiutami a scacciare queste bestie!»'); return; }
      G.openRecruit(c.u, 'talent');
    }
    if (c.type === 'duel') { c.u.challenged = true; c.u.target = P; c.u.leash = 80; G.toast('Duello con ' + c.u.name + ': battilo senza ucciderlo, poi reclutalo.', 'gold'); }
    if (c.type === 'shrine') { const r = G.openShrine(c.sh); if (r) G.toast(r); }
    if (c.type === 'base') { P.hp = G.maxHP(); P.sp = Math.max(P.sp, G.maxSP() * 0.5); G.S.members.forEach(m => m.down = 0); G.syncAllies(); G.openPanel('organigramma'); }
    if (c.type === 'absorb') G.absorb(c.k);
  };
  G.finishRecruit = (u, type, score) => {
    const S = G.S, beast = u.kind === 'beast';
    const cap = G.capacityCheck(beast); if (cap) { G.toast(cap, 'red'); return false; }
    const m = G.makeMember({ name: beast ? u.name + ' ' + G.pick(['Zanna', 'Ombra', 'Tuono', 'Cenere', 'Brina']) : u.name, stars: type === 'citizen' ? 1 : u.stars, pers: u.pers, kind: beast ? 'beast' : 'human', species: u.species, talent: type === 'talent', score, origin: u.rival ? G.SECTS[u.faction].short : type === 'citizen' ? 'Cittadino' : u.faction === 'erranti' ? 'Errante' : type === 'talent' ? 'Giovane Talento' : '', warrior: u.faction === 'erranti' && u.stars >= 3 });
    if (type === 'talent') S.talents[u.talentIdx] = true;
    removeUnit(u);
    G.toast((beast ? 'Bestia addomesticata: ' : type === 'talent' ? 'Giovane Talento: ' : 'Nuovo membro: ') + m.name + ' (' + m.rank + ', Stella ' + m.stars + ')', 'gold');
    G.questTick(); return true;
  };
  G.rejectRecruit = u => { if (u.yield > 0) { u.yield = 0; u.fleeing = true; } };

  /* ---------- camera ---------- */
  function updateCamera(dt) {
    const tgt = new T.Vector3(P.x, P.y + 1.7, P.z);
    if (P.lock) cam.yaw = lerpAng(cam.yaw, Math.atan2(P.x - P.lock.x, P.z - P.lock.z), dt * 3);
    const cp = Math.cos(cam.pitch);
    const want = new T.Vector3(P.x + Math.sin(cam.yaw) * cp * cam.dist, P.y + 1.7 + Math.sin(cam.pitch) * cam.dist, P.z + Math.cos(cam.yaw) * cp * cam.dist);
    const gy = G.groundY(want.x, want.z) + 1; if (want.y < gy) want.y = gy;
    cam.pos.lerp(want, Math.min(1, dt * 10)); cam.look.lerp(tgt, Math.min(1, dt * 14));
    G.camera.position.copy(cam.pos); G.camera.lookAt(cam.look);
    const fogC = new T.Color(G.FOG[G.biomeAt(P.x, P.z)]);
    G.scene.fog.color.lerp(fogC, dt); G.scene.background.lerp(fogC, dt);
  }

  /* ---------- proiettili ---------- */
  function updateProj(dt) {
    for (const p of [...proj]) {
      p.x += p.vx * dt; p.z += p.vz * dt; p.life -= dt;
      p.g.position.set(p.x, G.groundY(p.x, p.z) + 1.1, p.z);
      for (const u of [...units]) {
        if (p.hit.has(u) || !hostile(P, u) || Math.hypot(u.x - p.x, u.z - p.z) > u.r + 1.3) continue;
        p.hit.add(u); p.pierce--; G.hurtUnit(u, p.dmg, P, { unblockable: true, stagger: p.stagger, kb: 3 }); if (p.pierce <= 0) break;
      }
      if (p.life <= 0 || p.pierce <= 0) { G.scene.remove(p.g); proj.splice(proj.indexOf(p), 1); }
    }
  }

  /* ---------- ciclo ---------- */
  let last = 0, tickT = 0, loyT = 0, saveT = 0;
  function step(dtReal) {
    let dt = dtReal; if (P.slow > 0) { P.slow -= dtReal; dt *= 0.35; }
    G.S.play += dt;
    updatePlayer(dt);
    for (const u of [...units]) if (u.alive) updateUnit(u, dt);
    updateProj(dt); G.updateEffects(dt); populate(dt); updateContext(dt);
    G.trainingTick(dt);
    tickT -= dt; if (tickT <= 0) { tickT = 1; G.questTick(); if (G.S.members.some(m => m.down && m.down < play() && G.S.party.includes(m.id))) { G.S.members.forEach(m => { if (m.down && m.down < play()) m.down = 0; }); G.syncAllies(); } }
    loyT -= dt; if (loyT <= 0) { loyT = 10; G.loyaltyTick(); }
    saveT -= dt; if (saveT <= 0) { saveT = 20; G.save(); }
  }
  function frame(t) {
    const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
    if (running) {
      if (!G.paused) step(dt);
      updateCamera(dt);
      G.renderer.render(G.scene, G.camera);
      G.uiFrame(P, units);
    }
    requestAnimationFrame(frame);
  }
  G.onStarUp = () => { if (P) { P.hp = G.maxHP(); P.sp = G.maxSP(); } G.fxRing(P.x, P.z, 4, 0xe2b54a, 0.8, true); G.save(); };

  G.startGame = (isNew) => {
    const S = G.S;
    const start = isNew ? G.START : { x: G.BASE.x + 6, z: G.BASE.z + 12 };
    makePlayer(start.x, start.z);
    cam.yaw = isNew ? 0.6 : 0; cam.pos.set(P.x, P.y + 6, P.z + 9); cam.look.set(P.x, P.y + 1.7, P.z);
    G.rebuildBase(); for (const k in S.absorbed) G.recolorCastle(k);
    G.syncAllies(); running = true;
  };
  requestAnimationFrame(frame);

  /* ---------- input da tastiera e trascinamento della camera ---------- */
  addEventListener('keydown', e => {
    const k = e.key.toLowerCase(); if (e.repeat && k !== 'w' && k !== 'a' && k !== 's' && k !== 'd') return; keys[k] = 1;
    if (!running) return;
    if (k === 'escape' || k === 'm') { G.paused ? G.closePanel() : G.openPanel(); return; }
    if (G.paused) return;
    if (k === 'j') G.act.light(); if (k === 'k') G.act.heavy(); if (k === ' ') { e.preventDefault(); G.act.dodge(); }
    if (k === 'l') G.act.breathStart(); if (k === 'tab') { e.preventDefault(); G.act.lock(); } if (k === 'e') G.act.interact(); if (k === 'q') G.act.eye();
    const f = { '1': 1, '2': 3, '3': 5, '4': 7, '5': 10 }[k]; if (f) G.act.form(f);
  });
  addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys[k] = 0; if (k === 'l') G.act.breathEnd(); });
  G.bindCameraDrag = el => {
    const ptrs = new Map(); let pinch = 0;
    el.addEventListener('pointerdown', e => { ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', e => {
      const p = ptrs.get(e.pointerId); if (!p) return;
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d0 = Math.hypot(a.x - b.x, a.y - b.y); p.x = e.clientX; p.y = e.clientY; const [c, f] = [...ptrs.values()]; const d1 = Math.hypot(c.x - f.x, c.y - f.y); if (pinch) cam.dist = G.clamp(cam.dist - (d1 - d0) * 0.03, 5, 18); pinch = 1; return; }
      cam.yaw -= (e.clientX - p.x) * 0.007; cam.pitch = G.clamp(cam.pitch + (e.clientY - p.y) * 0.005, 0.05, 1.15);
      p.x = e.clientX; p.y = e.clientY;
    });
    const up = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = 0; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => { cam.dist = G.clamp(cam.dist + e.deltaY * 0.01, 5, 18); }, { passive: true });
  };
})(window.G);
