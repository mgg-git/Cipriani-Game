/* data.js — tabelle di gioco (equivalente degli ScriptableObject del progetto Unity) */
window.G = window.G || {};
(function (G) {
  G.WORLD = 580;                         // il mondo va da -580 a +580 (metri)
  G.MULT = [1, 1.35, 1.8, 2.4, 3.2, 4.3, 5.8, 7.8, 10.5, 14];   // moltiplicatore statistiche per stella
  G.HOURS = [1, 1.2, 1.5, 2, 2.3, 2.6, 3, 3.3, 3.6];            // ore stimate per salire di stella (curva temporale)
  G.KILLS_PER_HOUR = 60;                 // ritmo di riferimento: un combattimento al minuto contro pari stella
  G.PACE = {
    originale: { n: 'Curva originale', f: 1, d: 'Circa 1 ora per le prime stelle, 2-3 ore e oltre per le stelle alte.' },
    rapida: { n: 'Curva rapida', f: 0.12, d: 'Stessa curva in proporzione, circa 8 volte più veloce. Utile per provare tutto.' }
  };
  G.GRADES = [
    { n: 'Basso', c: '#b9b2a2' }, { n: 'Medio', c: '#7fc98e' }, { n: 'Alto', c: '#6aa9ff' },
    { n: 'Epico', c: '#c88cff' }, { n: 'Leggendario', c: '#e2b54a' }
  ];

  /* luoghi */
  G.BASE = { x: 0, z: 250, r: 34 };
  G.START = { x: 52, z: 182 };
  G.VILLAGES = [
    { n: 'Villaggio dei Salici', x: -175, z: 300, r: 30 },
    { n: 'Oasi di Qamar', x: 300, z: 340, r: 26 },
    { n: 'Borgo del Passo', x: -330, z: -150, r: 26 }
  ];
  G.SECTS = {
    fiume: { n: 'Setta del Fiume Azzurro', short: 'Fiume', x: -400, z: 60, star: 5, col: 0x3f7cc4, css: '#3f7cc4', boss: 'Patriarca Shui Han', art: 6 },
    sabbia: { n: 'Setta della Sabbia Dorata', short: 'Sabbia', x: 410, z: 150, star: 6, col: 0xd8b45a, css: '#d8b45a', boss: 'Matriarca Sha Lin', art: 7 },
    picco: { n: 'Setta del Picco Gelido', short: 'Picco', x: -120, z: -420, star: 7, col: 0xdfe4f2, css: '#dfe4f2', boss: 'Patriarca Bing Yue', art: 8 },
    abisso: { n: 'Setta dell\'Abisso Cremisi', short: 'Abisso', x: 420, z: -400, star: 9, col: 0x8f1d2c, css: '#c8402c', boss: 'Hellistar' }
  };
  G.CIPRIANI_COL = 0x2f7d6d;

  /* mostri per bioma: la stella dipende dalla zona, non dal giocatore */
  G.MONSTERS = {
    pianura: [
      { id: 'lupo', n: 'Lupo Grigio', shape: 'quad', col: 0x8a8a86, hp: 1, atk: 1, spd: 1.15, size: 1, part: 'Zanne di lupo', pack: [1, 3] },
      { id: 'cinghiale', n: 'Cinghiale Zannuto', shape: 'quad', col: 0x6b4a32, hp: 1.3, atk: 1.1, spd: 1, size: 1.15, part: 'Zanne di cinghiale', pack: [1, 2] }
    ],
    deserto: [
      { id: 'scorpione', n: 'Scorpione Gigante', shape: 'scorpion', col: 0x9c5a22, hp: 1.2, atk: 1.2, spd: 1, size: 1.1, part: 'Chele di scorpione', pack: [1, 2] },
      { id: 'verme', n: 'Verme delle Dune', shape: 'worm', col: 0xb8925a, hp: 1.6, atk: 1.2, spd: 0.8, size: 1.2, part: 'Pelle di verme', pack: [1, 1] }
    ],
    montagne: [
      { id: 'orso', n: 'Orso di Pietra', shape: 'quad', col: 0x4b4038, hp: 1.8, atk: 1.25, spd: 0.85, size: 1.55, part: 'Cuore di pietra', pack: [1, 1] },
      { id: 'spettro', n: 'Spettro delle Nevi', shape: 'quad', col: 0xdde6ee, hp: 1.1, atk: 1.3, spd: 1.25, size: 1.05, part: 'Pelliccia gelida', pack: [2, 3] }
    ],
    abisso: [
      { id: 'demone', n: 'Demone Cinereo', shape: 'quad', col: 0x40202f, hp: 1.5, atk: 1.4, spd: 1.1, size: 1.3, part: 'Cenere demoniaca', pack: [1, 2] }
    ]
  };
  G.DRAGON = { id: 'drago', n: 'Drago Cinereo', shape: 'dragon', col: 0x5b2d4a, hp: 14, atk: 2.2, spd: 1, size: 3, part: 'Scaglia di drago', x: -470, z: -480, star: 10, art: 9 };

  /* i 10 Artefatti leggendari */
  G.ARTIFACTS = [
    { n: 'Spada del Primo Patriarca', d: '+12% attacco', atk: 0.12 },
    { n: 'Sigillo di Giada Cipriana', d: '+12% vita', hp: 0.12 },
    { n: 'Specchio delle Sabbie', d: '+10 fortuna', luck: 10 },
    { n: 'Anello del Picco Gelido', d: '+15% Stamina Spirituale', sp: 0.15 },
    { n: 'Campana del Respiro Eterno', d: 'Respiro Concentrato +30%', breath: 0.3 },
    { n: 'Ventaglio delle Mille Foglie', d: '+8% velocità', spd: 0.08 },
    { n: 'Mantello del Vento Nero', d: '+10% attacco, +5% velocità', atk: 0.1, spd: 0.05 },
    { n: 'Perla dell\'Anima Quieta', d: '+15% vita, +5 fortuna', hp: 0.15, luck: 5 },
    { n: 'Tavola delle Dieci Stelle', d: '+10% EXP dell\'anima', exp: 0.1 },
    { n: 'Corno del Drago Cinereo', d: '+18% attacco', atk: 0.18 }
  ];
  /* santuari nascosti (esplorazione) e cripte delle sette (dopo l'inglobamento) */
  G.SHRINES = [
    { art: 0, n: 'Rovine dei Cipriani', x: 72, z: 150, min: 3 },
    { art: 1, n: 'Santuario dei Salici Neri', x: -520, z: 330, min: 4 },
    { art: 2, n: 'Oasi Sepolta', x: 520, z: 470, min: 6 },
    { art: 3, n: 'Vetta del Silenzio', x: -300, z: -545, min: 8 },
    { art: 4, n: 'Canyon delle Campane', x: 190, z: 545, min: 5 },
    { art: 5, n: 'Borgo Perduto', x: -545, z: -280, min: 7 },
    { art: 6, n: 'Cripta del Fiume', x: -400, z: 38, min: 6, sect: 'fiume' },
    { art: 7, n: 'Cripta della Sabbia', x: 410, z: 128, min: 7, sect: 'sabbia' },
    { art: 8, n: 'Cripta del Picco', x: -120, z: -442, min: 8, sect: 'picco' }
  ];

  G.TALENTS = [
    { n: 'Xiao Lian', x: -230, z: 130, pack: 'lupo', star: 2, bio: 'Orfana cresciuta tra i lupi, impara ogni tecnica al primo sguardo.' },
    { n: 'Bai Feng', x: 330, z: 255, pack: 'scorpione', star: 4, bio: 'Figlio di un fabbro del deserto, lama veloce come il vento.' },
    { n: 'Yue Ning', x: -250, z: -300, pack: 'spettro', star: 6, bio: 'Allieva fuggita dal Picco Gelido, conosce i loro segreti.' }
  ];

  G.NAMES = ['Ruan', 'Lin', 'Bo', 'Kai', 'Mei', 'Yun', 'Tao', 'Wei', 'Jin', 'Hua', 'Shen', 'Lan', 'Feng', 'Qiu', 'Ming', 'Xue', 'Han', 'Rui', 'Zhi', 'Yan', 'Guo', 'Lei', 'Su', 'Hao'];
  G.EPITHETS = ['il Silenzioso', 'Mano Ferma', 'del Salice', 'l\'Errante', 'Occhio Acuto', 'il Giovane', 'Senza Nome', 'Lama Rapida', 'Pugno di Pietra', 'il Paziente'];

  G.PERSONALITIES = [
    { n: 'Leale', exp: 1, loy: 15, aff: 10, d: 'La fedeltà cresce da sola nel tempo.' },
    { n: 'Ambizioso', exp: 1.2, loy: -5, aff: 0, d: 'Impara in fretta, ma perde fedeltà se resta troppo a lungo senza promozioni.' },
    { n: 'Orgoglioso', exp: 1.1, loy: -10, aff: -10, d: 'Ama combattere al tuo fianco e odia le retrocessioni.' },
    { n: 'Codardo', exp: 0.85, loy: 0, aff: 5, d: 'Perde fedeltà quando un compagno cade in battaglia.' },
    { n: 'Calmo', exp: 1, loy: 5, aff: 0, d: 'Stabile e prevedibile.' }
  ];
  G.ABILITIES = [
    { n: 'Lama Gemella', d: '+25% attacco', atk: 1.25 },
    { n: 'Guardiano', d: 'Attira su di sé i nemici vicini', taunt: 1 },
    { n: 'Mano Guaritrice', d: 'In combattimento cura il Capo del 2% al secondo', heal: 0.02 },
    { n: 'Furia Silenziosa', d: 'Attacca il 40% più spesso', haste: 1.4 },
    { n: 'Pelle di Ferro', d: 'Subisce il 35% di danni in meno', armor: 0.65 },
    { n: 'Occhio del Falco', d: '+15 fortuna nei bottini del gruppo', luck: 15 }
  ];
  G.TECHNIQUES = [
    { n: 'Taglio della Luna Crescente', d: '+12% danni dei colpi pesanti', heavy: 0.12 },
    { n: 'Passo dell\'Airone', d: '+6% velocità', spd: 0.06 },
    { n: 'Cuore di Brace', d: '+10% Stamina Spirituale', sp: 0.1 },
    { n: 'Pelle di Bronzo', d: '+8% vita', hp: 0.08 },
    { n: 'Mano del Mercante', d: '+6 fortuna', luck: 6 },
    { n: 'Fendente Fantasma', d: '+8% attacco', atk: 0.08 },
    { n: 'Respiro del Lago', d: 'Respiro Concentrato +15%', breath: 0.15 }
  ];

  /* gerarchia */
  G.RANKS = ['Recluta', 'Guerriero', 'Luogotenente', 'Tenente', 'Vice Capo'];
  G.MINSTAR = { 'Vice Capo': 7, Tenente: 5, Luogotenente: 3, Guerriero: 2, Recluta: 1 };
  G.BASE_LV = [
    { n: 'Baracca momentanea', cap: 4, stalls: 0, slots: 1, gold: 0, parts: 0, d: 'Un tetto di paglia sulle rovine dei Cipriani.' },
    { n: 'Casa restaurata', cap: 10, stalls: 2, slots: 2, gold: 300, parts: 10, d: 'Sblocca il comando di viaggio: porta con te fino a 3 compagni.' },
    { n: 'Rifugio della Setta', cap: 22, stalls: 4, slots: 3, gold: 1200, parts: 40, d: 'Sblocca la Disciplina del Respiro.' },
    { n: 'Fortezza dei Cipriani', cap: 36, stalls: 6, slots: 4, gold: 4000, parts: 120, d: 'Mura, torri e una sala del consiglio.' },
    { n: 'Grande Fortezza Leggendaria', cap: 60, stalls: 10, slots: 5, gold: 12000, parts: 300, sects: 2, d: 'Lo splendore antico è tornato. Richiede 2 sette inglobate.' }
  ];
  G.PROGRAMS = [
    { id: 'fond', n: 'Fondamenta', t: 90, stars: 1, base: 0, exp: 1, d: 'Posture, respirazione di base, disciplina.' },
    { id: 'spada', n: 'Spada dei Cipriani I', t: 180, stars: 2, base: 0, exp: 1.5, d: 'Le prime forme di spada della setta.' },
    { id: 'resp', n: 'Disciplina del Respiro', t: 180, stars: 2, base: 2, exp: 1.3, reveal: 1, d: 'Alta probabilità di rivelare un\'abilità nascosta.' }
  ];

  /* Respiro dei Cipriani: forme sbloccate per stella */
  G.FORMS = [
    { id: 1, star: 1, n: 'Respiro dell\'Eremita', short: 'Eremita', cost: 5, toggle: 1, d: '5 SP/s: +25% velocità, schivata più lunga, stamina ×1,5' },
    { id: 3, star: 3, n: 'Lama del Vento', short: 'Lama', cost: 25, d: '25 SP: fendente a distanza che attraversa 3 nemici, non parabile' },
    { id: 5, star: 5, n: 'Passo della Montagna', short: 'Passo', cost: 30, d: '30 SP: balzo sul bersaglio anche in salita, colpo ad area' },
    { id: 7, star: 7, n: 'Cuore del Deserto', short: 'Cuore', cost: 12, toggle: 1, d: '12 SP/s: niente interruzioni, -30% danni subiti, +40% danni, niente ricarica SP' },
    { id: 10, star: 10, n: 'Rinascita dei Cipriani', short: 'Rinascita', cost: 1, d: 'Tutta la SP (piena): esplosione enorme. Spezza lo scudo di Hellistar' }
  ];
  G.COMBOS = [
    { id: 'fioritura', n: 'Fioritura', seq: 'LLLP', star: 1, inp: 'Leggero, Leggero, Leggero, Pesante', d: 'Esplosione circolare ×2,2. Ideale contro gruppi di umani.' },
    { id: 'spezza', n: 'Spezza-Guardia', seq: 'PLW', star: 3, inp: 'Pesante, Leggero, Lama del Vento', d: 'Lama ×2,5 che fa barcollare. Contro chi para.' },
    { id: 'caccia', n: 'Caccia nel Cielo', seq: 'DMP', star: 5, inp: 'Schiva, Passo della Montagna, Pesante', d: 'Schianto ×3, +30% contro mostri grandi.' },
    { id: 'ruggito', n: 'Ruggito Silenzioso', seq: 'XLL', star: 7, form: 1, inp: 'Schivata perfetta, Leggero, Leggero (con una forma attiva)', d: 'Contrattacco ×3 ad area. Contro i boss.' }
  ];

  G.QUESTS = [
    { d: 'Caccia mostri intorno alla Baracca e raggiungi Stella 2', ok: S => S.stars >= 2 },
    { d: 'Recluta il primo membro: porta un umano o una bestia sotto il 20% o parla con un cittadino', ok: S => S.members.length >= 1 },
    { d: 'Ripara le fondamenta: costruisci la Casa restaurata (Base)', ok: S => S.base >= 1 },
    { d: 'Addestra una Recluta e falle superare la Prova del Guerriero', ok: S => S.members.some(m => G.RANKS.indexOf(m.rank) >= 1) },
    { d: 'Sconfiggi il Patriarca del Fiume Azzurro (ovest) e ingloba la setta', ok: S => S.absorbed.fiume },
    { d: 'Nomina un Vice Capo e almeno 2 Tenenti', ok: S => S.members.some(m => m.rank === 'Vice Capo') && S.members.filter(m => m.rank === 'Tenente').length >= 2 },
    { d: 'Ingloba la Setta della Sabbia Dorata (est)', ok: S => S.absorbed.sabbia },
    { d: 'Ingloba la Setta del Picco Gelido (nord)', ok: S => S.absorbed.picco },
    { d: 'Raggiungi Stella 9', ok: S => S.stars >= 9 },
    { d: 'Sconfiggi Hellistar nel castello dell\'Abisso (nord-est)', ok: S => S.hellistar }
  ];
})(window.G);
