// ─── State ────────────────────────────────────────────────────────────────────

let params = {
  text:       'owl',
  thickness:   38,
  contrast:    0.55,   // chisel-pen calligraphic effect
  taper:       0.55,
  spray:       14,
  variation:   0.35,
  jitter:      0.40,   // high-frequency hand-wobble
  drips:       0.30,
  arcs:        0.50,
  slant:       0.22,   // italic skew
  flow:        0.28,
  connect:     0.55,   // letter-connection strength
  seed:        42,
  resolution:  60,
  mode:        'spray',
};

const PEN_ANGLE = Math.PI / 4.2; // ~43°, classic italic angle
let renderBaseY = 0;

// ─── p5 setup ────────────────────────────────────────────────────────────────

function setup() {
  const wrap = document.getElementById('canvas-wrap');
  const cnv  = createCanvas(wrap.offsetWidth, wrap.offsetHeight);
  cnv.parent('canvas-wrap');
  noLoop();
  noiseSeed(params.seed);
  randomSeed(params.seed);
  setupControls();
  redraw();
}

function draw() {
  renderAll();
}

window.addEventListener('resize', () => {
  const wrap = document.getElementById('canvas-wrap');
  resizeCanvas(wrap.offsetWidth, wrap.offsetHeight);
  redraw();
});

// ─── Controls ─────────────────────────────────────────────────────────────────

function setupControls() {
  const bind = (id, key, isFloat) => {
    const el  = document.getElementById(id);
    const val = document.getElementById(id + '-val');
    if (!el) return;
    el.value = params[key];
    if (val) val.textContent = isFloat ? Number(params[key]).toFixed(2) : params[key];
    el.addEventListener('input', () => {
      params[key] = isFloat ? parseFloat(el.value) : parseInt(el.value);
      if (val) val.textContent = isFloat ? parseFloat(el.value).toFixed(2) : el.value;
      if (key === 'seed') { noiseSeed(params.seed); randomSeed(params.seed); }
      redraw();
    });
  };

  bind('thickness', 'thickness', false);
  bind('contrast',  'contrast',  true);
  bind('taper',     'taper',     true);
  bind('spray',     'spray',     false);
  bind('variation', 'variation', true);
  bind('jitter',    'jitter',    true);
  bind('drips',     'drips',     true);
  bind('arcs',      'arcs',      true);
  bind('slant',     'slant',     true);
  bind('flow',      'flow',      true);
  bind('connect',   'connect',   true);
  bind('seed',      'seed',      false);

  const modeEl = document.getElementById('mode');
  if (modeEl) modeEl.addEventListener('change', e => {
    params.mode = e.target.value;
    redraw();
  });

  const txt = document.getElementById('text-input');
  if (txt) {
    txt.value = params.text;
    txt.addEventListener('input', () => {
      params.text = txt.value || ' ';
      redraw();
    });
  }

  const exp = document.getElementById('export-btn');
  if (exp) exp.addEventListener('click', () => {
    saveCanvas('owl_' + Date.now(), 'png');
  });
}

// ─── Math helpers ─────────────────────────────────────────────────────────────

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function bezPt(p0, cp1, cp2, p1, t) {
  const m = 1 - t;
  return [
    m*m*m*p0[0] + 3*m*m*t*cp1[0] + 3*m*t*t*cp2[0] + t*t*t*p1[0],
    m*m*m*p0[1] + 3*m*m*t*cp1[1] + 3*m*t*t*cp2[1] + t*t*t*p1[1],
  ];
}

function bezTan(p0, cp1, cp2, p1, t) {
  const m = 1 - t;
  return [
    3*(m*m*(cp1[0]-p0[0]) + 2*m*t*(cp2[0]-cp1[0]) + t*t*(p1[0]-cp2[0])),
    3*(m*m*(cp1[1]-p0[1]) + 2*m*t*(cp2[1]-cp1[1]) + t*t*(p1[1]-cp2[1])),
  ];
}

// Calligraphic chisel-pen width factor based on tangent angle
function penWidthFactor(tx, ty) {
  if (params.contrast <= 0.001) return 1;
  const ang = Math.atan2(ty, tx);
  const diff = ang - PEN_ANGLE;
  const cFactor = Math.abs(Math.sin(diff));            // [0..1]
  const floor = 0.16;
  const minF = 1 - params.contrast * (1 - floor);      // 1 → floor
  return minF + (1 - minF) * cFactor;
}

// ─── Polygon computation ──────────────────────────────────────────────────────

function computePolygon(stroke, ox, oy, scale, widthPx) {
  const { p0, cp1, cp2, p1, ts, te, w } = stroke;
  const N         = params.resolution;
  const baseW     = widthPx * (w || 1);
  const taperPow  = 0.3 + params.taper * 3.5;
  const noiseAmt  = params.variation;
  const jitAmt    = params.jitter;
  const noiseOff  = params.seed * 0.013 + ox * 0.0005 + oy * 0.0005;
  const slant     = params.slant;
  const baseY     = renderBaseY;

  const leftPts  = [];
  const rightPts = [];

  for (let i = 0; i <= N; i++) {
    const t   = i / N;
    const pt  = bezPt(p0, cp1, cp2, p1, t);
    const tan = bezTan(p0, cp1, cp2, p1, t);

    const len = Math.sqrt(tan[0]*tan[0] + tan[1]*tan[1]) || 1e-5;
    const nx  = -tan[1] / len;
    const ny  =  tan[0] / len;

    // Calligraphic pen-angle width
    let wt = baseW * penWidthFactor(tan[0], tan[1]);

    // Taper
    if (ts) wt *= Math.pow(smoothstep(0, 0.28, t),   taperPow);
    if (te) wt *= Math.pow(smoothstep(0, 0.28, 1-t), taperPow);

    // Low-frequency width noise
    const lv = noise(t * 4 + noiseOff, pt[0] * 0.7 + params.seed * 0.1, pt[1] * 0.7);
    wt *= 1 - noiseAmt * 0.55 + noiseAmt * lv;

    // High-frequency width jitter
    const hv = noise(t * 22 + noiseOff * 3, pt[0] * 2.5, pt[1] * 2.5);
    wt *= 1 - jitAmt * 0.35 + jitAmt * hv * 0.7;

    wt = Math.max(wt, 0.6);

    // Position noise (low-frequency wander + high-frequency jitter)
    const pnxL = (noise(t * 3 + noiseOff + 50, pt[0] * 0.4) - 0.5) * noiseAmt * widthPx * 0.20;
    const pnyL = (noise(t * 3 + noiseOff + 70, pt[1] * 0.4) - 0.5) * noiseAmt * widthPx * 0.20;
    const pnxH = (noise(t * 28 + noiseOff + 130, pt[0] * 3) - 0.5) * jitAmt * widthPx * 0.18;
    const pnyH = (noise(t * 28 + noiseOff + 170, pt[1] * 3) - 0.5) * jitAmt * widthPx * 0.18;

    let px = ox + pt[0] * scale + pnxL + pnxH;
    let py = oy + pt[1] * scale + pnyL + pnyH;

    // Italic slant (skew x by y-distance from baseline)
    px -= (py - baseY) * slant;

    leftPts.push( [px + nx * wt * 0.5, py + ny * wt * 0.5]);
    rightPts.push([px - nx * wt * 0.5, py - ny * wt * 0.5]);
  }

  return { leftPts, rightPts };
}

function drawPolygon(leftPts, rightPts) {
  beginShape();
  for (const p of leftPts)  vertex(p[0], p[1]);
  for (let i = rightPts.length - 1; i >= 0; i--) vertex(rightPts[i][0], rightPts[i][1]);
  endShape(CLOSE);
}

// ─── Layout ───────────────────────────────────────────────────────────────────

function layoutText(text) {
  const chars = text.toLowerCase().split('');

  let totalAdv = 0;
  for (const c of chars) {
    totalAdv += LETTERS[c] ? LETTERS[c].advance : 0.45;
  }
  // Letters tighten when connected
  const tightenFactor = 1 - params.connect * 0.18;
  totalAdv *= tightenFactor;

  const marginX  = width * 0.08;
  const availW   = width - marginX * 2;
  const rawScale = availW / Math.max(totalAdv, 0.1);
  const scale    = Math.min(rawScale, height * 0.55);

  const baseY = height * 0.52;
  renderBaseY = baseY;

  const positions = [];
  let curX = (width - totalAdv * scale) / 2;

  chars.forEach((c, i) => {
    const def = LETTERS[c];
    if (!def) { curX += 0.45 * scale * tightenFactor; return; }

    const flowY = Math.sin(i * 0.85 + params.seed * 0.07) * params.flow * scale * 0.25;
    positions.push({ c, def, x: curX, y: baseY + flowY, scale });
    curX += def.advance * scale * tightenFactor;
  });

  return positions;
}

// ─── Gather strokes (letters + connections + flourishes) ──────────────────────

function gatherStrokes(positions) {
  const all = [];

  // Per-letter strokes
  for (const { def, x, y, scale } of positions) {
    for (const s of def.strokes) {
      all.push({ stroke: s, ox: x, oy: y, scale });
    }
  }

  if (params.connect <= 0.01) return all;

  // Connections between consecutive letters
  for (let i = 0; i < positions.length - 1; i++) {
    const a = positions[i];
    const b = positions[i + 1];
    if (!a.def.strokes.length || !b.def.strokes.length) continue;

    const exit  = a.def.connectionOut || [a.def.advance, 0.98];
    const entry = b.def.connectionIn  || [0, 0.98];

    const exitPx  = [a.x + exit[0]  * a.scale, a.y + exit[1]  * a.scale];
    const entryPx = [b.x + entry[0] * b.scale, b.y + entry[1] * b.scale];

    const dx = entryPx[0] - exitPx[0];
    const dy = entryPx[1] - exitPx[1];
    const sag = a.scale * 0.18 * params.connect;

    // Bézier dipping below baseline between letters
    const cp1 = [exitPx[0]  + dx * 0.30, exitPx[1]  + sag];
    const cp2 = [entryPx[0] - dx * 0.30, entryPx[1] + sag];

    all.push({
      stroke: {
        p0: exitPx, cp1, cp2, p1: entryPx,
        ts: false, te: false, w: 0.6 + params.connect * 0.35
      },
      ox: 0, oy: 0, scale: 1
    });
  }

  // Entry flourish before first letter
  if (positions.length > 0 && params.connect > 0.4) {
    const f = positions[0];
    const entry = f.def.connectionIn || [0, 0.98];
    const entryPx = [f.x + entry[0] * f.scale, f.y + entry[1] * f.scale];
    const startX = entryPx[0] - f.scale * 0.7;
    const startY = entryPx[1] + f.scale * 0.25;
    all.push({
      stroke: {
        p0: [startX, startY],
        cp1: [startX + f.scale * 0.2, startY + f.scale * 0.15],
        cp2: [entryPx[0] - f.scale * 0.3, entryPx[1] + f.scale * 0.05],
        p1: entryPx,
        ts: true, te: false, w: 0.55
      },
      ox: 0, oy: 0, scale: 1
    });
  }

  // Exit flourish after last letter
  if (positions.length > 0 && params.connect > 0.4) {
    const l = positions[positions.length - 1];
    const exit = l.def.connectionOut || [l.def.advance, 0.98];
    const exitPx = [l.x + exit[0] * l.scale, l.y + exit[1] * l.scale];
    const endX = exitPx[0] + l.scale * 0.9;
    const endY = exitPx[1] - l.scale * 0.15;
    all.push({
      stroke: {
        p0: exitPx,
        cp1: [exitPx[0] + l.scale * 0.3, exitPx[1] + l.scale * 0.15],
        cp2: [endX - l.scale * 0.15, endY - l.scale * 0.1],
        p1: [endX, endY],
        ts: false, te: true, w: 0.6
      },
      ox: 0, oy: 0, scale: 1
    });
  }

  return all;
}

// ─── Draw helpers ─────────────────────────────────────────────────────────────

function drawAllStrokes(all, widthPx) {
  for (const { stroke, ox, oy, scale } of all) {
    const { leftPts, rightPts } = computePolygon(stroke, ox, oy, scale, widthPx);
    drawPolygon(leftPts, rightPts);
  }
}

// ─── Sweeping arcs ────────────────────────────────────────────────────────────

function drawSweepArcs(positions, widthPx) {
  if (!positions.length) return;

  const cx = positions.reduce((s, p) => s + p.x, 0) / positions.length;
  const cy = positions[0].y;

  const numArcs = Math.ceil(params.arcs * 7);
  const ctx     = drawingContext;

  for (let i = 0; i < numArcs; i++) {
    randomSeed(params.seed * 137 + i * 59);

    const radius   = random(width * 0.25, width * 0.75);
    const ang      = random(TWO_PI);
    const arcLen   = random(PI * 0.5, PI * 1.6);
    const arcCx    = cx + cos(ang) * random(20, 140);
    const arcCy    = cy + sin(ang) * random(30, 140);
    const arcW     = random(2, 14) * (widthPx / 40);
    const alpha    = random(80, 180);
    const blurAmt  = random(0, params.spray * 0.8);
    const startAng = random(TWO_PI);

    ctx.filter      = blurAmt > 1 ? `blur(${blurAmt.toFixed(1)}px)` : 'none';
    ctx.globalAlpha = alpha / 255;
    drawArcStroke(arcCx, arcCy, radius, startAng, startAng + arcLen, arcW);
  }

  ctx.filter = 'none';
  ctx.globalAlpha = 1;
  randomSeed(params.seed);
}

function drawArcStroke(cx, cy, r, a0, a1, strokeW) {
  const N = 80;
  const taperPow = 0.3 + params.taper * 2;
  const leftPts = [];
  const rightPts = [];

  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const ang = a0 + (a1 - a0) * t;
    const px = cx + cos(ang) * r;
    const py = cy + sin(ang) * r;
    const nx = -cos(ang);
    const ny = -sin(ang);

    let wt = strokeW * penWidthFactor(-Math.sin(ang), Math.cos(ang));
    wt *= Math.pow(smoothstep(0, 0.18, t),   taperPow);
    wt *= Math.pow(smoothstep(0, 0.18, 1-t), taperPow);
    wt = Math.max(wt, 0.5);

    leftPts.push( [px + nx * wt * 0.5, py + ny * wt * 0.5]);
    rightPts.push([px - nx * wt * 0.5, py - ny * wt * 0.5]);
  }

  fill(0); noStroke();
  drawPolygon(leftPts, rightPts);
}

// ─── Drips ────────────────────────────────────────────────────────────────────

function drawDrips(all) {
  if (params.drips <= 0) return;

  randomSeed(params.seed * 317);
  const candidates = [];

  for (const { stroke, ox, oy, scale } of all) {
    const p1y = oy + stroke.p1[1] * scale;
    if (p1y > oy + 0.55 * scale) {
      // Apply slant to candidate position too
      const p1x = ox + stroke.p1[0] * scale - (p1y - renderBaseY) * params.slant;
      candidates.push({ x: p1x, y: p1y });
    }
    for (let t = 0.3; t <= 0.9; t += 0.3) {
      if (random() < params.drips * 0.18) {
        const pt = bezPt(stroke.p0, stroke.cp1, stroke.cp2, stroke.p1, t);
        const py = oy + pt[1] * scale;
        const px = ox + pt[0] * scale - (py - renderBaseY) * params.slant;
        candidates.push({ x: px, y: py });
      }
    }
  }

  fill(0); noStroke();
  drawingContext.filter = 'none';

  for (const { x, y } of candidates) {
    if (random() > params.drips * 0.9) continue;

    const dripLen = random(20, 200) * params.drips;
    const wobX    = random(-0.25, 0.25);
    const dripW   = random(1.5, 7) * (params.thickness / 40);

    const drip = {
      p0: [x, y],
      cp1: [x + wobX * dripLen * 0.3, y + dripLen * 0.3],
      cp2: [x + wobX * dripLen * 0.7, y + dripLen * 0.7],
      p1: [x + wobX * dripLen, y + dripLen],
      ts: false, te: true, w: 1
    };
    const { leftPts, rightPts } = computePolygon(drip, 0, 0, 1, dripW);
    drawPolygon(leftPts, rightPts);

    if (random() < 0.35) {
      const bx = x + wobX * dripLen;
      const by = y + dripLen;
      ellipse(bx, by, dripW * 2.2, dripW * 1.4);
    }
  }
  randomSeed(params.seed);
}

// ─── Main render ──────────────────────────────────────────────────────────────

function renderAll() {
  background(248, 244, 236);

  const positions = layoutText(params.text);
  if (!positions.length) return;

  const all = gatherStrokes(positions);
  const ctx = drawingContext;

  if (params.mode === 'outline') {
    noFill(); stroke(0); strokeWeight(1);
    for (const { stroke, ox, oy, scale } of all) {
      const { leftPts, rightPts } = computePolygon(stroke, ox, oy, scale, params.thickness);
      drawPolygon(leftPts, rightPts);
    }
    return;
  }

  if (params.mode === 'fill') {
    ctx.filter = 'none'; ctx.globalAlpha = 1;
    fill(0); noStroke();
    drawAllStrokes(all, params.thickness);
    return;
  }

  // ── Spray mode ──

  if (params.arcs > 0) {
    ctx.globalAlpha = 0.55;
    drawSweepArcs(positions, params.thickness);
    ctx.filter = 'none'; ctx.globalAlpha = 1;
  }

  noStroke(); fill(0);

  if (params.spray > 0) {
    ctx.filter      = `blur(${(params.spray * 2.2).toFixed(1)}px)`;
    ctx.globalAlpha = 0.14;
    drawAllStrokes(all, params.thickness * 5);

    ctx.filter      = `blur(${(params.spray * 0.65).toFixed(1)}px)`;
    ctx.globalAlpha = 0.42;
    drawAllStrokes(all, params.thickness * 2.2);
  }

  ctx.filter      = 'none';
  ctx.globalAlpha = 1;
  drawAllStrokes(all, params.thickness);

  drawDrips(all);

  if (params.arcs > 0.3) {
    ctx.globalAlpha = 0.75;
    drawSweepArcs(positions, params.thickness * 0.35);
    ctx.filter = 'none'; ctx.globalAlpha = 1;
  }
}
