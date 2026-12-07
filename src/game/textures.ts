import * as THREE from 'three';

/**
 * Rich honey-oak studio hardwood planks with natural grain, warm glow & micro-bevels.
 */
export function createWoodFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#d29042';
  ctx.fillRect(0, 0, c.width, c.height);

  const plankCols = 10;
  const pw = c.width / plankCols;
  const shades = ['#d79647', '#ca8537', '#de9b4c', '#c78034', '#d39042', '#dc9849'];

  for (let i = 0; i < plankCols; i++) {
    const x = i * pw;
    const jointY = ((i * 317 + 140) % 720) + 120;

    // Two planks per column with soft vertical tone gradient
    const g1 = ctx.createLinearGradient(x, 0, x + pw, 0);
    g1.addColorStop(0, shades[(i + 1) % shades.length]);
    g1.addColorStop(0.5, shades[i % shades.length]);
    g1.addColorStop(1, shades[(i + 3) % shades.length]);
    ctx.fillStyle = g1;
    ctx.fillRect(x, 0, pw, jointY);

    ctx.fillStyle = shades[(i + 2) % shades.length];
    ctx.fillRect(x, jointY, pw, c.height - jointY);

    // Rich wood grain & subtle knot arcs
    ctx.strokeStyle = 'rgba(122, 65, 18, 0.13)';
    ctx.lineWidth = 1.6;
    for (let g = 0; g < 13; g++) {
      const gx = x + 5 + (g * (pw - 10)) / 12;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.bezierCurveTo(gx + 3.5, 320, gx - 3.5, 690, gx + 1, 1024);
      ctx.stroke();
    }

    // Subtle sunlit highlight bevel on left edge of plank + dark seam
    ctx.fillStyle = 'rgba(255, 240, 200, 0.14)';
    ctx.fillRect(x + 2.5, 0, 2, c.height);
    ctx.fillStyle = 'rgba(116, 60, 16, 0.38)';
    ctx.fillRect(x, 0, 2.4, c.height);
    ctx.fillRect(x, jointY, pw, 2.4);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 1.8);
  tex.anisotropy = 8;
  return tex;
}

/**
 * Rich pastel chevron woven cotton rug with stitched border & woven fiber sheen.
 */
export function createChevronRugTexture(
  baseColor: string,
  stripeColor: string,
  borderColor: string
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 768;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = stripeColor;
  const stripeW = 96;
  const zigH = 128;
  for (let x = -256; x < c.width + 256; x += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= c.height + zigH; y += zigH) {
      const dir = (y / zigH) % 2 === 0 ? 0 : 62;
      ctx.lineTo(x + dir, y);
    }
    for (let y = c.height + zigH; y >= 0; y -= zigH) {
      const dir = (y / zigH) % 2 === 0 ? 0 : 62;
      ctx.lineTo(x + dir + stripeW, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Tactile woven yarn cross-hatch micro-texture
  ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
  for (let y = 0; y < c.height; y += 5) {
    ctx.fillRect(0, y, c.width, 1.4);
  }
  ctx.fillStyle = 'rgba(55, 30, 20, 0.045)';
  for (let x = 0; x < c.width; x += 7) {
    ctx.fillRect(x, 0, 1.6, c.height);
  }

  // Soft inner vignette so center grid pops warmly
  const vig = ctx.createRadialGradient(512, 384, 180, 512, 384, 620);
  vig.addColorStop(0, 'rgba(255,255,255,0.08)');
  vig.addColorStop(1, 'rgba(60,24,30,0.12)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, c.width, c.height);

  // Stitched inner dashed trim + crisp border
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 12]);
  ctx.strokeRect(28, 28, c.width - 56, c.height - 56);
  ctx.setLineDash([]);

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, c.width - 22, c.height - 22);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Balanced golden afternoon window light: subtle cozy shade outside the panes + delicate warm sunbeams inside (zero overexposure!).
 */
export function createSunbeamOverlayTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);

  // Soft warm studio ambient shade around the room perimeter & window mullions
  ctx.fillStyle = 'rgba(72, 36, 14, 0.13)';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.save();
  ctx.translate(c.width * 0.56, c.height * 0.45);
  ctx.rotate(-0.42);

  const panes = [
    { x: -370, y: -340, w: 335, h: 300 },
    { x: 24, y: -340, w: 335, h: 300 },
    { x: -370, y: 20, w: 335, h: 300 },
    { x: 24, y: 20, w: 335, h: 300 },
  ];

  // Carve sunlit window panes out of the ambient shade so sunlit strips reveal crisp true colors!
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.filter = 'blur(20px)';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.96)';
  for (const p of panes) {
    ctx.fillRect(p.x, p.y, p.w, p.h);
  }
  ctx.restore();

  // Add a delicate golden honey warmth inside the carved panes without clipping highlights
  ctx.filter = 'blur(16px)';
  for (const p of panes) {
    const grad = ctx.createLinearGradient(p.x, p.y, p.x + p.w, p.y + p.h);
    grad.addColorStop(0, 'rgba(255, 234, 175, 0.14)');
    grad.addColorStop(0.55, 'rgba(255, 214, 130, 0.08)');
    grad.addColorStop(1, 'rgba(255, 196, 108, 0.01)');
    ctx.fillStyle = grad;
    ctx.fillRect(p.x, p.y, p.w, p.h);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft dappled tree-leaf shadow overlay for dreamy cozy studio lighting depth!
 */
export function createLeafShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  ctx.filter = 'blur(14px)';
  ctx.fillStyle = 'rgba(42, 22, 10, 0.24)';

  const leaves = [
    { x: 85, y: 90, rx: 80, ry: 28, rot: 0.45 },
    { x: 155, y: 55, rx: 72, ry: 24, rot: 0.15 },
    { x: 55, y: 165, rx: 68, ry: 26, rot: 0.85 },
    { x: 430, y: 410, rx: 85, ry: 30, rot: -0.5 },
    { x: 380, y: 455, rx: 68, ry: 24, rot: -0.2 },
    { x: 455, y: 345, rx: 64, ry: 22, rot: -0.85 },
  ];
  for (const l of leaves) {
    ctx.save();
    ctx.translate(l.x, l.y);
    ctx.rotate(l.rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, l.rx, l.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  return tex;
}

/**
 * Soft radial contact ambient-occlusion shadow disc to ground creatures & props!
 */
export function createSoftShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  g.addColorStop(0, 'rgba(40, 20, 10, 0.44)');
  g.addColorStop(0.55, 'rgba(40, 20, 10, 0.22)');
  g.addColorStop(1, 'rgba(40, 20, 10, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/**
 * Red/black diagonal caution stripes texture for invalid overlap feedback.
 */
export function createWarningStripesTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#ef233c';
  for (let i = -256; i < 512; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 22, 0);
    ctx.lineTo(i - 234, 256);
    ctx.lineTo(i - 256, 256);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 2.5);
  return tex;
}

/**
 * Crisp white rounded-square tile outline texture for grid slots on the rug.
 */
export function createGridCellTexture(strokeColor: string, fillColor: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const pad = 12;
  const r = 24;
  const s = 256 - pad * 2;

  ctx.beginPath();
  ctx.roundRect(pad, pad, s, s, r);
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = strokeColor;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
