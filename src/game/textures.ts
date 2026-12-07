import * as THREE from 'three';

/**
 * Warm sunlit honey-oak hardwood planks matching Catomino's cozy golden floor.
 */
export function createWoodFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#e5a858';
  ctx.fillRect(0, 0, c.width, c.height);

  const plankCols = 10;
  const pw = c.width / plankCols;
  const shades = ['#e8ac5c', '#df9d4b', '#eda85a', '#dc9946', '#e4a455', '#eaa958'];

  for (let i = 0; i < plankCols; i++) {
    const x = i * pw;
    // Vertical planks with staggered horizontal joints
    const jointY = ((i * 317 + 140) % 720) + 120;
    ctx.fillStyle = shades[i % shades.length];
    ctx.fillRect(x, 0, pw, jointY);
    ctx.fillStyle = shades[(i + 2) % shades.length];
    ctx.fillRect(x, jointY, pw, c.height - jointY);

    // Subtle wood grain fibers
    ctx.strokeStyle = 'rgba(138, 79, 24, 0.11)';
    ctx.lineWidth = 1.5;
    for (let g = 0; g < 11; g++) {
      const gx = x + 6 + (g * (pw - 12)) / 10;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.bezierCurveTo(gx + 3, 340, gx - 3, 680, gx + 1, 1024);
      ctx.stroke();
    }

    // Plank seams
    ctx.fillStyle = 'rgba(128, 69, 20, 0.34)';
    ctx.fillRect(x, 0, 2.2, c.height);
    ctx.fillRect(x, jointY, pw, 2.2);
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
 * Pastel chevron woven rug texture (Catomino signature zigzag pastel mat!).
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

  // Diagonal chevron / zigzag stripes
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

  // Soft woven cotton fabric micro-grain
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let y = 0; y < c.height; y += 6) {
    ctx.fillRect(0, y, c.width, 1.5);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.03)';
  for (let x = 0; x < c.width; x += 8) {
    ctx.fillRect(x, 0, 1.5, c.height);
  }

  // Crisp stitched rug border
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, c.width - 22, c.height - 22);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Diagonal golden afternoon sunlight streaming through window panes
 * (gives that irresistible warm cozy Catomino atmosphere!).
 */
export function createSunbeamOverlayTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);

  ctx.save();
  ctx.translate(c.width * 0.62, c.height * 0.42);
  ctx.rotate(-0.42);

  // Soft golden warm window panes
  const panes = [
    { x: -340, y: -320, w: 310, h: 280 },
    { x: 25, y: -320, w: 310, h: 280 },
    { x: -340, y: 20, w: 310, h: 280 },
    { x: 25, y: 20, w: 310, h: 280 },
  ];

  ctx.filter = 'blur(18px)';
  for (const p of panes) {
    const grad = ctx.createLinearGradient(p.x, p.y, p.x + p.w, p.y + p.h);
    grad.addColorStop(0, 'rgba(255, 248, 212, 0.34)');
    grad.addColorStop(0.65, 'rgba(255, 232, 168, 0.20)');
    grad.addColorStop(1, 'rgba(255, 214, 130, 0.04)');
    ctx.fillStyle = grad;
    ctx.fillRect(p.x, p.y, p.w, p.h);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Red/black diagonal caution stripes texture for invalid overlap feedback
 * (direct tribute to Catomino frame_16!).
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
