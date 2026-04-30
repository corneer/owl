// ─── State ────────────────────────────────────────────────────────────────────

let params = {
  text:      'owl',
  thickness:  40,
  taper:      0.70,
  spray:      18,
  variation:  0.30,
  drips:      0.30,
  arcs:       0.50,
  flow:       0.20,
  seed:       42,
  resolution: 55,
  mode:       'spray',
};

let needsUpdate = true;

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
  needsUpdate = true;
  redraw();
});

// ─── Controls ─────────────────────────────────────────────────────────────────

function setupControls() {
  const bind = (id, key, isFloat) => {
    const el  = document.getElementById(id);
    const val = document.getElementById(id + '-val');
    el.addEventListener('input', () => {
      params[key] = isFloat ? parseFloat(el.value) : parseInt(el.value);
      if (val) val.textContent = isFloat ? parseFloat(el.value).toFixed(2) : el.value;
      needsUpdate = true;
      if (key === 'seed') { noiseSeed(params.seed); randomSeed(params.seed); }
      redraw();
    });
  };

  bind('thickness', 'thickness', false);
  bind('taper',     'taper',     true);
  bind('spray',     'spray',     false);
  bind('variation', 'variation', true);
  bind('drips',     'drips',     true);
  bind('arcs',      'arcs',      true);
  bind('flow',      'flow',      true);
  bind('seed',      'seed',      false);

  document.getElementById('mode').addEventListener('change', e => {
    params.mode = e.target.value;
    needsUpdate = true;
    redraw();
  });

  const txt = document.getElementById('text-input');
  txt.addEventListener('input', () => {
    params.text = txt.value || ' ';
    needsUpdate = true;
    redraw();
  });

  document.getElementById('export-btn').addEventListener('click', () => {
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

// ─── Polygon computation ──────────────────────────────────────────────────────

function computePolygon(stroke, ox, oy, scale, widthPx) {
  const { p0, cp1, cp2, p1, ts, te, w } = stroke;
  const N         = params.resolution;
  const baseW     = widthPx * (w || 1);
  const taperPow  = 0.3 + params.taper * 3.5;
  const noiseAmt  = params.variation;
  const noiseOff  = params.seed * 0.013 + ox * 0.0005 + oy * 0.0005;

  const leftPts  = [];
  const rightPts = [];

  for (let i = 0; i <= N; i++) {
    const t   = i / N;
    const pt  = bezPt(p0, cp1, cp2, p1, t);
    const tan = bezTan(p0, cp1, cp2, p1, t);

    const len = Math.sqrt(tan[0]*tan[0] + tan[1]*tan[1]) || 1e-5;
    const nx  = -tan[1] / len;
    const ny  =  tan[0] / len;

    // Taper profile
    let wt = baseW;
    if (ts) wt *= Math.pow(smoothstep(0, 0.28, t),   taperPow);
    if (te) wt *= Math.pow(smoothstep(0, 0.28, 1-t), taperPow);

    // Noise on width
    const nv = noise(t * 5 + noiseOff, pt[0] * 0.7 + params.seed * 0.1, pt[1] * 0.7);
    wt *= 1 - noiseAmt * 0.55 + noiseAmt * nv;
    wt  = Math.max(wt, 0.8);

    // Noise on position
    const pnx = (noise(t * 3.2 + noiseOff + 50, pt[0] * 0.4) - 0.5) * noiseAmt * widthPx * 0.18;
    const pny = (noise(t * 3.2 + noiseOff + 70, pt[1] * 0.4) - 0.5) * noiseAmt * widthPx * 0.18;

    const px = ox + pt[0] * scale + pnx;
    const py = oy + pt[1] * scale + pny;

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

function drawPolygonOutline(leftPts, rightPts) {
  beginShape();
  for (const p of leftPts)  vertex(p[0], p[1]);
  for (let i = rightPts.length - 1; i >= 0; i--) vertex(rightPts[i][0], rightPts[i][1]);
  endShape(CLOSE);
}

// ─── Layout ───────────────────────────────────────────────────────────────────

function layoutText(text) {
  const chars   = text.toLowerCase().split('');
  const defined = chars.filter(c => LETTERS[c] && LETTERS[c].strokes.length > 0);

  // Estimate total advance width in units
  let totalAdv = 0;
  for (const c of chars) {
    totalAdv += LETTERS[c] ? LETTERS[c].advance : 0.45;
  }

  // Scale to fit canvas with margin
  const marginX  = width * 0.08;
  const availW   = width - marginX * 2;
  const rawScale = availW / Math.max(totalAdv, 0.1);
  const scale    = Math.min(rawScale, height * 0.55);

  // Baseline roughly centred vertically, slightly above mid
  const baseY = height * 0.52;

  const positions = [];
  let curX = (width - totalAdv * scale) / 2;

  chars.forEach((c, i) => {
    const def = LETTERS[c];
    if (!def) { curX += 0.45 * scale; return; }

    // Flow: sine wobble on baseline
    const flowY = Math.sin(i * 0.85 + params.seed * 0.07) * params.flow * scale * 0.22;

    positions.push({ c, def, x: curX, y: baseY + flowY, scale });
    curX += def.advance * scale;
  });

  return positions;
}

// ─── Gather all stroke instances ──────────────────────────────────────────────

function gatherStrokes(positions) {
  const all = [];
  for (const { def, x, y, scale } of positions) {
    for (const s of def.strokes) {
      all.push({ stroke: s, ox: x, oy: y, scale });
    }
  }
  return all;
}

// ─── Draw strokes ─────────────────────────────────────────────────────────────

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
    noiseSeed(params.seed * 13  + i * 31);

    const radius    = random(width * 0.25, width * 0.75);
    const centerAng = random(TWO_PI);
    const arcLen    = random(PI * 0.5, PI * 1.6);
    const arcCx     = cx + cos(centerAng) * random(20, 120);
    const arcCy     = cy + sin(centerAng) * random(20, 120);
    const arcW      = random(2, 12) * (widthPx / 40);
    const alpha     = random(80, 180);
    const blurAmt   = random(0, params.spray * 0.8);
    const startAng  = random(TWO_PI);

    ctx.filter    = blurAmt > 1 ? `blur(${blurAmt.toFixed(1)}px)` : 'none';
    ctx.globalAlpha = alpha / 255;

    drawArcStroke(arcCx, arcCy, radius, startAng, startAng + arcLen, arcW);
  }

  ctx.filter      = 'none';
  ctx.globalAlpha = 1;
  randomSeed(params.seed);
  noiseSeed(params.seed);
}

function drawArcStroke(cx, cy, r, a0, a1, strokeW) {
  const N        = 80;
  const taperPow = 0.3 + params.taper * 2;
  const leftPts  = [];
  const rightPts = [];

  for (let i = 0; i <= N; i++) {
    const t   = i / N;
    const ang = a0 + (a1 - a0) * t;
    const px  = cx + cos(ang) * r;
    const py  = cy + sin(ang) * r;
    const nx  = -cos(ang);
    const ny  = -sin(ang);

    let wt = strokeW;
    wt *= Math.pow(smoothstep(0, 0.18, t),   taperPow);
    wt *= Math.pow(smoothstep(0, 0.18, 1-t), taperPow);
    wt  = Math.max(wt, 0.5);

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
    const p1x = ox + stroke.p1[0] * scale;
    const p1y = oy + stroke.p1[1] * scale;
    if (p1y > oy + 0.55 * scale) {
      candidates.push({ x: p1x, y: p1y });
    }
    // Extra interior candidates
    for (let t = 0.3; t <= 0.9; t += 0.3) {
      if (random() < params.drips * 0.15) {
        const pt = bezPt(stroke.p0, stroke.cp1, stroke.cp2, stroke.p1, t);
        candidates.push({ x: ox + pt[0]*scale, y: oy + pt[1]*scale });
      }
    }
  }

  fill(0); noStroke();
  drawingContext.filter = 'none';

  for (const { x, y } of candidates) {
    if (random() > params.drips * 0.9) continue;

    const dripLen = random(18, 180) * params.drips;
    const wobX    = random(-0.25, 0.25);
    const dripW   = random(1.5, 7) * (params.thickness / 40);

    // Drip as a tapered bezier going down
    const drip = {
      p0: [0, 0], cp1: [wobX * 0.3, 0.3],
      cp2: [wobX * 0.7, 0.7], p1: [wobX, 1],
      ts: false, te: true, w: 1
    };
    const { leftPts, rightPts } = computePolygon(drip, x, y, dripLen, dripW);
    drawPolygon(leftPts, rightPts);

    // Occasional pool at bottom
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
      drawPolygonOutline(leftPts, rightPts);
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

  // Sweeping arcs behind (drawn first, slightly transparent)
  if (params.arcs > 0) {
    ctx.globalAlpha = 0.55;
    drawSweepArcs(positions, params.thickness);
    ctx.filter = 'none'; ctx.globalAlpha = 1;
  }

  noStroke(); fill(0);

  // Layer C: wide ambient blur
  if (params.spray > 0) {
    ctx.filter      = `blur(${(params.spray * 2.2).toFixed(1)}px)`;
    ctx.globalAlpha = 0.14;
    drawAllStrokes(all, params.thickness * 5);

    // Layer B: medium halo
    ctx.filter      = `blur(${(params.spray * 0.65).toFixed(1)}px)`;
    ctx.globalAlpha = 0.42;
    drawAllStrokes(all, params.thickness * 2.2);
  }

  // Layer A: core (sharp)
  ctx.filter      = 'none';
  ctx.globalAlpha = 1;
  drawAllStrokes(all, params.thickness);

  // Drips on top
  drawDrips(all);

  // More arcs on top (thinner, some with blur)
  if (params.arcs > 0.3) {
    ctx.globalAlpha = 0.75;
    drawSweepArcs(positions, params.thickness * 0.35);
    ctx.filter = 'none'; ctx.globalAlpha = 1;
  }
}
