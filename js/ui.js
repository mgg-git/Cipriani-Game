/* ui.js — HUD, controlli touch, Schermata di Gestione della Setta (organigramma), addestramento, reclutamento, menu */
(function (G) {
  const $ = id => document.getElementById(id);
  const esc = G.esc;
  const show = (id, on) => $(id).classList.toggle('hidden', !on);

  /* ---------- messaggi ---------- */
  G.toast = (t, kind) => { const d = document.createElement('div'); d.textContent = t; if (kind) d.className = 't-' + (kind === 'gold' || /^g\d/.test(kind) ? 'gold' : kind); $('toasts').appendChild(d); setTimeout(() => d.remove(), 5000); while ($('toasts').children.length > 4) $('toasts').firstChild.remove(); };
  let bigT = 0; G.bigText = t => { $('big').textContent = t; $('big').style.opacity = 1; clearTimeout(bigT); bigT = setTimeout(() => $('big').style.opacity = 0, 1100); };
  const floats = [];
  G.float = (x, y, z, t, cls, life) => { const d = document.createElement('div'); d.className = 'f-' + (cls || 'white'); d.textContent = t; $('floats').appendChild(d); floats.push({ d, x, y, z, life: life || 1.1, max: life || 1.1 }); if (floats.length > 24) { const f = floats.shift(); f.d.remove(); } };

  /* ---------- controlli touch ---------- */
  const joy = $('joy'), knob = $('knob'); let jid = null;
  function joyMove(e) { const r = joy.getBoundingClientRect(); let dx = e.clientX - (r.left + 70), dy = e.clientY - (r.top + 70); const d = Math.hypot(dx, dy), m = 52; if (d > m) { dx *= m / d; dy *= m / d; } knob.style.transform = `translate(${dx}px,${dy}px)`; G.joy.x = dx / m; G.joy.y = dy / m; }
  joy.addEventListener('pointerdown', e => { jid = e.pointerId; joy.setPointerCapture(jid); joyMove(e); });
  joy.addEventListener('pointermove', e => { if (e.pointerId === jid) joyMove(e); });
  const joyEnd = e => { if (e.pointerId !== jid) return; jid = null; G.joy.x = G.joy.y = 0; knob.style.transform = ''; };
  joy.addEventListener('pointerup', joyEnd); joy.addEventListener('pointercancel', joyEnd);
  function hold(id, down, up) {
    const el = $(id);
    el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); el.classList.add('on'); down(); });
    const end = () => { if (!el.classList.contains('on')) return; el.classList.remove('on'); up && up(); };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('pointerleave', end);
  }
  hold('bL', () => G.act.light()); hold('bP', () => G.act.heavy()); hold('bD', () => G.act.dodge());
  hold('bB', () => G.act.breathStart(), () => G.act.breathEnd());
  hold('bLock', () => G.act.lock()); hold('bEye', () => G.act.eye());
  $('act').addEventListener('click', () => G.act.interact());
  $('menuBtn').addEventListener('click', () => G.openPanel());
  $('closeP').addEventListener('click', () => G.closePanel());
  G.setActionButton = c => { show('act', !!c && !G.paused); if (c) $('act').textContent = c.label; };
  let formsKey = '';
  function renderForms(P) {
    const S = G.S, k = S.stars + '|' + P.form1 + '|' + P.form7;
    if (k === formsKey) return; formsKey = k;
    $('forms').innerHTML = G.FORMS.filter(f => f.star <= S.stars).map(f => `<button data-f="${f.id}" class="${(f.id === 1 && P.form1) || (f.id === 7 && P.form7) ? 'on' : ''}">${f.short} <small>${f.id === 10 ? 'SP piena' : f.cost + (f.toggle ? '/s' : '')}</small></button>`).join('');
  }
  $('forms').addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (b) { e.preventDefault(); G.act.form(+b.dataset.f); formsKey = ''; } });

  /* ---------- frame dell'interfaccia ---------- */
  const v = new THREE.Vector3();
  const proj = (x, y, z) => { v.set(x, y, z).project(G.camera); return v.z < 1 ? { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight } : null; };
  const labelPool = [];
  let hudT = 0, miniT = 0;
  G.uiFrame = (P, units) => {
    const S = G.S, dt = 1 / 60;
    // numeri fluttuanti
    for (const f of [...floats]) { f.life -= dt; f.y += dt * 1.2; const p = proj(f.x, f.y, f.z); if (!p || f.life <= 0) { if (f.life <= 0) { f.d.remove(); floats.splice(floats.indexOf(f), 1); } else f.d.style.display = 'none'; continue; } f.d.style.display = ''; f.d.style.left = p.x + 'px'; f.d.style.top = p.y + 'px'; f.d.style.opacity = Math.min(1, f.life / f.max * 2); }
    // etichette sopra le teste
    const near = units.filter(u => u.alive && Math.hypot(u.x - P.x, u.z - P.z) < 34).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z)).slice(0, 12);
    while (labelPool.length < near.length) { const d = document.createElement('div'); $('labels').appendChild(d); labelPool.push(d); }
    labelPool.forEach((d, i) => {
      const u = near[i]; if (!u) { d.style.display = 'none'; return; }
      const p = proj(u.x, u.y + (u.mesh.type === 'human' ? 2.4 * (u.scale || 1) : 1.7 * u.size + 0.4), u.z); if (!p) { d.style.display = 'none'; return; }
      const hostile = G.hostile(P, u), col = u.isAlly ? '#8fe3cc' : hostile ? (u.stars > S.stars + 1 ? '#ff7a66' : '#ffcf9a') : '#f1e6cf';
      const tag = u.yield > 0 ? ' · si arrende' : u.kind === 'talent' ? ' · Giovane Talento' : u.kind === 'citizen' ? '' : u.faction === 'erranti' && !u.challenged ? ' · errante' : '';
      const key = u.name + u.stars + tag + col + Math.round(u.hp / u.maxhp * 40);
      if (d._k !== key) { d._k = key; d.innerHTML = `<span style="color:${col}">${esc(u.name)}${tag}</span> <span style="color:var(--gold)">★${u.stars}</span>${u.hp < u.maxhp || hostile ? `<div class="hb"><i style="width:${Math.max(0, u.hp / u.maxhp * 100)}%;background:${u.isAlly ? 'var(--jade2)' : u.yield > 0 ? 'var(--gold)' : 'var(--red)'}"></i></div>` : ''}`; }
      d.style.display = ''; d.style.left = p.x + 'px'; d.style.top = p.y + 'px';
    });
    // aggancio
    if (P.lock) { const p = proj(P.lock.x, P.lock.y + 1, P.lock.z); show('lockMk', !!p); if (p) { $('lockMk').style.left = p.x + 'px'; $('lockMk').style.top = p.y + 'px'; } } else show('lockMk', false);
    $('bLock').classList.toggle('on', !!P.lock);
    // respiro
    const ph = G.breathPhase(); show('breath', ph >= 0);
    if (ph >= 0) { const C = 2 * Math.PI * 34; $('brArc').setAttribute('stroke-dasharray', `${C * ph} ${C}`); const perfect = ph > 0.725 && ph < 0.875; $('brArc').setAttribute('stroke', perfect ? '#e2b54a' : '#9cc2ff'); }
    $('hurt').style.opacity = P.hurtT > 0 ? P.hurtT * 2 : (P.hp < G.maxHP() * 0.25 ? 0.35 : 0);
    // boss
    const boss = units.find(u => u.boss && u.alive && Math.hypot(u.x - P.x, u.z - P.z) < 40);
    show('boss', !!boss); if (boss) { $('bossN').textContent = boss.name + ' ★' + boss.stars + (boss.hellistar && boss.shieldMesh && boss.shieldMesh.visible ? ' · scudo attivo' : ''); $('boss').querySelector('i').style.width = Math.max(0, boss.hp / boss.maxhp * 100) + '%'; }
    renderForms(P);
    hudT -= dt; if (hudT <= 0) { hudT = 0.1; hud(P); }
    miniT -= dt; if (miniT <= 0) { miniT = 0.2; minimap(P, units); }
  };
  function hud(P) {
    const S = G.S, xn = G.xpToNext(S.stars);
    $('starT').textContent = 'Stella ' + S.stars;
    $('starIcons').innerHTML = '★'.repeat(S.stars) + '<span style="opacity:.25">' + '★'.repeat(10 - S.stars) + '</span>';
    const set = (id, a, b, txt) => { $(id).querySelector('i').style.width = G.clamp(a / b * 100, 0, 100) + '%'; const s = $(id).querySelector('span'); if (s) s.textContent = txt; };
    set('xp', S.stars >= 10 ? 1 : S.exp, S.stars >= 10 ? 1 : xn, S.stars >= 10 ? 'MAX' : 'EXP ' + Math.floor(S.exp / xn * 100) + '%');
    set('hp', P.hp, G.maxHP(), Math.ceil(P.hp) + '/' + G.maxHP());
    set('sp', P.sp, G.maxSP(), 'SP ' + Math.floor(P.sp));
    set('stm', P.st, G.maxST());
    $('res').textContent = S.gold + ' oro · ' + G.partsTotal() + ' parti · Fama ' + S.rep + ' · Artefatti ' + S.arts.length + '/10' + (S.points ? ' · ' + S.points + ' punti!' : '');
    $('quest').innerHTML = S.quest < G.QUESTS.length ? '<b>Obiettivo</b> ' + esc(G.QUESTS[S.quest].d) : '<b>I Cipriani regnano.</b> Esplora, trova gli artefatti mancanti.';
    $('partyHud').innerHTML = G.units.filter(u => u.isAlly).map(u => `<div>${esc(u.name.split(' ')[0])} ★${u.stars}<i style="width:${Math.max(0, u.hp / u.maxhp * 100)}%"></i></div>`).join('');
  }
  const mini = $('mini'), mctx = mini.getContext('2d');
  function drawMap(c, cx, W, H, P, units, full) {
    const k = W / (G.WORLD * 2), X = x => (x + G.WORLD) * k, Z = z => (z + G.WORLD) * k * H / W;
    c.drawImage(G.mapImage, 0, 0, W, H);
    const S = G.S, dot = (x, z, col, r, txt) => { c.fillStyle = col; c.beginPath(); c.arc(X(x), Z(z), r, 0, 7); c.fill(); if (txt && full) { c.fillStyle = '#f1e6cf'; c.font = '700 ' + Math.round(W / 40) + 'px Manrope'; c.textAlign = 'center'; c.fillText(txt, X(x), Z(z) - r - 3); } };
    for (const k2 in G.SECTS) { const s = G.SECTS[k2]; dot(s.x, s.z, S.absorbed[k2] ? '#4fb39a' : s.css, W / 40, s.short + (S.absorbed[k2] ? ' (Cipriani)' : '')); }
    G.VILLAGES.forEach(v => dot(v.x, v.z, '#c9a46a', W / 70, v.n));
    dot(G.BASE.x, G.BASE.z, '#e2b54a', W / 32, 'Base dei Cipriani');
    dot(G.DRAGON.x, G.DRAGON.z, '#7a3a5a', W / 50, full ? 'Tana del Drago' : '');
    for (const sh of G.SHRINES) if (S.shrines[sh.art] && !S.arts.includes(sh.art)) dot(sh.x, sh.z, '#ffe08a', W / 60, sh.n);
    G.TALENTS.forEach((t, i) => { if (!S.talents[i]) dot(t.x, t.z, '#9fe0cf', W / 70, full ? 'Talento?' : ''); });
    if (!full) for (const u of units) if (u.alive && G.hostile(P, u) && Math.hypot(u.x - P.x, u.z - P.z) < 90) { c.fillStyle = '#ff6b5a'; c.fillRect(X(u.x) - 1.5, Z(u.z) - 1.5, 3, 3); }
    c.save(); c.translate(X(P.x), Z(P.z)); c.rotate(-P.ang + Math.PI); c.fillStyle = '#fff'; c.beginPath(); const s = W / 45; c.moveTo(0, -s * 1.4); c.lineTo(s, s); c.lineTo(-s, s); c.fill(); c.restore();
  }
  function minimap(P, units) { mctx.clearRect(0, 0, 224, 224); drawMap(mctx, 0, 224, 224, P, units, false); }

  /* ---------- Occhio dell'Anima ---------- */
  let eyeT = 0;
  G.showEye = u => {
    const S = G.S, diff = u.stars - S.stars;
    const danger = diff >= 3 ? 'Mortale' : diff >= 1 ? 'Pericoloso' : diff <= -2 ? 'Facile' : 'Alla pari';
    const sect = G.SECTS[u.faction];
    const who = u.kind === 'citizen' ? 'Cittadino' : u.kind === 'talent' ? 'Giovane Talento' : u.faction === 'erranti' ? 'Guerriero errante' : sect ? sect.n : u.kind === 'dragon' ? 'Bestia leggendaria' : 'Mostro selvaggio';
    let rec = '';
    if (!u.boss && (u.kind === 'human' || u.kind === 'beast' || u.kind === 'citizen')) {
      const c = { stars: u.kind === 'citizen' ? 1 : u.stars, pers: u.pers, rival: u.rival, defeated: u.yield > 0, kind: u.kind };
      const sc = G.recruitScore(c);
      rec = `<div class="muted" style="margin-top:6px">Reclutabilità ${sc}/100 · ${sc >= 70 ? 'accetterebbe subito' : sc >= 40 ? 'chiederebbe una prova' : 'rifiuterebbe'}${u.kind === 'beast' ? (u.stars > S.stars ? ' · troppo forte per essere sottomessa' : ' · sottomettibile sotto il 20% di vita') : u.kind === 'human' && u.faction !== 'erranti' ? ' · battilo sotto il 20%' : ''}</div><div class="meter"><i style="width:${sc}%"></i></div>`;
    }
    $('eye').innerHTML = `<h3 style="font:800 16px Cinzel,serif;color:var(--gold);margin:0">${esc(u.name)} ★${u.stars}</h3>
      <div class="kv"><b>Chi è</b><span>${esc(who)}</span><b>Pericolo</b><span>${danger}</span><b>Vita</b><span>${Math.ceil(u.hp)} / ${u.maxhp}</span>${u.kind !== 'beast' && u.kind !== 'dragon' ? `<b>Indole</b><span>${esc(u.pers)}</span>` : ''}${u.part ? `<b>Bottino</b><span>${esc(u.part)}</span>` : ''}${u.kind === 'human' && !u.boss ? `<b>Parata</b><span>${Math.round(u.guard * 100)}%: usa il Pesante</span>` : ''}${u.hellistar ? '<b>Segreto</b><span>Sotto il 65% si protegge con uno scudo: la Rinascita o i suoi schianti lo aprono</span>' : ''}</div>${rec}`;
    show('eye', true); clearTimeout(eyeT); eyeT = setTimeout(() => show('eye', false), 5500);
  };

  /* ---------- flusso del reclutamento ---------- */
  G.openRecruit = (u, type) => {
    const S = G.S, beast = u.kind === 'beast';
    const c = { stars: type === 'citizen' ? 1 : u.stars, pers: u.pers, rival: u.rival, defeated: type === 'yield', kind: u.kind };
    let score = type === 'talent' ? 95 : G.recruitScore(c);
    const sect = G.SECTS[u.faction];
    const origin = type === 'citizen' ? 'Cittadino di villaggio' : type === 'talent' ? 'Giovane Talento' : u.faction === 'erranti' ? 'Guerriero errante (duello vinto)' : beast ? 'Bestia selvaggia' : sect ? 'Membro della ' + sect.n : '';
    let body = '', btns = [];
    const join = () => { if (G.finishRecruit(u, type, score)) closeModal(); };
    const refuse = msg => { G.toast(msg); G.rejectRecruit(u); closeModal(); };
    const cap = G.capacityCheck(beast);
    if (beast && u.stars > S.stars) { score = 0; body = 'Questa bestia è più forte di te: non si piegherà finché non salirai di stella.'; btns.push(['Lasciala andare', () => refuse('La bestia fugge.')]); }
    else if (score >= 70) { body = 'Accetta subito di unirsi ai Cipriani.'; btns.push(['Accogli nella setta', join, 1]); }
    else if (score >= 40) {
      if (type === 'citizen') {
        const g = 20 + S.stars * 5;
        body = 'È interessato, ma chiede qualcosa in cambio per lasciare la famiglia.';
        btns.push(['Dona ' + g + ' oro', () => { if (S.gold < g) return G.toast('Non hai abbastanza oro'); S.gold -= g; join(); }, 1]);
        btns.push(['Dona 2 parti di mostro (cibo)', () => { if (G.partsTotal() < 2) return G.toast('Non hai parti di mostro'); takeParts(2); join(); }]);
      } else if (beast) {
        const n = u.stars * 2;
        body = 'La bestia esita. Un\'esca la convincerebbe a seguirti.';
        btns.push(['Usa esca (' + n + ' parti)', () => { if (G.partsTotal() < n) return G.toast('Servono ' + n + ' parti di mostro'); takeParts(n); join(); }, 1]);
      } else if (u.faction === 'erranti') { body = 'Ti ha visto combattere: il duello era la sua prova.'; btns.push(['Accogli nella setta', join, 1]); }
      else {
        const ransom = 30 * u.stars, ch = G.clamp(score / 100 + S.rep / 200, 0.1, 0.95);
        body = 'È ancora legato alla sua vecchia setta. Puoi convincerlo con la fama dei Cipriani o pagare il suo debito.';
        btns.push(['Persuadi (' + Math.round(ch * 100) + '%)', () => { if (Math.random() < ch) join(); else refuse(u.name + ' non si lascia convincere e fugge.'); }, 1]);
        btns.push(['Paga riscatto ' + ransom + ' oro', () => { if (S.gold < ransom) return G.toast('Non hai abbastanza oro'); S.gold -= ransom; join(); }]);
      }
    } else { body = 'Rifiuta: i Cipriani non gli sembrano ancora degni. Aumenta stelle e Fama.'; }
    if (cap && score >= 40 && !(beast && u.stars > S.stars)) body += '<br><b style="color:#ff9b8a">' + esc(cap) + '</b>';
    btns.push(['Lascia stare', () => { if (type === 'yield') G.rejectRecruit(u); closeModal(); }]);
    $('dlg').innerHTML = `<h3>${esc(u.name)}</h3><div class="muted">${esc(origin)}</div>
      <div class="kv"><b>Stelle</b><span>★${c.stars}</span>${!beast ? `<b>Indole</b><span>${esc(u.pers)} — ${esc(G.PERSONALITIES.find(p => p.n === u.pers).d)}</span>` : ''}<b>Reclutabilità</b><span>${score}/100</span></div>
      <div class="meter"><i style="width:${score}%"></i></div>
      <p style="margin:10px 0 0">${body}</p><div class="row" id="rbtn"></div>`;
    btns.forEach(([t, f, pri]) => { const b = document.createElement('button'); b.className = 'btn' + (pri ? ' pri' : ''); b.textContent = t; b.onclick = f; $('rbtn').appendChild(b); });
    openModal();
  };
  function takeParts(n) { const S = G.S; for (const k of Object.keys(S.parts)) { const t = Math.min(n, S.parts[k]); S.parts[k] -= t; n -= t; if (!S.parts[k]) delete S.parts[k]; if (!n) break; } }
  function openModal() { G.paused = true; show('modal', true); }
  function closeModal() { show('modal', false); G.paused = $('panel').classList.contains('hidden') ? false : true; }

  /* ---------- registro (menu) ---------- */
  const TABS = [['organigramma', 'Organigramma'], ['addestramento', 'Addestramento'], ['personaggio', 'Personaggio'], ['respiro', 'Respiro e combo'], ['inventario', 'Inventario'], ['base', 'Base'], ['artefatti', 'Artefatti'], ['mappa', 'Mappa'], ['opzioni', 'Opzioni']];
  let tab = 'organigramma', sel = null, armDismiss = 0, armReset = 0;
  G.openPanel = t => { if (t) tab = t; G.paused = true; show('panel', true); show('controls', false); render(); };
  G.closePanel = () => { show('panel', false); show('controls', true); G.paused = false; sel = null; G.save(); };
  $('tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; sel = null; render(); } });
  const loyCol = l => l >= 70 ? '#4fb39a' : l >= 40 ? '#e2b54a' : '#c8402c';
  const mlabel = m => `<b>${esc(m.name)}</b><span class="st">★${m.stars}${m.talent ? ' · T' : ''}${G.S.party.includes(m.id) ? ' · in gruppo' : ''}${G.S.training.some(t => t.mid === m.id) ? ' · addestr.' : ''}</span><div class="ly"><i style="width:${m.loy}%;background:${loyCol(m.loy)}"></i></div>`;
  function render() {
    $('tabs').innerHTML = TABS.map(([k, n]) => `<button data-t="${k}" class="${k === tab ? 'sel' : ''}">${n}</button>`).join('');
    const S = G.S; let h = '';
    if (tab === 'organigramma') h = renderOrg();
    if (tab === 'addestramento') h = renderTraining();
    if (tab === 'personaggio') {
      const st = S.stats, names = { vit: 'Vitalità (vita)', str: 'Forza (attacco)', agi: 'Agilità (stamina, velocità)', spi: 'Spirito (Stamina Spirituale)', luk: 'Fortuna (bottini, sigilli)' };
      h += `<div class="card"><h3>${esc(S.look.name)}, Capo dei Cipriani</h3><div class="muted">Origini da eremita · Stella ${S.stars} · ${S.points} punti da assegnare</div>
        ${Object.keys(names).map(k => `<div style="display:flex;align-items:center;gap:8px;margin-top:6px"><span style="flex:1">${names[k]}</span><b>${st[k]}</b><button class="btn sm" data-a="stat" data-k="${k}" ${S.points ? '' : 'disabled'}>+1</button></div>`).join('')}
        <div class="kv"><b>Vita</b><span>${G.maxHP()}</span><b>Attacco</b><span>${Math.round(G.atk())}</span><b>Stamina Spirituale</b><span>${G.maxSP()}</span><b>Velocità</b><span>${G.speed().toFixed(1)} m/s</span><b>Fortuna</b><span>${Math.round(G.luck())}</span><b>Riduzione danni</b><span>${Math.round(G.def() * 100)}%</span><b>EXP</b><span>${S.stars >= 10 ? 'massima' : S.exp + ' / ' + G.xpToNext(S.stars)}</span><b>Tempo di gioco</b><span>${Math.floor(S.play / 3600)} h ${Math.floor(S.play % 3600 / 60)} min</span></div></div>`;
      h += `<div class="card"><h3>Equipaggiamento</h3><div class="kv"><b>Arma</b><span>${S.weapon ? `<span class="g${S.weapon.grade}">${esc(S.weapon.name)}</span> +${S.weapon.atk}` : 'Spada dell\'eremita'}</span><b>Armatura</b><span>${S.armor ? `<span class="g${S.armor.grade}">${esc(S.armor.name)}</span> +${Math.round(S.armor.hp * 100)}% vita, -${Math.round(S.armor.def * 100)}% danni` : 'Veste da eremita'}</span></div></div>`;
      h += `<div class="card"><h3>Tecniche segrete</h3>${S.techs.length ? S.techs.map(t => `<div>${esc(t)} <span class="muted">${esc(G.TECHNIQUES.find(x => x.n === t).d)}</span></div>`).join('') : '<div class="muted">Le tecniche segrete cadono raramente dagli umani sconfitti.</div>'}</div>`;
    }
    if (tab === 'respiro') {
      h += `<div class="card"><h3>Respiro dei Cipriani</h3><p class="muted" style="margin:0">Tieni premuto Respiro: l'anello si riempie ogni 2 secondi. Rilascia quando diventa dorato per +60% di Stamina Spirituale. Un colpo subito interrompe il respiro. Ricarichi SP anche con le schivate perfette (+15) e con i colpi a segno (+2).</p></div>`;
      h += G.FORMS.map(f => `<div class="card" style="opacity:${f.star <= S.stars ? 1 : 0.5}"><b style="color:var(--gold)">${f.n}</b> · Stella ${f.star}${f.star <= S.stars ? '' : ' (bloccata)'}<div class="muted">${f.d}</div></div>`).join('');
      h += `<div class="card"><h3>Combo</h3><p class="muted" style="margin:0">Ogni tasto entro un secondo dal precedente.</p></div>` + G.COMBOS.map(c => `<div class="card" style="opacity:${c.star <= S.stars ? 1 : 0.5}"><b style="color:var(--gold)">${c.n}</b> · Stella ${c.star}<div>${c.inp}</div><div class="muted">${c.d}</div></div>`).join('');
      h += `<div class="card muted">Da PC: WASD muovi, trascina il mouse per la camera, J leggero, K pesante, Spazio schiva, L respiro (tieni), 1-5 forme, Tab aggancia, Q Occhio, E azione, M registro.</div>`;
    }
    if (tab === 'inventario') {
      h += `<div class="card"><h3>Parti di mostro</h3>${Object.keys(S.parts).length ? Object.entries(S.parts).map(([k, n]) => `<span class="chip">${esc(k)} <small>×${n}</small></span>`).join(' ') : '<span class="muted">Nessuna. Le bestie le lasciano cadere.</span>'}</div>`;
      h += S.inv.map((it, i) => `<div class="card"><span class="g${it.grade}">${esc(it.name)}</span> · ${it.type} · Grado ${G.GRADES[it.grade].n} · St.${it.star}<div class="muted">${it.type === 'arma' ? '+' + it.atk + ' attacco' : '+' + Math.round(it.hp * 100) + '% vita, -' + Math.round(it.def * 100) + '% danni'}${(S.weapon === it || S.armor === it) ? ' · equipaggiato' : ''}</div><div class="row"><button class="btn sm" data-a="eq" data-i="${i}">Equipaggia</button><button class="btn sm" data-a="sell" data-i="${i}">Vendi (${(it.grade + 1) * 15 * it.star} oro)</button></div></div>`).join('') || '<div class="card muted">Nessun oggetto. Più alto è il livello del nemico e migliore il tuo combattimento, più alto il grado.</div>';
    }
    if (tab === 'base') {
      const L = G.BASE_LV[S.base], n = G.BASE_LV[S.base + 1], why = G.canUpgrade();
      h += `<div class="card"><h3>${L.n}</h3><div class="muted">${L.d}</div><div class="kv"><b>Caserma</b><span>${G.humans().length} / ${L.cap}</span><b>Stalle</b><span>${G.beasts().length} / ${L.stalls}</span><b>Posti di addestramento</b><span>${L.slots}</span><b>Comando di viaggio</b><span>${G.partyUnlocked() ? 'sbloccato (3 compagni)' : 'bloccato'}</span></div></div>`;
      h += n ? `<div class="card"><h3>Prossimo: ${n.n}</h3><div class="muted">${n.d}</div><div class="kv"><b>Oro</b><span>${S.gold} / ${n.gold}</span><b>Parti di mostro</b><span>${G.partsTotal()} / ${n.parts}</span>${n.sects ? `<b>Sette inglobate</b><span>${Object.keys(S.absorbed).length} / ${n.sects}</span>` : ''}</div><div class="row"><button class="btn pri" data-a="up" ${why ? 'disabled' : ''}>Costruisci</button></div>${why ? `<div class="muted" style="margin-top:6px">${esc(why)}</div>` : ''}</div>` : '<div class="card">La Grande Fortezza è completa: i Cipriani sono tornati.</div>';
      h += `<div class="card muted">Alla Base ti curi e i compagni feriti si riprendono. Il campo d'addestramento lavora anche mentre esplori.</div>`;
    }
    if (tab === 'artefatti') {
      h += `<div class="card muted">Esistono solo 10 artefatti. Sei sono custoditi da sigilli in luoghi remoti (visibili solo da vicino, servono stelle e fortuna), tre dai Patriarchi delle sette e uno dal Drago Cinereo.</div>`;
      h += G.ARTIFACTS.map((a, i) => { const own = S.arts.includes(i), sh = G.SHRINES.find(s => s.art === i); const src = i === 9 ? 'Drago Cinereo, tana a nord-ovest' : sh ? (S.shrines[i] || sh.sect ? sh.n + ' · Stella ' + sh.min : 'Sigillo non ancora scoperto') : ''; const pat = Object.values(G.SECTS).find(s => s.art === i); return `<div class="card">${own ? `<b style="color:var(--gold)">${esc(a.n)}</b> <span class="muted">${a.d}</span>` : `<span class="muted">Artefatto sconosciuto</span>`}<div class="muted">${pat ? 'Custodito da ' + esc(pat.boss) + ' (o nella cripta dopo l\'inglobamento)' : esc(src)}</div></div>`; }).join('');
    }
    if (tab === 'mappa') h = `<div class="card" style="padding:6px"><canvas id="bigmap" width="660" height="660" style="width:100%;max-width:660px;aspect-ratio:1;display:block;margin:auto;border-radius:8px"></canvas></div><div class="card muted">Oro: Base. Colori: castelli delle sette (verde giada quando inglobati). Marroni: villaggi con cittadini e guerrieri erranti. Gialli: sigilli scoperti. Verde chiaro: Giovani Talenti da salvare. Le stelle dei nemici crescono allontanandosi dalla Base.</div>`;
    if (tab === 'opzioni') {
      h += `<div class="card"><h3>Curva di progressione</h3><div class="row">${Object.keys(G.PACE).map(k => `<button class="btn sm ${S.pace === k ? 'pri' : ''}" data-a="pace" data-k="${k}">${G.PACE[k].n}</button>`).join('')}</div><div class="muted" style="margin-top:6px">${G.PACE[S.pace].d}</div></div>`;
      h += `<div class="card"><h3>Salvataggio</h3><div class="muted">Il gioco salva da solo ogni 20 secondi, solo in questo browser.</div><div class="row"><button class="btn sm" data-a="save">Salva ora</button><button class="btn sm" data-a="reset">${armReset ? 'Tocca ancora per cancellare tutto' : 'Nuova partita'}</button></div></div>`;
    }
    $('pbody').innerHTML = h;
    if (tab === 'mappa') { const c = $('bigmap'); drawMap(c.getContext('2d'), 0, 660, 660, G.P, G.units, true); }
  }

  /* ---------- Schermata di Gestione della Setta: organigramma ---------- */
  function renderOrg() {
    const S = G.S, m = sel ? G.memberById(sel) : null;
    const slot = (mem, rank, sup, cls) => {
      const why = m && !m.beast ? G.canAssign(m, rank, sup) : 'x';
      const can = m && !why ? ' can' : '';
      if (mem) return `<div class="slot full ${cls || ''}${mem.id === sel ? ' sel' : ''}${can}" data-m="${mem.id}" data-r="${rank}" data-s="${sup || ''}">${mlabel(mem)}</div>`;
      return `<div class="slot ${cls || ''}${can}" data-r="${rank}" data-s="${sup || ''}"><span class="muted">${rank === 'Luogotenente' ? 'Luogot.' : rank}</span></div>`;
    };
    const vice = G.ranked('Vice Capo')[0], ten = G.ranked('Tenente');
    let h = `<div class="card muted" style="font-size:12px">Tocca un membro per selezionarlo, poi tocca un posto evidenziato per assegnarlo. Ogni Tenente comanda esattamente 4 Luogotenenti. Caserma ${G.humans().length}/${G.BASE_LV[S.base].cap} · Stalle ${G.beasts().length}/${G.BASE_LV[S.base].stalls}</div>`;
    h += `<div class="org"><div class="slot capo"><b>${esc(S.look.name)}</b><span class="st">Capo Setta ★${S.stars}</span></div><div class="vline"></div>`;
    h += `<div class="lvl" style="min-width:150px">${slot(vice, 'Vice Capo')}</div><div class="vline"></div><div class="cols">`;
    for (let i = 0; i < 4; i++) {
      const t = ten[i];
      h += `<div class="col">${slot(t, 'Tenente', null)}`;
      const subs = t ? G.subsOf(t.id) : [];
      for (let j = 0; j < 4; j++) h += t ? slot(subs[j], 'Luogotenente', t.id, 'lu') : `<div class="slot lu" style="opacity:.35"><span class="muted">—</span></div>`;
      h += `</div>`;
    }
    h += `</div></div>`;
    const orphans = S.members.filter(x => x.rank === 'Luogotenente' && !x.sup);
    if (orphans.length) h += zone('Luogotenenti senza Tenente', orphans, null);
    h += zone('Guerrieri', G.ranked('Guerriero'), 'Guerriero');
    h += zone('Reclute', G.ranked('Recluta'), 'Recluta');
    h += zone('Giovani Talenti', G.ranked('Talento'), null, 'Risorse ad alto potenziale: imparano il 50% più in fretta. Falle addestrare e superare la Prova per inserirle nei ranghi.');
    h += zone('Bestie Addomesticate', G.beasts(), null, 'Combattono nel gruppo di viaggio. Non entrano nella gerarchia.');
    if (m) h += sheet(m);
    return h;
  }
  function zone(title, list, rank, note) {
    const m = sel ? G.memberById(sel) : null, can = rank && m && !m.beast && !G.canAssign(m, rank, null) ? ' can' : '';
    return `<div class="zone${can}" ${rank ? `data-r="${rank}"` : ''}><h4>${title} (${list.length})</h4>${note ? `<div class="muted" style="margin-bottom:5px">${note}</div>` : ''}<div class="chips">${list.map(x => `<div class="chip${x.id === sel ? ' sel' : ''}" data-m="${x.id}">${esc(x.name)} <small>★${x.stars}</small>${x.talent && x.rank !== 'Talento' ? ' <small>T</small>' : ''}${G.S.party.includes(x.id) ? ' <small>⚔</small>' : ''}</div>`).join('') || '<span class="muted">vuoto</span>'}</div></div>`;
  }
  function sheet(m) {
    const S = G.S, ab = G.ABILITIES.find(a => a.n === m.abil), p = G.PERSONALITIES.find(x => x.n === m.pers), inP = S.party.includes(m.id);
    const nextR = G.RANKS[G.rankIdx(m.rank) + 1];
    const tr = S.training.find(t => t.mid === m.id);
    return `<div class="card" id="sheet"><div style="display:flex;gap:8px;align-items:baseline"><h3 style="margin:0">${esc(m.name)}</h3><span class="muted">${m.rank} · ★${m.stars}${m.origin ? ' · ' + esc(m.origin) : ''}</span><button class="btn sm" data-a="desel" style="margin-left:auto">Chiudi</button></div>
      <div class="kv"><b>Indole</b><span>${m.pers}: ${esc(p.d)}</span><b>Fedeltà</b><span style="color:${loyCol(m.loy)}">${Math.round(m.loy)}/100</span><b>Abilità nascosta</b><span>${m.known ? esc(m.abil) + ' — ' + esc(ab.d) : '??? (si rivela con addestramento o 15 vittorie nel gruppo)'}</span><b>EXP</b><span>${Math.round(m.exp)} / ${G.memberXP(m)}</span>${m.prova ? '<b>Prova</b><span>superata</span>' : ''}${m.down > S.play ? `<b>Stato</b><span>ferito, ${Math.ceil(m.down - S.play)} s</span>` : ''}${tr ? `<b>Addestramento</b><span>${G.PROGRAMS.find(x => x.id === tr.prog).n}, ${Math.ceil(tr.t)} s</span>` : ''}</div>
      <div class="row">
        <button class="btn sm ${inP ? '' : 'pri'}" data-a="party">${inP ? 'Lascia alla Base' : 'Porta in viaggio'}</button>
        ${!m.beast && nextR ? `<button class="btn sm" data-a="promote">Promuovi a ${nextR}</button>` : ''}
        ${!m.beast && G.rankIdx(m.rank) > 0 ? `<button class="btn sm" data-a="demote">Retrocedi</button>` : ''}
        ${!m.beast ? `<button class="btn sm" data-a="totrain">Addestra</button>` : ''}
        ${['Luogotenente', 'Tenente', 'Vice Capo'].includes(m.rank) ? `<button class="btn sm" data-a="instr">${S.instructor === m.id ? 'Togli da istruttore' : 'Nomina istruttore'}</button>` : ''}
        <button class="btn sm" data-a="dismiss">${armDismiss === m.id ? 'Conferma congedo' : 'Congeda'}</button>
      </div></div>`;
  }

  /* ---------- addestramento e Prova del Guerriero ---------- */
  function renderTraining() {
    const S = G.S, ins = G.memberById(S.instructor);
    let h = `<div class="card"><h3>Campo d'addestramento</h3><div class="kv"><b>Posti</b><span>${S.training.length} / ${G.trainSlots()}</span><b>Istruttore</b><span>${ins ? esc(ins.name) + ' (+' + Math.round(G.instructorBonus() * 100) + '% EXP e Prova)' : 'nessuno: nominalo dall\'organigramma (Luogotenente o superiore)'}</span></div><div class="muted" style="margin-top:6px">Il tempo scorre mentre giochi. Costo: 10 oro × stelle del membro.</div></div>`;
    h += S.training.map(t => { const m = G.memberById(t.mid), p = G.PROGRAMS.find(x => x.id === t.prog); return `<div class="card"><b>${esc(m ? m.name : '?')}</b> · ${p.n}<div class="meter"><i style="width:${(1 - t.t / t.total) * 100}%"></i></div><div class="muted">${Math.ceil(t.t)} s rimanenti</div></div>`; }).join('');
    const ready = S.members.filter(m => G.provaReady(m));
    if (ready.length) h += `<div class="card"><h3>Prova del Guerriero</h3><div class="muted">Uno scontro simulato nel cortile contro un veterano. Se vince diventa Guerriero e può salire nei ranghi.</div>${ready.map(m => `<div style="display:flex;align-items:center;gap:8px;margin-top:6px"><span style="flex:1">${esc(m.name)} ★${m.stars}</span><button class="btn sm pri" data-a="prova" data-m="${m.id}">Prova (${Math.round(G.provaChance(m) * 100)}%)</button></div>`).join('')}</div>`;
    h += `<div class="card"><h3>Programmi</h3>${G.PROGRAMS.map(p => `<div style="margin-top:6px"><b>${p.n}</b> <span class="muted">· ${p.t} s · Stella ${p.stars}${p.base ? ' · Base livello ' + (p.base + 1) : ''}</span><div class="muted">${p.d}</div></div>`).join('')}</div>`;
    const cand = S.members.filter(m => !m.beast && !S.training.some(t => t.mid === m.id));
    h += cand.map(m => `<div class="card"><b>${esc(m.name)}</b> <span class="muted">${m.rank} · ★${m.stars} · programmi completati: ${Object.keys(m.done || {}).map(k => G.PROGRAMS.find(p => p.id === k).n).join(', ') || 'nessuno'}</span><div class="row">${G.PROGRAMS.map(p => { const why = G.canTrain(m, p); return `<button class="btn sm" data-a="train" data-m="${m.id}" data-p="${p.id}" ${why ? 'disabled title="' + esc(why) + '"' : ''}>${p.n}</button>`; }).join('')}</div></div>`).join('') || '<div class="card muted">Nessun membro disponibile. Recluta qualcuno nel mondo.</div>';
    return h;
  }

  $('pbody').addEventListener('click', e => {
    const S = G.S, el = e.target.closest('[data-a],[data-m],[data-r]'); if (!el) return;
    const a = el.dataset.a;
    if (!a) {
      const id = el.dataset.m ? +el.dataset.m : null, rank = el.dataset.r, sup = el.dataset.s ? +el.dataset.s : null;
      const cur = sel ? G.memberById(sel) : null;
      if (cur && rank && (!id || id !== sel) && el.classList.contains('can')) {
        const why = G.assign(cur, rank, sup); if (why) G.toast(why); else G.toast(cur.name + ' ora è ' + rank);
        sel = null; render(); return;
      }
      if (cur && rank && !id && !el.classList.contains('can')) { const why = cur.beast ? 'Le bestie restano fuori dai ranghi.' : G.canAssign(cur, rank, sup); if (why) G.toast(why); return; }
      if (id) { sel = sel === id ? null : id; armDismiss = 0; render(); }
      return;
    }
    const m = sel ? G.memberById(sel) : null;
    if (a === 'desel') sel = null;
    if (a === 'party' && m) { const why = G.toggleParty(m); if (why) G.toast(why); }
    if (a === 'promote' && m) {
      const next = G.RANKS[G.rankIdx(m.rank) + 1];
      let sup = null; if (next === 'Luogotenente') { const t = G.ranked('Tenente').find(t => G.subsOf(t.id).length < 4); sup = t ? t.id : -1; }
      const why = G.assign(m, next, sup); G.toast(why || m.name + ' ora è ' + next);
    }
    if (a === 'demote' && m) { const prev = G.RANKS[G.rankIdx(m.rank) - 1]; const old = m.rank; m.rank = prev; m.sup = null; if (old === 'Tenente') G.subsOf(m.id).forEach(s => s.sup = null); m.loy = Math.max(0, m.loy - (m.pers === 'Orgoglioso' ? 25 : 15)); if (S.instructor === m.id && prev === 'Guerriero') S.instructor = null; G.fixOrphans(); G.toast(m.name + ' retrocesso a ' + prev); }
    if (a === 'totrain') { tab = 'addestramento'; }
    if (a === 'instr' && m) S.instructor = S.instructor === m.id ? null : m.id;
    if (a === 'dismiss' && m) { if (armDismiss !== m.id) { armDismiss = m.id; render(); return; } G.dismiss(m); sel = null; armDismiss = 0; G.toast(m.name + ' lascia la setta'); }
    if (a === 'train') { const mm = G.memberById(+el.dataset.m), p = G.PROGRAMS.find(x => x.id === el.dataset.p); const why = G.startTraining(mm, p); G.toast(why || mm.name + ' inizia: ' + p.n); }
    if (a === 'prova') { const r = G.prova(G.memberById(+el.dataset.m)); G.toast(r.msg, r.ok ? 'gold' : 'red'); G.questTick(); }
    if (a === 'stat' && S.points > 0) { S.stats[el.dataset.k]++; S.points--; if (el.dataset.k === 'vit') G.P.hp = Math.min(G.maxHP(), G.P.hp + 8 * G.MULT[S.stars - 1]); }
    if (a === 'eq') { const it = S.inv[+el.dataset.i]; if (it.type === 'arma') S.weapon = it; else S.armor = it; }
    if (a === 'sell') { const it = S.inv[+el.dataset.i]; S.gold += (it.grade + 1) * 15 * it.star; if (S.weapon === it) S.weapon = null; if (S.armor === it) S.armor = null; S.inv.splice(+el.dataset.i, 1); }
    if (a === 'up') { const why = G.upgradeBase(); if (why) G.toast(why); G.questTick(); }
    if (a === 'pace') S.pace = el.dataset.k;
    if (a === 'save') { G.save(); G.toast('Partita salvata'); }
    if (a === 'reset') { if (!armReset) { armReset = 1; render(); return; } G.wipe(); location.reload(); return; }
    G.save(); render();
  });

  /* ---------- titolo, creazione, introduzione ---------- */
  G.victory = () => {
    $('dlg').innerHTML = `<h3>Hellistar è caduto</h3><p>Il patriarca che distrusse i Cipriani giace nella polvere del suo castello. La setta è rinata: ${G.S.members.length} membri, ${Object.keys(G.S.absorbed).length} sette inglobate, ${G.S.arts.length}/10 artefatti, Stella ${G.S.stars}.</p><p class="muted">Il mondo resta aperto: cerca gli artefatti mancanti e completa la fortezza.</p><div class="row"><button class="btn pri" id="vOk">Continua</button></div>`;
    openModal(); $('vOk').onclick = closeModal;
  };
  const look = { hair: 1709324, eyes: 4891647, wide: 1, pace: 'originale' };
  document.querySelectorAll('#create .opts').forEach(o => o.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; o.querySelectorAll('button').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); const k = o.dataset.k; look[k] = k === 'pace' ? b.dataset.v : +b.dataset.v; $('paceD').textContent = G.PACE[look.pace].d; }));
  $('paceD').textContent = G.PACE.originale.d;
  const INTRO = [
    'Sei cresciuto tra le montagne con un vecchio eremita. Da lui hai imparato a vivere con poco, a resistere al freddo e ad ascoltare il tuo respiro. Ma non sei un eremita: sei uno spadaccino, e per ora uno dei più deboli del mondo.',
    'Vagando a sud, trovi le rovine di un\'antica setta. Tra le pietre spezzate c\'è un rotolo: «Il Respiro dei Cipriani». I Cipriani erano spadaccini leggendari, finché la Setta dell\'Abisso Cremisi e il suo patriarca, Hellistar, li hanno sterminati.',
    'Il respiro del rotolo e quello dell\'eremita sono la stessa cosa. Capisci la tecnica in una notte. Accanto alle rovine c\'è una baracca. Da qui ricostruirai i Cipriani, inglobando le altre sette, fino al castello di Hellistar.'
  ];
  let introI = 0;
  function begin(isNew) { ['title', 'create', 'intro'].forEach(i => show(i, false)); show('hud', true); show('topR', true); show('controls', true); G.startGame(isNew); if (isNew) G.toast('Obiettivo: ' + G.QUESTS[0].d); }
  $('bCont').onclick = () => { G.S = G.load(); begin(false); };
  $('bNew').onclick = () => { show('title', false); show('create', true); };
  $('bGo').onclick = () => { const name = $('pname').value.trim() || 'Ren'; G.S = G.newSave({ name, hair: look.hair, eyes: look.eyes, wide: look.wide }, look.pace); G.save(); show('create', false); show('intro', true); introI = 0; $('introT').textContent = INTRO[0]; };
  $('bIntro').onclick = () => { introI++; if (introI < INTRO.length) $('introT').textContent = INTRO[introI]; else { G.toast('Hai appreso: Respiro dei Cipriani, Prima Forma', 'gold'); begin(true); } };

  /* avvio */
  function boot() {
    if (!window.THREE) { $('loading').textContent = 'Impossibile caricare il motore 3D. Controlla la connessione e ricarica.'; return; }
    setTimeout(() => {
      G.S = G.load() || G.newSave({ name: 'Ren', hair: 1709324, eyes: 4891647, wide: 1 });
      G.initWorld(); G.bindCameraDrag(G.renderer.domElement);
      const has = !!G.load(); show('bCont', has); $('loading').textContent = has ? '' : 'Pronto.';
    }, 30);
  }
  if (document.readyState === 'complete') boot(); else addEventListener('load', boot);
})(window.G);
