/* world.js — mondo 3D: terreno a biomi, decorazioni, strutture, costruttori dei modelli low-poly */
(function (G) {
  const T = THREE;
  const W = G.WORLD;
  let scene;

  /* ---------- rumore e altezza del terreno ---------- */
  function hash(a, b) { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
  function noise(x, z) {
    const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, s = t => t * t * (3 - 2 * t);
    const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
    return a + (b - a) * s(xf) + (c - a) * s(zf) + (a - b - c + d) * s(xf) * s(zf);
  }
  const fbm = (x, z) => noise(x, z) * 0.5 + noise(x * 2.1, z * 2.1) * 0.25 + noise(x * 4.3, z * 4.3) * 0.125;
  const sstep = (a, b, v) => { const t = G.clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  G.biomeAt = (x, z) => {
    if (Math.hypot(x - G.SECTS.abisso.x, z - G.SECTS.abisso.z) < 200) return 'abisso';
    if (z < -200) return 'montagne';
    if (x > 210) return 'deserto';
    return 'pianura';
  };
  function rawHeight(x, z) {
    let h = (fbm(x / 90 + 50, z / 90 + 50) - 0.44) * 12;
    const m = sstep(-170, -300, z);
    h += m * (14 + fbm(x / 55 + 9, z / 55 + 3) * 85);
    const d = sstep(190, 280, x) * (1 - m);
    h = h * (1 - d) + d * (2 + Math.sin(x / 17) * 2.2 + Math.sin(z / 23 + x / 41) * 2.4);
    const ab = sstep(230, 160, Math.hypot(x - G.SECTS.abisso.x, z - G.SECTS.abisso.z));
    h = h * (1 - ab) + ab * (26 + fbm(x / 30, z / 30) * 6);
    const edge = Math.max(Math.abs(x), Math.abs(z));
    h += sstep(W - 50, W + 10, edge) * 70;
    return h;
  }
  const FLAT = [];
  function siteList() {
    const L = [G.BASE, ...G.VILLAGES, ...Object.values(G.SECTS).map(s => ({ x: s.x, z: s.z, r: s.short === 'Abisso' ? 60 : 46 })), { x: G.DRAGON.x, z: G.DRAGON.z, r: 30 }];
    for (const s of G.SHRINES) if (!s.sect) L.push({ x: s.x, z: s.z, r: 6 });
    return L;
  }
  function height(x, z) {
    let h = rawHeight(x, z);
    for (const f of FLAT) { const t = sstep(f.r + 28, f.r, Math.hypot(x - f.x, z - f.z)); if (t > 0) h = h + (f.h - h) * t; }
    return h;
  }
  /* griglia di altezze: il terreno e gli oggetti usano gli stessi valori */
  const N = 200, CELL = (W * 2) / N;
  const HM = new Float32Array((N + 1) * (N + 1));
  G.groundY = (x, z) => {
    const gx = G.clamp((x + W) / CELL, 0, N - 0.001), gz = G.clamp((z + W) / CELL, 0, N - 0.001);
    const ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz;
    const a = HM[iz * (N + 1) + ix], b = HM[iz * (N + 1) + ix + 1], c = HM[(iz + 1) * (N + 1) + ix], d = HM[(iz + 1) * (N + 1) + ix + 1];
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  };
  G.zoneStar = (x, z) => {
    const b = G.biomeAt(x, z);
    if (b === 'abisso') return 9;
    return G.clamp(1 + Math.floor(Math.hypot(x - G.BASE.x, z - G.BASE.z) / 85), 1, 9);
  };

  /* ---------- collisioni (griglia spaziale) ---------- */
  const COLS = new Map(), CC = 16;
  G.addCollider = (x, z, r) => {
    const k0 = Math.floor((x - r) / CC), k1 = Math.floor((x + r) / CC), j0 = Math.floor((z - r) / CC), j1 = Math.floor((z + r) / CC);
    for (let i = k0; i <= k1; i++) for (let j = j0; j <= j1; j++) { const k = i + ',' + j; if (!COLS.has(k)) COLS.set(k, []); COLS.get(k).push({ x, z, r }); }
  };
  G.collide = (o, r) => {
    const l = COLS.get(Math.floor(o.x / CC) + ',' + Math.floor(o.z / CC)); if (!l) return;
    for (const c of l) { const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz), m = c.r + r; if (d < m && d > 0.0001) { o.x = c.x + dx / d * m; o.z = c.z + dz / d * m; } }
  };

  /* ---------- materiali condivisi ---------- */
  const MATS = {};
  G.mat = (c, o) => { const k = c + (o ? JSON.stringify(o) : ''); if (!MATS[k]) MATS[k] = new T.MeshLambertMaterial(Object.assign({ color: c }, o || {})); return MATS[k]; };
  const BOX = new T.BoxGeometry(1, 1, 1);
  G.box = (w, h, d, c, x, y, z, parent) => { const m = new T.Mesh(BOX, G.mat(c)); m.scale.set(w, h, d); m.position.set(x || 0, y || 0, z || 0); if (parent) parent.add(m); return m; };
  const CYL = new T.CylinderGeometry(1, 1, 1, 8), CONE = new T.ConeGeometry(1, 1, 8), SPH = new T.SphereGeometry(1, 10, 8);
  G.cyl = (r, h, c, x, y, z, p) => { const m = new T.Mesh(CYL, G.mat(c)); m.scale.set(r, h, r); m.position.set(x || 0, y || 0, z || 0); if (p) p.add(m); return m; };
  G.cone = (r, h, c, x, y, z, p, seg) => { const m = new T.Mesh(seg ? new T.ConeGeometry(1, 1, seg) : CONE, G.mat(c)); m.scale.set(r, h, r); m.position.set(x || 0, y || 0, z || 0); if (p) p.add(m); return m; };
  G.sph = (r, c, x, y, z, p) => { const m = new T.Mesh(SPH, G.mat(c)); m.scale.set(r, r, r); m.position.set(x || 0, y || 0, z || 0); if (p) p.add(m); return m; };
  const SHADOW = new T.CircleGeometry(1, 16).rotateX(-Math.PI / 2);
  const SHMAT = new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });
  G.shadow = (r, p) => { const m = new T.Mesh(SHADOW, SHMAT); m.scale.set(r, 1, r); m.position.y = 0.05; m.renderOrder = 1; p.add(m); return m; };

  /* ---------- scena ---------- */
  G.initWorld = () => {
    for (const s of siteList()) FLAT.push({ x: s.x, z: s.z, r: s.r, h: rawHeight(s.x, s.z) });
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) HM[j * (N + 1) + i] = height(-W + i * CELL, -W + j * CELL);

    const r = new T.WebGLRenderer({ antialias: (window.devicePixelRatio || 1) < 2, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    r.setSize(innerWidth, innerHeight);
    r.domElement.id = 'gl';
    document.body.prepend(r.domElement);
    scene = new T.Scene();
    scene.background = new T.Color(0x9cb8d6);
    scene.fog = new T.Fog(0x9cb8d6, 70, 240);
    const cam = new T.PerspectiveCamera(innerWidth < innerHeight ? 72 : 60, innerWidth / innerHeight, 0.3, 420);
    scene.add(new T.HemisphereLight(0xfff3dd, 0x4a4030, 0.8));
    const sun = new T.DirectionalLight(0xffe2b0, 0.7); sun.position.set(80, 140, 40); scene.add(sun);
    G.scene = scene; G.camera = cam; G.renderer = r;
    addEventListener('resize', () => { r.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.fov = innerWidth < innerHeight ? 72 : 60; cam.updateProjectionMatrix(); });
    buildTerrain(); buildDecor(); buildSites();
    G.mapImage = buildMapImage();
  };
  G.FOG = { pianura: 0x9cb8d6, deserto: 0xd9c49a, montagne: 0xb9c6d4, abisso: 0x5a3a44 };

  function biomeColor(x, z, h, out) {
    const b = G.biomeAt(x, z), n = fbm(x / 20, z / 20);
    let c;
    if (b === 'pianura') c = [0.30 + n * 0.1, 0.45 + n * 0.12, 0.22];
    else if (b === 'deserto') c = [0.80 + n * 0.08, 0.66 + n * 0.08, 0.40];
    else if (b === 'montagne') c = h > 52 ? [0.92, 0.94, 0.97] : [0.42 + n * 0.1, 0.41 + n * 0.1, 0.40 + n * 0.08];
    else c = [0.25 + n * 0.08, 0.17, 0.2];
    const near = Math.min(...[G.BASE, ...G.VILLAGES].map(s => Math.hypot(x - s.x, z - s.z) - s.r));
    if (near < 6 && b !== 'abisso') c = [c[0] * 0.6 + 0.45 * 0.4, c[1] * 0.6 + 0.37 * 0.4, c[2] * 0.6 + 0.25 * 0.4];
    out[0] = c[0]; out[1] = c[1]; out[2] = c[2];
  }
  function buildTerrain() {
    const g = new T.PlaneGeometry(W * 2, W * 2, N, N); g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = [0, 0, 0];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), ix = Math.round((x + W) / CELL), iz = Math.round((z + W) / CELL);
      const h = HM[iz * (N + 1) + ix]; pos.setY(i, h); biomeColor(x, z, h, c);
      col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    }
    g.setAttribute('color', new T.BufferAttribute(col, 3)); g.computeVertexNormals();
    scene.add(new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true })));
  }
  function srand(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function buildDecor() {
    const R = srand(11), d = new T.Object3D(), sites = siteList();
    const kinds = {
      tree: [[new T.CylinderGeometry(0.25, 0.35, 2.4, 6).translate(0, 1.2, 0), 0x5a3d22], [new T.ConeGeometry(1.7, 4, 7).translate(0, 3.8, 0), 0x2f5a2c]],
      pine: [[new T.CylinderGeometry(0.2, 0.3, 2, 6).translate(0, 1, 0), 0x4a3320], [new T.ConeGeometry(1.4, 5, 6).translate(0, 4, 0), 0x2c4a3a]],
      cactus: [[new T.CylinderGeometry(0.35, 0.4, 3, 7).translate(0, 1.5, 0), 0x4f7a3c], [new T.CylinderGeometry(0.22, 0.22, 1.4, 6).rotateZ(Math.PI / 2).translate(0, 1.8, 0), 0x4f7a3c]],
      rock: [[new T.DodecahedronGeometry(1.2, 0).translate(0, 0.5, 0), 0x77736c]],
      dead: [[new T.CylinderGeometry(0.15, 0.3, 3.5, 5).translate(0, 1.75, 0), 0x2a1d22], [new T.ConeGeometry(0.9, 2, 4).translate(0, 3.4, 0), 0x3a2228]]
    };
    const lists = { tree: [], pine: [], cactus: [], rock: [], dead: [] };
    for (let i = 0; i < 2600; i++) {
      const x = (R() * 2 - 1) * (W - 20), z = (R() * 2 - 1) * (W - 20);
      if (sites.some(s => Math.hypot(x - s.x, z - s.z) < s.r + 10)) continue;
      const b = G.biomeAt(x, z), v = R();
      let k = b === 'pianura' ? (v < 0.75 ? 'tree' : 'rock') : b === 'deserto' ? (v < 0.4 ? 'cactus' : v < 0.55 ? 'rock' : null) : b === 'montagne' ? (v < 0.5 ? 'pine' : 'rock') : (v < 0.5 ? 'dead' : 'rock');
      if (!k) continue;
      if (b === 'pianura' && fbm(x / 70, z / 70) < 0.42 && k === 'tree') continue;
      const s = 0.7 + R() * 0.8;
      lists[k].push({ x, z, s, r: R() * 6.28 });
      G.addCollider(x, z, k === 'rock' ? 1.1 * s : 0.5 * s);
    }
    for (const k in lists) {
      for (const [geo, c] of kinds[k]) {
        const im = new T.InstancedMesh(geo, G.mat(c), lists[k].length);
        lists[k].forEach((o, i) => { d.position.set(o.x, G.groundY(o.x, o.z) - 0.1, o.z); d.rotation.set(0, o.r, 0); d.scale.setScalar(o.s); d.updateMatrix(); im.setMatrixAt(i, d.matrix); });
        scene.add(im);
      }
    }
  }

  /* ---------- strutture ---------- */
  function wallRing(g, cx, cz, half, h, col, gateDir, towers, colTower) {
    // muro quadrato con porta sul lato gateDir (0=sud,1=nord,2=est,3=ovest)
    const sides = [[0, half, 1, 0], [0, -half, 1, 0], [half, 0, 0, 1], [-half, 0, 0, 1]];
    sides.forEach(([sx, sz, ax, az], i) => {
      const len = half * 2;
      if (i === gateDir) {
        const seg = half - 4;
        [-1, 1].forEach(sgn => {
          const ox = ax ? sgn * (4 + seg / 2) : 0, oz = az ? sgn * (4 + seg / 2) : 0;
          G.box(ax ? seg : 1.6, h, az ? seg : 1.6, col, sx + ox, h / 2, sz + oz, g);
          for (let t = 4; t <= half; t += 3) G.addCollider(cx + sx + (ax ? sgn * t : 0), cz + sz + (az ? sgn * t : 0), 1.6);
        });
      } else {
        G.box(ax ? len : 1.6, h, az ? len : 1.6, col, sx, h / 2, sz, g);
        for (let t = -half; t <= half; t += 3) G.addCollider(cx + sx + (ax ? t : 0), cz + sz + (az ? t : 0), 1.6);
      }
    });
    if (towers) for (const [tx, tz] of [[half, half], [half, -half], [-half, half], [-half, -half]]) {
      G.cyl(2.2, h + 5, colTower || col, tx, (h + 5) / 2, tz, g); G.cone(2.8, 3, 0x5a2a22, tx, h + 6.5, tz, g, 4); G.addCollider(cx + tx, cz + tz, 2.4);
    }
  }
  function banner(g, x, z, h, col) { G.cyl(0.08, h, 0x3a2a1a, x, h / 2, z, g); G.box(1.4, 2, 0.05, col, x + 0.75, h - 1.2, z, g); }
  function house(g, x, z, w, d, wall, roof, rot) {
    const h = new T.Group(); h.position.set(x, 0, z); h.rotation.y = rot || 0; g.add(h);
    G.box(w, 3, d, wall, 0, 1.5, 0, h);
    const rf = G.cone(Math.max(w, d) * 0.78, 2.4, roof, 0, 4.2, 0, h, 4); rf.rotation.y = Math.PI / 4; rf.scale.z = rf.scale.x * d / w;
    G.box(1, 1.8, 0.1, 0x2a1a10, 0, 0.9, d / 2 + 0.03, h);
    return h;
  }
  function placeGroup(g, x, z) { g.position.set(x, G.groundY(x, z), z); scene.add(g); return g; }

  G.rebuildBase = () => {
    if (G.baseGroup) scene.remove(G.baseGroup);
    const L = G.S ? G.S.base : 0, g = new T.Group(), C = G.CIPRIANI_COL, GOLD = 0xc9a03a;
    // rovine sempre presenti: pilastri spezzati della vecchia setta
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; G.cyl(0.7, 2 + (i % 3), 0x8d877c, Math.cos(a) * 26, 1, Math.sin(a) * 26, g); }
    if (L === 0) {
      G.box(5, 2.6, 4, 0x6b4a2b, 0, 1.3, 0, g); const rf = G.box(6, 0.3, 5, 0x8a7a40, 0, 2.9, 0, g); rf.rotation.z = 0.15;
      G.cyl(0.6, 0.3, 0x3a2a1a, 4, 0.15, 4, g); G.cone(0.4, 0.9, 0xe2702a, 4, 0.7, 4, g);
      banner(g, -3.5, 3, 4, C);
    }
    if (L >= 1) { house(g, 0, -4, 9, 7, 0x8a6a4a, 0x5a2a22); banner(g, -6, 2, 6, C); G.box(0.5, 2, 0.5, 0x8a6a4a, 7, 1, 6, g); G.box(1.6, 0.3, 0.3, 0x8a6a4a, 7, 1.6, 6, g); }
    if (L >= 2) { house(g, -12, 6, 6, 5, 0x9a8a72, 0x7a2420, Math.PI / 2); house(g, 12, 6, 6, 5, 0x9a8a72, 0x7a2420, -Math.PI / 2); G.box(12, 0.1, 8, 0xb8a07a, 0, 0.06, 10, g); }
    if (L >= 3) { wallRing(g, G.BASE.x, G.BASE.z, 22, 4.5, 0x8a857c, 0, true, 0x7a756c); const k = house(g, 0, -10, 12, 9, 0xa59a88, 0x2f5a52); k.scale.set(1, 1.6, 1); }
    if (L >= 4) { const p = new T.Group(); p.position.set(0, 0, -10); g.add(p); for (let i = 0; i < 3; i++) { G.box(8 - i * 2, 2.5, 8 - i * 2, 0xd8cbb4, 0, 7.5 + i * 3, 0, p); G.cone(6.5 - i * 1.6, 1.6, GOLD, 0, 9.4 + i * 3, 0, p, 4).rotation.y = Math.PI / 4; } }
    G.baseGroup = placeGroup(g, G.BASE.x, G.BASE.z);
  };
  G.castles = {};
  function buildCastle(key) {
    const s = G.SECTS[key], g = new T.Group(), big = key === 'abisso', half = big ? 34 : 24;
    const wall = big ? 0x2b1d23 : key === 'sabbia' ? 0xc2a070 : key === 'picco' ? 0xb8c0cc : 0x7f8a90;
    wallRing(g, s.x, s.z, half, big ? 8 : 5.5, wall, big ? 0 : (key === 'fiume' ? 2 : key === 'sabbia' ? 3 : 0), true);
    const keep = new T.Group(); keep.position.set(0, 0, -half * 0.45); g.add(keep);
    G.box(big ? 18 : 12, big ? 14 : 9, big ? 12 : 9, wall, 0, big ? 7 : 4.5, 0, keep);
    G.cone(big ? 13 : 9, big ? 8 : 5, big ? 0x4a0e18 : 0x5a2a22, 0, big ? 18 : 11.5, 0, keep, 4).rotation.y = Math.PI / 4;
    const flags = [];
    for (const [fx, fz] of [[-half + 3, half - 2], [half - 3, half - 2], [0, -half * 0.45 + (big ? 7 : 5)]]) { const b = new T.Group(); banner(b, 0, 0, 7, s.col); b.position.set(fx, 0, fz); g.add(b); flags.push(b.children[1]); }
    G.addCollider(s.x, s.z - half * 0.45, big ? 9 : 6.5);
    G.castles[key] = { g: placeGroup(g, s.x, s.z), flags };
  }
  G.recolorCastle = key => { const c = G.castles[key]; if (c) c.flags.forEach(f => f.material = G.mat(G.CIPRIANI_COL)); };
  function buildVillage(v) {
    const g = new T.Group(), R = srand(v.x * 7 + v.z);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + R(), d = 12 + R() * 8; const x = Math.cos(a) * d, z = Math.sin(a) * d; house(g, x, z, 5 + R() * 2, 4 + R() * 2, 0xa88c66, i % 2 ? 0x7a3a2a : 0x5a4a3a, -a + Math.PI / 2); G.addCollider(v.x + x, v.z + z, 3.2); }
    G.cyl(1.1, 1, 0x7a756c, 0, 0.5, 0, g); G.addCollider(v.x, v.z, 1.3);
    placeGroup(g, v.x, v.z);
  }
  G.shrineMeshes = [];
  function buildShrine(sh) {
    const g = new T.Group();
    G.box(2.4, 0.6, 2.4, 0x6a655c, 0, 0.3, 0, g); G.box(1, 3.2, 1, 0x8d877c, 0, 2.2, 0, g);
    const orb = new T.Mesh(new T.OctahedronGeometry(0.6), new T.MeshBasicMaterial({ color: 0xe2b54a }));
    orb.position.y = 4.6; g.add(orb);
    const glow = new T.Mesh(new T.CylinderGeometry(0.5, 0.9, 30, 8, 1, true), new T.MeshBasicMaterial({ color: 0xe2b54a, transparent: true, opacity: 0.18, depthWrite: false }));
    glow.position.y = 15; g.add(glow);
    placeGroup(g, sh.x, sh.z); g.visible = false;
    G.addCollider(sh.x, sh.z, 1.4);
    G.shrineMeshes.push({ sh, g, orb, glow });
  }
  function buildSites() {
    G.rebuildBase();
    Object.keys(G.SECTS).forEach(buildCastle);
    G.VILLAGES.forEach(buildVillage);
    G.SHRINES.forEach(buildShrine);
    const lair = new T.Group(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; G.cone(3 + (i % 3), 8 + (i % 4) * 2, 0x3a3236, Math.cos(a) * 28, 3, Math.sin(a) * 28, lair, 5); }
    placeGroup(lair, G.DRAGON.x, G.DRAGON.z);
  }
  function buildMapImage() {
    const S = 220, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), col = [0, 0, 0];
    const img = x.createImageData(S, S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const wx = -W + (i + 0.5) / S * W * 2, wz = -W + (j + 0.5) / S * W * 2; biomeColor(wx, wz, G.groundY(wx, wz), col);
      const k = (j * S + i) * 4; img.data[k] = col[0] * 255; img.data[k + 1] = col[1] * 255; img.data[k + 2] = col[2] * 255; img.data[k + 3] = 255;
    }
    x.putImageData(img, 0, 0); return c;
  }

  /* ---------- modelli dei personaggi (tutti guardano verso +z) ---------- */
  G.makeHumanoid = o => {
    const root = new T.Group(), body = new T.Group(); root.add(body);
    const s = o.scale || 1, wide = o.wide || 1; body.scale.set(s * wide, s, s);
    const robe = o.body, trim = o.trim || 0x2a2a2a, skin = 0xe3c5a0;
    const legL = new T.Group(), legR = new T.Group(); legL.position.set(-0.15, 0.85, 0); legR.position.set(0.15, 0.85, 0);
    G.box(0.22, 0.85, 0.24, 0x2c2620, 0, -0.42, 0, legL); G.box(0.22, 0.85, 0.24, 0x2c2620, 0, -0.42, 0, legR);
    body.add(legL, legR);
    G.box(0.62, 0.75, 0.34, robe, 0, 1.2, 0, body);
    G.box(0.64, 0.12, 0.36, trim, 0, 0.92, 0, body);
    G.box(0.7, 0.5, 0.38, robe, 0, 0.72, 0, body);
    const head = new T.Group(); head.position.set(0, 1.78, 0); body.add(head);
    G.box(0.38, 0.4, 0.36, skin, 0, 0, 0, head);
    G.box(0.42, 0.14, 0.4, o.hair || 0x1a1410, 0, 0.22, -0.01, head);
    G.box(0.42, 0.3, 0.12, o.hair || 0x1a1410, 0, 0.05, -0.17, head);
    if (o.topknot !== false) G.box(0.14, 0.14, 0.14, o.hair || 0x1a1410, 0, 0.32, -0.1, head);
    G.box(0.07, 0.06, 0.02, o.eyes || 0x3a2a20, -0.09, 0.03, 0.185, head); G.box(0.07, 0.06, 0.02, o.eyes || 0x3a2a20, 0.09, 0.03, 0.185, head);
    const armL = new T.Group(), armR = new T.Group(); armL.position.set(-0.4, 1.52, 0); armR.position.set(0.4, 1.52, 0);
    G.box(0.18, 0.66, 0.2, robe, 0, -0.32, 0, armL); G.box(0.18, 0.66, 0.2, robe, 0, -0.32, 0, armR);
    body.add(armL, armR);
    let sword = null;
    if (o.weapon !== false) {
      sword = new T.Group(); sword.position.set(0, -0.62, 0.05); armR.add(sword);
      G.box(0.05, 0.05, 0.28, 0x3a2a1a, 0, 0, 0.0, sword);
      G.box(0.22, 0.05, 0.05, 0xb08a3a, 0, 0, 0.16, sword);
      sword.blade = G.box(0.06, 0.03, 1.1, o.blade || 0xd9dde4, 0, 0, 0.72, sword);
    }
    G.shadow(0.55 * s, root);
    return { root, body, legL, legR, armL, armR, head, sword, type: 'human' };
  };
  G.makeBeast = (def, s) => {
    const root = new T.Group(), body = new T.Group(); root.add(body); body.scale.setScalar(s);
    const c = def.col, dark = new T.Color(c).multiplyScalar(0.6).getHex(), legs = [];
    let head = null, tail = null, wings = null;
    if (def.shape === 'quad' || def.shape === 'dragon') {
      G.box(0.7, 0.62, 1.4, c, 0, 0.85, 0, body);
      head = new T.Group(); head.position.set(0, 1.05, 0.85); body.add(head);
      G.box(0.5, 0.45, 0.5, c, 0, 0, 0.1, head); G.box(0.3, 0.22, 0.3, dark, 0, -0.08, 0.42, head);
      G.box(0.07, 0.07, 0.02, 0xffdf6b, -0.13, 0.08, 0.36, head); G.box(0.07, 0.07, 0.02, 0xffdf6b, 0.13, 0.08, 0.36, head);
      G.box(0.12, 0.18, 0.08, dark, -0.17, 0.3, 0, head); G.box(0.12, 0.18, 0.08, dark, 0.17, 0.3, 0, head);
      for (const [lx, lz] of [[-0.25, 0.5], [0.25, 0.5], [-0.25, -0.5], [0.25, -0.5]]) { const l = new T.Group(); l.position.set(lx, 0.6, lz); G.box(0.18, 0.62, 0.2, dark, 0, -0.3, 0, l); body.add(l); legs.push(l); }
      tail = new T.Group(); tail.position.set(0, 1, -0.7); G.box(0.12, 0.12, 0.6, dark, 0, 0, -0.3, tail); body.add(tail);
      if (def.shape === 'dragon') {
        head.position.set(0, 1.5, 1.0); G.box(0.3, 0.3, 0.6, c, 0, -0.3, -0.35, head);
        G.cone(0.08, 0.5, 0xe8e0d0, -0.15, 0.4, -0.1, head); G.cone(0.08, 0.5, 0xe8e0d0, 0.15, 0.4, -0.1, head);
        wings = [new T.Group(), new T.Group()];
        wings.forEach((w, i) => { w.position.set(i ? 0.35 : -0.35, 1.2, 0.1); G.box(1.6, 0.05, 1.1, dark, i ? 0.8 : -0.8, 0, 0, w); body.add(w); });
      }
    } else if (def.shape === 'scorpion') {
      G.box(1.0, 0.36, 1.2, c, 0, 0.5, 0, body);
      head = new T.Group(); head.position.set(0, 0.55, 0.7); body.add(head);
      for (const sx of [-1, 1]) { G.box(0.16, 0.16, 0.6, dark, sx * 0.4, 0, 0.3, head); G.box(0.3, 0.2, 0.3, dark, sx * 0.45, 0, 0.7, head); }
      tail = new T.Group(); tail.position.set(0, 0.6, -0.6); body.add(tail);
      let p = tail; for (let i = 0; i < 4; i++) { const seg = new T.Group(); seg.position.set(0, i ? 0.32 : 0, i ? -0.1 : 0); seg.rotation.x = -0.55; G.box(0.2, 0.34, 0.2, c, 0, 0.17, 0, seg); p.add(seg); p = seg; }
      G.cone(0.1, 0.35, 0x2a1a10, 0, 0.45, 0.1, p).rotation.x = 1.2;
      for (let i = 0; i < 6; i++) { const l = new T.Group(); l.position.set(i % 2 ? 0.5 : -0.5, 0.45, -0.35 + Math.floor(i / 2) * 0.35); const b = G.box(0.45, 0.07, 0.07, dark, i % 2 ? 0.2 : -0.2, -0.12, 0, l); b.rotation.z = i % 2 ? -0.5 : 0.5; body.add(l); legs.push(l); }
    } else if (def.shape === 'worm') {
      for (let i = 0; i < 6; i++) { const r = 0.55 - i * 0.06; const sg = G.sph(r, i % 2 ? c : dark, 0, r, -i * 0.75, body); legs.push(sg); }
      head = new T.Group(); head.position.set(0, 0.6, 0.45); body.add(head);
      G.cone(0.12, 0.5, 0xe8e0d0, -0.2, 0, 0.2, head).rotation.x = 1.4; G.cone(0.12, 0.5, 0xe8e0d0, 0.2, 0, 0.2, head).rotation.x = 1.4;
    }
    G.shadow(0.9 * s, root);
    return { root, body, legs, head, tail, wings, type: def.shape };
  };

  /* ---------- effetti ---------- */
  G.effects = [];
  const RING = new T.RingGeometry(0.85, 1, 32).rotateX(-Math.PI / 2);
  G.fxRing = (x, z, r, color, life, grow) => {
    const m = new T.Mesh(RING, new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, side: T.DoubleSide }));
    m.position.set(x, G.groundY(x, z) + 0.15, z); m.scale.setScalar(grow ? 0.2 : r); scene.add(m);
    G.effects.push({ m, life, max: life, r, grow }); return m;
  };
  G.fxSlash = (x, y, z, ang, color, big) => {
    const mat = new T.MeshBasicMaterial({ color: color || 0xffffff, transparent: true, opacity: 0.85, depthWrite: false });
    const g = new T.Group(), t = new T.Mesh(new T.TorusGeometry(big ? 2.4 : 1.8, 0.07, 4, 16, Math.PI * 0.9), mat);
    t.rotation.x = Math.PI / 2; g.add(t); g.position.set(x, y + 1.1, z); g.rotation.y = ang; scene.add(g);
    G.effects.push({ m: g, mat, life: 0.18, max: 0.18, geo: t.geometry });
  };
  G.fxBurst = (x, z, r, color) => {
    const m = new T.Mesh(SPH, new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false }));
    m.position.set(x, G.groundY(x, z) + 1, z); m.scale.setScalar(0.5); scene.add(m);
    G.effects.push({ m, life: 0.5, max: 0.5, r, grow: 1, sphere: 1 });
  };
  G.fxCone = (x, z, ang, len, color, life) => {
    const g = new T.CircleGeometry(len, 16, -Math.PI / 6, Math.PI / 3).rotateX(-Math.PI / 2);
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, side: T.DoubleSide }));
    m.position.set(x, G.groundY(x, z) + 0.2, z); m.rotation.y = ang - Math.PI / 2; scene.add(m);
    G.effects.push({ m, life, max: life, geo: g }); return m;
  };
  G.updateEffects = dt => {
    for (const e of [...G.effects]) {
      e.life -= dt; const k = Math.max(0, e.life / e.max), mat = e.mat || e.m.material;
      mat.opacity = (e.sphere ? 0.45 : 0.8) * k;
      if (e.grow) e.m.scale.setScalar(0.2 + (e.r - 0.2) * (1 - k));
      if (e.life <= 0) { scene.remove(e.m); mat.dispose(); if (e.geo) e.geo.dispose(); G.effects.splice(G.effects.indexOf(e), 1); }
    }
  };
})(window.G);
