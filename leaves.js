/*!
 * leaves.js — pixel-art wind-blown foliage forming distinct trees
 * Self-contained IIFE. No dependencies. Pauses when tab is hidden.
 *
 * Tree-level volume shading:
 *   Leaves are placed in circular canopy clusters. Each leaf is assigned
 *   a brightness palette based on its position relative to the light source
 *   (upper-right). Upper-right leaves get the bright palette, lower-left get
 *   the shadow palette — making each canopy read as a lit sphere.
 *
 *   Within each leaf sprite, s/b/h pixels add per-leaf micro-shading on top
 *   of the canopy-level tonal variation.
 */
(function () {
  'use strict';

  const cfg = Object.assign({
    fps:         12,
    scale:       1,
    windAmp:     2,
    windSpeed:   0.3,
    treeSpacing: 120,  // px center-to-center between trees
    canopyR:     72,   // px radius of a standard canopy
    density:     80,   // leaves at standard canopy radius
  }, window.LEAVES_CONFIG);

  const S        = cfg.scale;
  const FRAME_MS = 1000 / cfg.fps;

  // ── Palettes: 5 depth zones × 3 sprite roles ─────────────────────────────
  // Zone 0 = far background (top of screen), zone 4 = foreground (bottom).
  // Within each tree, the leaf's canopy-light position offsets ±1 from the
  // tree's depth zone, so every canopy still reads as a lit sphere AND
  // background trees are distinctly darker than foreground ones.
  // [shadow-pixel, base-pixel, highlight-pixel] per zone

  const PALETTES = [
    ['#020501', '#080e04', '#122408'],   // 0: far back — very dark
    ['#030702', '#0c1c06', '#20440c'],   // 1: back
    ['#050c03', '#163508', '#4a8a12'],   // 2: mid
    ['#070f04', '#286014', '#8cd428'],   // 3: front
    ['#0b1606', '#388020', '#a4ec30'],   // 4: far front — very bright
    ['#1a1a04', '#6e7c0e', '#a0a81a'],   // 5: sunlit peak — warm yellow-green
  ];

  // ── Sprites ───────────────────────────────────────────────────────────────
  // Defined as ASCII-art rows. One char = one screen pixel (scale=1).
  // h = highlight (upper-right edge), b = base fill, s = shadow (lower-left)
  // Parsed into coordinate arrays at init time.

  function parseSpr(rows) {
    const out = { s: [], b: [], h: [] };
    for (let y = 0; y < rows.length; y++)
      for (let x = 0; x < rows[y].length; x++) {
        const c = rows[y][x];
        if (c === 's' || c === 'b' || c === 'h') out[c].push([x, y]);
      }
    return out;
  }

  const SPRITES = [

    // 1: Round cluster (16 × 11)
    parseSpr([
      '.......hhhhh....',
      '.....hhbbbbbhh..',
      '....hbbbbbbbbh..',
      '...sbbbbbbbbbhh.',
      '..ssbbbbbbbbbbb.',
      '..ssbbbbbbbbbbbb',
      '..sssbbbbbbbbbb.',
      '...sssbbbbbbbb..',
      '....sssbbbbbb...',
      '.....sssbbb.....',
      '......sss.......',
    ]),

    // 2: Wide mound (20 × 9)
    parseSpr([
      '.........hhhhhhh....',
      '.......hhbbbbbbhh...',
      '.....hhbbbbbbbbbhh..',
      '....sbbbbbbbbbbbbbh.',
      '...ssbbbbbbbbbbbbbbb',
      '..sssbbbbbbbbbbbbbbb',
      '...sssbbbbbbbbbbbbb.',
      '....ssssbbbbbbbbb...',
      '.....sssssss........',
    ]),

    // 3: Tall oval (10 × 15)
    parseSpr([
      '....hhhh..',
      '...hbbbhh.',
      '..hbbbbbh.',
      '.sbbbbbbhh',
      '.sbbbbbbbb',
      'ssbbbbbbbb',
      'ssbbbbbbb.',
      '.ssbbbbbbb',
      '..ssbbbbbb',
      '..sssbbbb.',
      '...sssbbb.',
      '....ssbb..',
      '.....sbb..',
      '......ss..',
      '.......s..',
    ]),

    // 4: Medium oval (14 × 12)
    parseSpr([
      '......hhhh....',
      '....hhbbbbhh..',
      '...hbbbbbbbbh.',
      '..sbbbbbbbbbbh',
      '.ssbbbbbbbbbbb',
      '.ssbbbbbbbbbb.',
      '.ssbbbbbbbbbb.',
      '.sssbbbbbbbb..',
      '..sssbbbbbbb..',
      '...sssbbbbbb..',
      '....ssssbbbb..',
      '.....sssss....',
    ]),

    // 5: Small dome (11 × 8)
    parseSpr([
      '....hhhh...',
      '..hhbbbbbh.',
      '.sbbbbbbbbh',
      'ssbbbbbbbbb',
      'ssbbbbbbbbb',
      '.sssbbbbbbb',
      '..ssssbbbb.',
      '...ssssss..',
    ]),

  ];

  const ROLES = ['s', 'b'];
  // Pre-render every (paletteIdx × spriteIdx) combo into a tiny OffscreenCanvas.
  // One drawImage per leaf replaces ~100 fillRect calls — ~100× fewer draw ops.
  function buildSpriteCache() {
    const cache = [];
    for (let p = 0; p < PALETTES.length; p++) {
      const row = [];
      for (let si = 0; si < SPRITES.length; si++) {
        const sprite = SPRITES[si];
        let maxX = 0, maxY = 0;
        for (const role of ROLES) {
          for (const [x, y] of sprite[role]) {
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
        const oc  = new OffscreenCanvas((maxX + 1) * S, (maxY + 1) * S);
        const oc2 = oc.getContext('2d');
        for (let r = 0; r < ROLES.length; r++) {
          oc2.fillStyle = PALETTES[p][r];
          for (const [x, y] of sprite[ROLES[r]]) {
            oc2.fillRect(x * S, y * S, S, S);
          }
        }
        row.push(oc);
      }
      cache.push(row);
    }
    return cache;
  }

  const spriteCache = buildSpriteCache();

  // ── Canvas ────────────────────────────────────────────────────────────────

  const canvas = document.createElement('canvas');
  canvas.style.cssText = [
    'position:fixed','top:0','left:0',
    'width:100%','height:100%',
    'pointer-events:none',
    'z-index:0',
    'opacity:0.45',
    'filter:hue-rotate(41deg)',
  ].join(';');
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  let W, H, leaves;

  // ── Tree-structured leaf placement ────────────────────────────────────────

  function buildLeaves() {
    const sp     = cfg.treeSpacing;
    const margin = sp * 2;
    const raw    = [];

    for (let ty = -margin; ty < H + margin; ty += sp) {
      for (let tx = -margin; tx < W + margin; tx += sp) {
        // Randomise tree centre within its grid cell
        const cx = tx + (Math.random() - 0.5) * sp * 0.5;
        const cy = ty + (Math.random() - 0.5) * sp * 0.35;
        const r  = cfg.canopyR * (0.65 + Math.random() * 0.7);

        // Tree-level wind phase: nearby trees share a phase bucket so wind
        // rolls through the canopy as a coherent wave rather than random noise
        const treePhase =
          (Math.round(cx / sp) * 0.41 +
           Math.round(cy / sp) * 0.23) % (Math.PI * 2);

        const count = Math.round(cfg.density * (r / cfg.canopyR) ** 2);

        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const dist  = Math.sqrt(Math.random()) * r; // sqrt = uniform disk
          const lx    = cx + Math.cos(angle) * dist;
          const ly    = cy + Math.sin(angle) * dist;

          // Project leaf onto light axis (upper-right = +1, lower-left = -1)
          const nx       = (lx - cx) / r; // positive → right
          const ny       = (ly - cy) / r; // positive → down (screen coords)
          const lightVal = nx * 0.6 - ny * 0.8;

          // Depth 0..4: trees lower on screen are in the foreground (brighter)
          const rawDepth  = (cy + margin) / (H + 2 * margin);
          const baseDepth = Math.max(0, Math.min(4, Math.round(rawDepth * 4)));
          const lightOff  = lightVal > 0.2 ? 1 : lightVal < -0.2 ? -1 : 0;
          // Sparse sunlit-peak leaves: warm yellow at the very top of canopy
          const paletteIdx = (lightVal > 0.45 && Math.random() < 0.2)
            ? 5
            : Math.max(0, Math.min(4, baseDepth + lightOff));

          raw.push({
            bx: lx, by: ly,
            phase:      treePhase + (Math.random() - 0.5) * 0.4,
            spriteIdx:  Math.floor(Math.random() * SPRITES.length),
            paletteIdx,
          });
        }
      }
    }

    leaves = raw;
  }

  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
    buildLeaves();
  }

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 200);
  });
  resize();

  // ── Render ────────────────────────────────────────────────────────────────

  function drawFrame() {
    const breezeFrontX = (elapsed * 0.2 * W) % (W * 1.6) - W * 0.3;
    const gust         = Math.max(0, Math.sin(elapsed * 0.07)) *
                         Math.max(0, Math.sin(elapsed * 0.11 + 1.1));
    const gustFrontX   = (elapsed * cfg.windSpeed * W) % (W * 1.8) - W * 0.4;

    ctx.clearRect(0, 0, W, H);

    for (const l of leaves) {
      const breezeDist = (l.bx - breezeFrontX) / (W * 0.45);
      const breezeBell = Math.exp(-(breezeDist * breezeDist) * 2);

      const gustDist = (l.bx - gustFrontX) / (W * 0.35);
      const gustBell = Math.exp(-(gustDist * gustDist) * 3);
      const gustAmp  = cfg.windAmp * 7.5 * gustBell * gust;

      const amp = 2.1 * breezeBell + gustAmp;
      const dx  = Math.round(Math.sin(elapsed * 2.1 + l.phase) * amp);
      const dy  = Math.round(Math.sin(elapsed * 1.4 + l.phase + 0.8) * amp * 0.25);

      const ox     = Math.round(l.bx) + dx;
      const oy     = Math.round(l.by) + dy;
      const bitmap = spriteCache[l.paletteIdx][l.spriteIdx];

      if (ox + bitmap.width >= 0 && ox <= W && oy + bitmap.height >= 0 && oy <= H) {
        ctx.drawImage(bitmap, ox, oy);
      }
    }
  }

  // ── Animation loop ────────────────────────────────────────────────────────

  let raf, lastTime = 0, elapsed = 0;

  function tick(now) {
    raf = requestAnimationFrame(tick);
    const dt = now - lastTime;
    if (dt < FRAME_MS) return;
    lastTime = now;
    elapsed += dt / 1000;
    drawFrame();
  }

  drawFrame();

  let running = false;

  function start() {
    if (running) return;
    running = true;
    lastTime = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function stop() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf);
  }

  document.addEventListener('visibilitychange', () => {
    if (!running) return;
    if (document.hidden) {
      cancelAnimationFrame(raf);
    } else {
      lastTime = performance.now();
      raf = requestAnimationFrame(tick);
    }
  });

  window.Leaves = {
    start,
    stop,
    toggle() { running ? stop() : start(); return running; },
  };

  start();

}());
