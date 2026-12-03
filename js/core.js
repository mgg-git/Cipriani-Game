/* core.js — sistemi di gioco senza grafica:
   StarProgressionSystem, PlayerStats, LootSystem, SectHierarchyManager, TrainingSystem, RecruitmentSystem, BaseManager, salvataggio */
(function (G) {
  const M = G.MULT;
  G.rnd = (a, b) => a + Math.random() * (b - a);
  G.pick = a => a[Math.floor(Math.random() * a.length)];
  G.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  G.esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- salvataggio ---------- */
  const KEY = 'cipriani3d_v2';
  G.newSave = (look, pace) => ({
    v: 2, pace: pace || 'originale', look, stars: 1, exp: 0, points: 0,
    stats: { vit: 5, str: 5, agi: 5, spi: 5, luk: 5 },
    gold: 30, parts: {}, rep: 0, base: 0, inv: [], weapon: null, armor: null, techs: [], arts: [],
    shrines: {}, shrineLock: {}, members: [], party: [], seq: 1, training: [], instructor: null,
    absorbed: {}, patriarchs: {}, dragon: false, hellistar: false, talents: {}, quest: 0, play: 0, perfect: 0
  });
  G.save = () => { try { localStorage.setItem(KEY, JSON.stringify(G.S)); } catch (e) { } };
  G.load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 2) return s; } catch (e) { } return null; };
  G.wipe = () => { try { localStorage.removeItem(KEY); } catch (e) { } };

  /* ---------- StarProgressionSystem ---------- */
  G.xpToNext = s => s >= 10 ? Infinity : Math.round(20 * M[s - 1] * G.KILLS_PER_HOUR * G.HOURS[s - 1] * G.PACE[G.S.pace].f);
  G.memberXP = m => m.stars >= 10 ? Infinity : Math.round(G.xpToNext(m.stars) * 0.5);
  G.soulExp = (killer, victim, mul) => {
    const d = victim - killer;
    const k = d <= -3 ? 0.05 : d === -2 ? 0.25 : d === -1 ? 0.6 : d === 0 ? 1 : d === 1 ? 1.8 : d === 2 ? 3 : 5;
    return Math.max(1, Math.round(20 * M[victim - 1] * k * (mul || 1)));
  };
  G.gainExp = x => {
    const S = G.S; if (S.stars >= 10) return;
    S.exp += Math.round(x * (1 + G.bonus('exp')));
    while (S.stars < 10 && S.exp >= G.xpToNext(S.stars)) {
      S.exp -= G.xpToNext(S.stars); S.stars++; S.points += 3; S.rep += 5;
      G.toast('Sei salito a Stella ' + S.stars + '. Hai 3 punti da assegnare (Menu, Personaggio).', 'gold');
      const f = G.FORMS.find(f => f.star === S.stars); if (f) G.toast('Nuova forma del Respiro: ' + f.n, 'gold');
      const c = G.COMBOS.find(c => c.star === S.stars); if (c && c.star > 1) G.toast('Nuova combo: ' + c.n, 'gold');
      G.onStarUp && G.onStarUp();
    }
    if (S.stars >= 10) S.exp = 0;
  };

  /* ---------- PlayerStats ---------- */
  G.bonus = k => {
    const S = G.S; let b = 0;
    for (const i of S.arts) b += G.ARTIFACTS[i][k] || 0;
    for (const t of S.techs) b += (G.TECHNIQUES.find(x => x.n === t) || {})[k] || 0;
    return b;
  };
  G.maxHP = () => Math.round((60 + G.S.stats.vit * 8) * M[G.S.stars - 1] * (1 + G.bonus('hp') + (G.S.armor ? G.S.armor.hp : 0)));
  G.maxSP = () => Math.round((40 + G.S.stats.spi * 6) * (1 + 0.1 * (G.S.stars - 1)) * (1 + G.bonus('sp')));
  G.maxST = () => 80 + G.S.stats.agi * 4;
  G.atk = () => ((8 + G.S.stats.str * 1.2) * M[G.S.stars - 1] + (G.S.weapon ? G.S.weapon.atk : 0)) * (1 + G.bonus('atk'));
  G.def = () => G.S.armor ? G.S.armor.def : 0;
  G.speed = () => 7 * (1 + G.S.stats.agi * 0.01) * (1 + G.bonus('spd'));
  G.luck = () => G.S.stats.luk + G.bonus('luck') + G.partyLuck();
  G.partyLuck = () => G.S.party.reduce((a, id) => { const m = G.memberById(id); const ab = m && m.known && G.ABILITIES.find(x => x.n === m.abil); return a + (ab && ab.luck || 0); }, 0);
  G.partsTotal = () => Object.values(G.S.parts).reduce((a, b) => a + b, 0);

  /* ---------- LootSystem: fortuna + abilità + sfida ---------- */
  G.skillScore = c => {
    let s = 1 - G.clamp(c.dmgRatio, 0, 1);
    s += Math.min(c.perfect * 0.15, 0.5);
    s += G.clamp(1 - c.ttk / 90, 0, 1) * 0.3;
    return G.clamp(s, 0.2, 1.8);
  };
  G.rollGrade = (q, stars) => { const r = Math.random() * q * (0.5 + stars * 0.1); return r > 1.6 ? 3 : r > 0.9 ? 2 : r > 0.4 ? 1 : 0; };
  G.loot = (e, ctx) => {
    const S = G.S, out = [];
    const quality = G.skillScore(ctx) * Math.pow(1.5, G.clamp(e.stars - S.stars, -3, 4)) * (1 + G.luck() / 100);
    const gold = Math.round((5 + e.stars * e.stars * 3) * G.rnd(0.7, 1.3) * (e.boss ? 10 : 1));
    S.gold += gold; out.push(gold + ' oro');
    if (e.kind === 'beast' || e.kind === 'dragon') {
      const n = Math.ceil(e.stars / 3) + (quality > 1.5 ? 1 : 0) + (e.boss ? 10 : 0);
      S.parts[e.part] = (S.parts[e.part] || 0) + n; out.push(n + ' ' + e.part);
    }
    if (Math.random() < 0.18 * quality || e.boss) {
      const g = e.boss ? Math.max(3, G.rollGrade(quality, e.stars)) : G.rollGrade(quality, e.stars);
      const isW = Math.random() < 0.6;
      const W = ['Spada di ferro', 'Sciabola temprata', 'Lama di giada', 'Spada dell\'Alba'];
      const A = ['Veste imbottita', 'Corazza di cuoio', 'Lamellare d\'acciaio', 'Armatura del Drago'];
      const it = isW ? { type: 'arma', name: W[g], grade: g, star: e.stars, atk: Math.round([4, 10, 22, 48][g] * (1 + e.stars * 0.3)) }
        : { type: 'armatura', name: A[g], grade: g, star: e.stars, hp: [0.05, 0.1, 0.18, 0.3][g], def: [0.03, 0.06, 0.1, 0.15][g] };
      S.inv.push(it); out.push(it.name + ' (' + G.GRADES[g].n + ')');
      const cur = isW ? S.weapon : S.armor;
      const better = isW ? (!cur || it.atk > cur.atk) : (!cur || it.def > cur.def);
      if (better) { if (isW) S.weapon = it; else S.armor = it; G.toast('Equipaggiato: ' + it.name + ' (' + G.GRADES[g].n + ')', 'g' + g); }
    }
    if (e.kind === 'human' && Math.random() < 0.035 * quality) {
      const free = G.TECHNIQUES.filter(t => !S.techs.includes(t.n));
      if (free.length) { const t = G.pick(free); S.techs.push(t.n); G.toast('Tecnica segreta appresa: ' + t.n + ' (' + t.d + ')', 'gold'); }
    }
    if (Math.random() < 0.06 * quality) { const v = Math.round(40 * e.stars * G.rnd(0.8, 1.5)); S.gold += v; out.push('tesoro da ' + v + ' oro'); }
    if (S.inv.length > 30) { S.inv.sort((a, b) => b.grade - a.grade); S.inv.length = 30; }
    return { quality, text: out.join(', ') };
  };
  G.claimArtifact = i => {
    if (G.S.arts.includes(i)) return;
    G.S.arts.push(i);
    G.toast('ARTEFATTO LEGGENDARIO: ' + G.ARTIFACTS[i].n + ' (' + G.S.arts.length + '/10). ' + G.ARTIFACTS[i].d, 'gold');
    G.save();
  };
  G.openShrine = sh => {
    const S = G.S, now = S.play;
    if (S.arts.includes(sh.art)) return 'Questo sigillo è già stato spezzato.';
    if (S.stars < sh.min) return 'Il sigillo ti respinge: serve almeno Stella ' + sh.min + '.';
    if ((S.shrineLock[sh.art] || 0) > now) return 'Il sigillo è ancora caldo. Riprova tra ' + Math.ceil(S.shrineLock[sh.art] - now) + ' s.';
    const chance = G.clamp(0.3 + G.luck() / 100 + (S.stars - sh.min) * 0.1, 0.05, 0.95);
    if (Math.random() < chance) { G.claimArtifact(sh.art); return null; }
    S.shrineLock[sh.art] = now + 60;
    return 'Il sigillo resiste (probabilità ' + Math.round(chance * 100) + '%). Più fortuna e più stelle aiutano.';
  };

  /* ---------- SectHierarchyManager ---------- */
  G.memberById = id => G.S.members.find(m => m.id === id);
  G.rankIdx = r => Math.max(0, G.RANKS.indexOf(r));
  G.ranked = r => G.S.members.filter(m => m.rank === r);
  G.subsOf = id => G.S.members.filter(m => m.rank === 'Luogotenente' && m.sup === id);
  G.humans = () => G.S.members.filter(m => !m.beast);
  G.beasts = () => G.S.members.filter(m => m.beast);
  G.canAssign = (m, rank, sup) => {
    if (m.beast) return 'Le bestie restano fuori dai ranghi.';
    if (m.rank === rank && (rank !== 'Luogotenente' || m.sup === sup)) return 'Ha già questo grado.';
    if (m.stars < G.MINSTAR[rank]) return 'Per ' + rank + ' servono ' + G.MINSTAR[rank] + ' stelle (ha ' + m.stars + ').';
    if (rank !== 'Recluta' && !m.prova) return 'Prima deve superare la Prova del Guerriero (Addestramento).';
    if (rank === 'Vice Capo' && G.ranked('Vice Capo').some(x => x !== m)) return 'Il Vice Capo è già assegnato: liberalo prima.';
    if (rank === 'Tenente' && G.ranked('Tenente').filter(x => x !== m).length >= 4) return 'Ci sono già 4 Tenenti.';
    if (rank === 'Luogotenente') {
      const t = G.memberById(sup);
      if (!t || t.rank !== 'Tenente') return 'Un Luogotenente va messo sotto un Tenente.';
      if (G.subsOf(sup).filter(x => x !== m).length >= 4) return 'Questo Tenente ha già 4 subordinati.';
    }
    return null;
  };
  G.assign = (m, rank, sup) => {
    const why = G.canAssign(m, rank, sup); if (why) return why;
    const old = m.rank;
    if (old === 'Tenente' && rank !== 'Tenente') G.subsOf(m.id).forEach(s => s.sup = null);
    const up = G.rankIdx(rank) > G.rankIdx(old) || old === 'Talento';
    const down = G.rankIdx(rank) < G.rankIdx(old);
    m.rank = rank; m.sup = rank === 'Luogotenente' ? sup : null;
    if (up) { m.loy = Math.min(100, m.loy + 10); m.lastPromo = G.S.play; }
    if (down) m.loy = Math.max(0, m.loy - (m.pers === 'Orgoglioso' ? 25 : 15));
    G.fixOrphans(); G.save();
    return null;
  };
  G.fixOrphans = () => {
    for (const s of G.S.members.filter(x => x.rank === 'Luogotenente' && !x.sup)) {
      const t = G.ranked('Tenente').find(t => G.subsOf(t.id).length < 4);
      if (t) s.sup = t.id;
    }
  };
  G.dismiss = m => {
    const S = G.S;
    if (m.rank === 'Tenente') G.subsOf(m.id).forEach(s => s.sup = null);
    S.members.splice(S.members.indexOf(m), 1);
    S.party = S.party.filter(x => x !== m.id);
    S.training = S.training.filter(t => t.mid !== m.id);
    if (S.instructor === m.id) S.instructor = null;
    G.fixOrphans(); G.syncAllies && G.syncAllies(); G.save();
  };
  G.partyUnlocked = () => G.S.base >= 1;
  G.toggleParty = m => {
    const S = G.S, i = S.party.indexOf(m.id);
    if (i >= 0) { S.party.splice(i, 1); }
    else {
      if (!G.partyUnlocked()) return 'Il comando di viaggio si sblocca con la Casa restaurata (Base livello 2).';
      if (S.party.length >= 3) return 'Puoi portare al massimo 3 compagni.';
      if (m.loy < 30) return m.name + ' non si fida abbastanza (fedeltà sotto 30).';
      if (m.down > S.play) return m.name + ' è ferito: torna tra ' + Math.ceil(m.down - S.play) + ' s.';
      if (S.training.some(t => t.mid === m.id)) return m.name + ' è in addestramento.';
      S.party.push(m.id);
    }
    G.syncAllies && G.syncAllies(); G.save(); return null;
  };
  G.memberExp = (m, x) => {
    if (m.stars >= 10) return;
    const p = G.PERSONALITIES.find(p => p.n === m.pers);
    m.exp += x * (m.talent ? 1.5 : 1) * p.exp;
    while (m.stars < 10 && m.exp >= G.memberXP(m)) { m.exp -= G.memberXP(m); m.stars++; G.toast(m.name + ' sale a Stella ' + m.stars); }
  };
  G.revealAbility = m => { if (m.known) return; m.known = true; const a = G.ABILITIES.find(x => x.n === m.abil); G.toast(m.name + ' rivela un\'abilità nascosta: ' + m.abil + ' (' + a.d + ')', 'gold'); };
  /* fedeltà guidata dalla personalità, chiamata ogni 10 s di gioco */
  G.loyaltyTick = () => {
    const S = G.S;
    for (const m of [...S.members]) {
      if (m.pers === 'Leale') m.loy = Math.min(100, m.loy + 0.5);
      if (m.pers === 'Ambizioso') {
        const next = G.RANKS[G.rankIdx(m.rank) + 1];
        if (next && m.stars >= G.MINSTAR[next] && S.play - (m.lastPromo || 0) > 600) m.loy -= 1;
      }
      if (m.pers === 'Orgoglioso' && S.party.includes(m.id)) m.loy = Math.min(100, m.loy + 0.5);
      if (m.loy <= 5 && !m.beast) { G.toast(m.name + ' ha perso fiducia ed è fuggito dalla setta.', 'red'); G.dismiss(m); }
    }
  };

  /* ---------- TrainingSystem ---------- */
  G.trainSlots = () => G.BASE_LV[G.S.base].slots;
  G.instructorBonus = () => { const m = G.memberById(G.S.instructor); return m ? 0.1 + m.stars * 0.02 : 0; };
  G.canTrain = (m, p) => {
    const S = G.S;
    if (m.beast) return 'Le bestie si addestrano combattendo nel gruppo.';
    if (S.training.some(t => t.mid === m.id)) return 'È già in addestramento.';
    if (S.training.length >= G.trainSlots()) return 'Tutti i posti del campo sono occupati (' + G.trainSlots() + ').';
    if (m.stars < p.stars) return 'Serve Stella ' + p.stars + '.';
    if (S.base < p.base) return 'Serve la Base di livello ' + (p.base + 1) + '.';
    if (S.instructor === m.id) return 'È l\'istruttore del campo.';
    const cost = 10 * m.stars; if (S.gold < cost) return 'Servono ' + cost + ' oro.';
    return null;
  };
  G.startTraining = (m, p) => {
    const why = G.canTrain(m, p); if (why) return why;
    G.S.gold -= 10 * m.stars;
    G.S.party = G.S.party.filter(x => x !== m.id); G.syncAllies && G.syncAllies();
    G.S.training.push({ mid: m.id, prog: p.id, t: p.t, total: p.t });
    G.save(); return null;
  };
  G.trainingTick = dt => {
    const S = G.S;
    for (const t of [...S.training]) {
      t.t -= dt; if (t.t > 0) continue;
      S.training.splice(S.training.indexOf(t), 1);
      const m = G.memberById(t.mid); if (!m) continue;
      const p = G.PROGRAMS.find(x => x.id === t.prog);
      m.done = m.done || {}; m.done[p.id] = (m.done[p.id] || 0) + 1;
      G.memberExp(m, G.memberXP(m) * 0.45 * p.exp * (1 + G.instructorBonus()));
      m.loy = Math.min(100, m.loy + 4);
      G.toast(m.name + ' ha completato: ' + p.n);
      const total = Object.values(m.done).reduce((a, b) => a + b, 0);
      if (!m.known && ((p.reveal && Math.random() < 0.6) || total >= 4)) G.revealAbility(m);
      G.save();
    }
  };
  G.provaReady = m => !m.beast && !m.prova && m.stars >= 2 && Object.keys(m.done || {}).length >= 2;
  G.provaChance = m => G.clamp(0.5 + (m.stars - 2) * 0.12 + G.instructorBonus() + (m.talent ? 0.1 : 0) + m.loy / 400, 0.1, 0.97);
  G.prova = m => {
    if (!G.provaReady(m)) return { ok: false, msg: 'Servono Stella 2 e due programmi diversi completati.' };
    if ((m.provaCD || 0) > G.S.play) return { ok: false, msg: 'Deve riposare ancora ' + Math.ceil(m.provaCD - G.S.play) + ' s.' };
    const ch = G.provaChance(m);
    if (Math.random() < ch) {
      m.prova = true; if (m.rank === 'Recluta' || m.rank === 'Talento') { m.rank = 'Guerriero'; m.lastPromo = G.S.play; }
      m.loy = Math.min(100, m.loy + 10); G.save();
      return { ok: true, msg: m.name + ' ha superato la Prova del Guerriero e giura fedeltà ai Cipriani.' };
    }
    m.loy = Math.max(0, m.loy - 5); m.provaCD = G.S.play + 60; G.save();
    return { ok: false, msg: m.name + ' è stato sconfitto nella Prova (probabilità ' + Math.round(ch * 100) + '%). Potrà riprovare tra 60 s.' };
  };

  /* ---------- RecruitmentSystem ---------- */
  G.recruitScore = c => {
    const S = G.S, p = G.PERSONALITIES.find(x => x.n === c.pers);
    let s = 30 + (S.stars - c.stars) * 8 + S.rep * 0.3 + (p ? p.aff : 0);
    if (c.rival) s -= 25;
    if (c.defeated) s += 15;
    if (c.pers === 'Orgoglioso' && c.defeated) s += 15;
    if (c.kind === 'beast') s += 10;
    return Math.round(G.clamp(s, 0, 100));
  };
  G.capacityCheck = beast => {
    const lv = G.BASE_LV[G.S.base];
    if (beast) return G.beasts().length >= lv.stalls ? (lv.stalls ? 'Stalle piene (' + lv.stalls + '). Migliora la Base.' : 'La Baracca non ha stalle: costruisci la Casa restaurata.') : null;
    return G.humans().length >= lv.cap ? 'Caserma piena (' + lv.cap + '). Migliora la Base.' : null;
  };
  G.makeMember = c => {
    const p = G.PERSONALITIES.find(x => x.n === c.pers) || G.pick(G.PERSONALITIES);
    const m = {
      id: G.S.seq++, name: c.name, beast: c.kind === 'beast', species: c.species || null,
      stars: G.clamp(c.stars, 1, 10), exp: 0, rank: c.kind === 'beast' ? 'Bestia' : c.talent ? 'Talento' : (c.warrior ? 'Guerriero' : 'Recluta'),
      pers: p.n, loy: 0, talent: !!c.talent, abil: G.pick(G.ABILITIES).n, known: false, sup: null, down: 0,
      done: {}, prova: !!c.warrior, origin: c.origin || '', look: c.look || null, kills: 0, lastPromo: G.S.play
    };
    m.loy = Math.round(G.clamp((c.score || 50) * 0.6 + p.loy, 10, 100));
    G.S.members.push(m); G.S.rep += 2; G.save();
    return m;
  };

  /* ---------- BaseManager ---------- */
  G.canUpgrade = () => {
    const S = G.S, n = G.BASE_LV[S.base + 1];
    if (!n) return 'La Base è al massimo splendore.';
    if (S.gold < n.gold || G.partsTotal() < n.parts) return 'Servono ' + n.gold + ' oro e ' + n.parts + ' parti di mostro.';
    if (n.sects && Object.keys(S.absorbed).length < n.sects) return 'Servono ' + n.sects + ' sette inglobate.';
    return null;
  };
  G.upgradeBase = () => {
    const why = G.canUpgrade(); if (why) return why;
    const S = G.S, n = G.BASE_LV[S.base + 1];
    S.gold -= n.gold;
    let need = n.parts;
    for (const k of Object.keys(S.parts).sort((a, b) => S.parts[b] - S.parts[a])) { const t = Math.min(need, S.parts[k]); S.parts[k] -= t; need -= t; if (!S.parts[k]) delete S.parts[k]; if (!need) break; }
    S.base++; G.toast('Costruito: ' + n.n + '. ' + n.d, 'gold'); G.rebuildBase && G.rebuildBase(); G.save();
    return null;
  };

  /* ---------- obiettivi ---------- */
  G.questTick = () => {
    const S = G.S;
    while (S.quest < G.QUESTS.length && G.QUESTS[S.quest].ok(S)) { S.quest++; if (S.quest < G.QUESTS.length) G.toast('Nuovo obiettivo: ' + G.QUESTS[S.quest].d); }
  };
})(window.G);
