import * as THREE from 'three/webgpu';
import { rng, noise3, fbm } from './noise.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function setup(t, renderer, repeat) {
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = renderer.getMaxAnisotropy();
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function colourTexture(canvas, renderer, repeat = false) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return setup(t, renderer, repeat);
}

export function dataTexture(canvas, renderer, repeat = false) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.NoColorSpace;
  return setup(t, renderer, repeat);
}

function heightToNormal(H, w, h, strength, wrapX) {
  const [c, g] = makeCanvas(w, h);
  const img = g.createImageData(w, h), D = img.data;
  for (let j = 0; j < h; j++) {
    const up = Math.max(0, j - 1), dn = Math.min(h - 1, j + 1);
    for (let i = 0; i < w; i++) {
      const l = wrapX ? (i - 1 + w) % w : Math.max(0, i - 1);
      const r = wrapX ? (i + 1) % w : Math.min(w - 1, i + 1);
      let nx = (H[j * w + l] - H[j * w + r]) * strength;
      let ny = (H[dn * w + i] - H[up * w + i]) * strength;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len; ny /= len; nz /= len;
      const k = (j * w + i) * 4;
      D[k] = (nx * 0.5 + 0.5) * 255;
      D[k + 1] = (ny * 0.5 + 0.5) * 255;
      D[k + 2] = (nz * 0.5 + 0.5) * 255;
      D[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

export function paintSky(w = 4096, h = 2048) {
  const [c, g] = makeCanvas(w, h);
  const sw = 512, sh = 256;
  const [nc, ng] = makeCanvas(sw, sh);
  const img = ng.createImageData(sw, sh), D = img.data;
  const n1 = noise3(11), n2 = noise3(12);
  for (let j = 0; j < sh; j++) {
    const lat = (0.5 - (j + 0.5) / sh) * Math.PI;
    const y = Math.sin(lat), cl = Math.cos(lat);
    for (let i = 0; i < sw; i++) {
      const lon = ((i + 0.5) / sw - 0.5) * 2 * Math.PI;
      const x = cl * Math.cos(lon), z = cl * Math.sin(lon);
      const a = fbm(n1, x * 2 + 3, y * 2, z * 2, 5);
      const b = fbm(n2, x * 3, y * 3 + 7, z * 3, 4);
      const neb = Math.max(0, a - 0.42) * 2.4;
      const band = Math.exp(-Math.pow((y - 0.3 * x) * 3.2, 2));
      const r = 0.012 + neb * 0.42 * b + band * 0.05;
      const gg = 0.010 + neb * 0.10 + band * 0.045;
      const bl = 0.030 + neb * 0.50 * (1 - b * 0.5) + band * 0.07;
      const k = (j * sw + i) * 4;
      D[k] = Math.min(255, r * 255);
      D[k + 1] = Math.min(255, gg * 255);
      D[k + 2] = Math.min(255, bl * 255);
      D[k + 3] = 255;
    }
  }
  ng.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true;
  g.drawImage(nc, 0, 0, w, h);

  const R = rng(5);
  const drawStar = (y, lon, big) => {
    const lat = Math.asin(y);
    const px = (lon / (2 * Math.PI)) * w;
    const py = (0.5 - lat / Math.PI) * h;
    const stretch = 1 / Math.max(0.12, Math.cos(lat));
    const size = big ? 2.6 : 1.2;
    const v = big ? 255 : 120 + R() * 135;
    const tint = R();
    const r = tint < 0.2 ? v * 0.8 : v, b = tint > 0.8 ? v * 0.75 : v;
    g.fillStyle = `rgb(${r | 0},${v | 0},${b | 0})`;
    g.fillRect(px, py, size * stretch, size);
  };
  for (let i = 0; i < 14000; i++) drawStar(R() * 2 - 1, R() * 2 * Math.PI, R() < 0.03);
  for (let i = 0; i < 8000; i++) {
    const y = R() * 2 - 1, lon = R() * 2 * Math.PI;
    const x = Math.sqrt(1 - y * y) * Math.cos(lon - Math.PI);
    if (Math.abs(y - 0.3 * x) < 0.18 * R()) drawStar(y, lon, false);
  }
  return c;
}

export function paintPlanet(w = 2048, h = 1024) {
  const [c, g] = makeCanvas(w, h);
  const [lc, lg] = makeCanvas(w, h);
  const img = g.createImageData(w, h), D = img.data;
  const limg = lg.createImageData(w, h), L = limg.data;
  const nh = noise3(31), nd = noise3(32), nw = noise3(33), nc = noise3(34), ncity = noise3(35);
  for (let j = 0; j < h; j++) {
    const lat = (0.5 - (j + 0.5) / h) * Math.PI;
    const y = Math.sin(lat), cl = Math.cos(lat);
    for (let i = 0; i < w; i++) {
      const lon = ((i + 0.5) / w - 0.5) * 2 * Math.PI;
      const x = cl * Math.cos(lon), z = cl * Math.sin(lon);
      const detail = fbm(nd, x * 7 + 2, y * 7, z * 7, 3);
      const height = fbm(nh, x * 1.7 + 10, y * 1.7, z * 1.7, 5) + (detail - 0.45) * 0.12;
      let r, gg, b;
      let land = false;
      if (height < 0.5) {
        const d = Math.min(1, (0.5 - height) * 5);
        r = 0.08 + (0.02 - 0.08) * d;
        gg = 0.32 + (0.07 - 0.32) * d;
        b = 0.52 + (0.26 - 0.52) * d;
      } else {
        land = true;
        const t = Math.min(1, (height - 0.5) * 4);
        const wet = fbm(nw, x * 2.5, y * 2.5 + 4, z * 2.5, 3);
        if (wet < 0.42 && Math.abs(lat) < 0.7) {
          r = 0.74; gg = 0.60; b = 0.38;
        } else {
          r = 0.17 + (0.46 - 0.17) * t;
          gg = 0.40 + (0.38 - 0.40) * t;
          b = 0.14 + (0.26 - 0.14) * t;
        }
        r *= 0.85 + detail * 0.3; gg *= 0.85 + detail * 0.3; b *= 0.85 + detail * 0.3;
      }
      if (Math.abs(lat) > 1.15 + (detail - 0.45) * 0.4) {
        r = 0.92; gg = 0.95; b = 0.98;
        land = false;
      }
      const cloud = Math.max(0, Math.min(1, (fbm(nc, x * 3 + 1, y * 5, z * 3, 5) - 0.48) * 3));
      r = r * (1 - cloud) + 0.95 * cloud;
      gg = gg * (1 - cloud) + 0.96 * cloud;
      b = b * (1 - cloud) + 0.98 * cloud;
      const k = (j * w + i) * 4;
      D[k] = r * 255; D[k + 1] = gg * 255; D[k + 2] = b * 255; D[k + 3] = 255;
      let city = 0;
      if (land) {
        const cn = fbm(ncity, x * 18, y * 18, z * 18, 2);
        city = Math.max(0, cn - 0.52) * 6 * (1 - cloud);
      }
      L[k] = Math.min(255, city * 255);
      L[k + 1] = Math.min(255, city * 190);
      L[k + 2] = Math.min(255, city * 100);
      L[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  lg.putImageData(limg, 0, 0);
  return { color: c, lights: lc };
}

export function paintRock(w = 512, h = 256) {
  const H = new Float32Array(w * h);
  const n = noise3(21);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const a = (i / w) * 2 * Math.PI;
      H[j * w + i] = fbm(n, Math.cos(a) * 1.6 + 4, (j / h) * 3.2, Math.sin(a) * 1.6, 5);
    }
  }
  const R = rng(22);
  for (let k = 0; k < 45; k++) {
    const cx = R() * w, cy = h * 0.15 + R() * h * 0.7;
    const rad = 4 + R() * R() * 28;
    const depth = 0.12 + rad / 120;
    const reach = Math.ceil(rad * 1.6);
    for (let dy = -reach; dy <= reach; dy++) {
      const j = Math.round(cy + dy);
      if (j < 0 || j >= h) continue;
      for (let dx = -reach; dx <= reach; dx++) {
        const i = ((Math.round(cx + dx) % w) + w) % w;
        const d = Math.hypot(dx, dy) / rad;
        if (d > 1.6) continue;
        let v = Math.exp(-Math.pow((d - 1) / 0.18, 2)) * depth * 0.45;
        if (d < 1) v += (d * d - 1) * depth;
        H[j * w + i] += v;
      }
    }
  }
  const [c, g] = makeCanvas(w, h);
  const img = g.createImageData(w, h), D = img.data;
  for (let p = 0; p < w * h; p++) {
    const s = Math.max(0, Math.min(1.2, 0.35 + H[p] * 0.9));
    D[p * 4] = Math.min(255, 150 * s);
    D[p * 4 + 1] = Math.min(255, 138 * s);
    D[p * 4 + 2] = Math.min(255, 126 * s);
    D[p * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return { color: c, normal: heightToNormal(H, w, h, 22, true) };
}

export function paintHull(w = 512, h = 512) {
  const [c, g] = makeCanvas(w, h);
  g.fillStyle = '#9aa3ae';
  g.fillRect(0, 0, w, h);
  const R = rng(41);
  for (let i = 0; i < 14000; i++) {
    const v = 140 + (R() - 0.5) * 40;
    g.fillStyle = `rgba(${v},${v + 4},${v + 10},0.35)`;
    g.fillRect(R() * w, R() * h, 2, 2);
  }
  for (let i = 0; i < 10; i++) {
    const v = 125 + R() * 40;
    g.fillStyle = `rgb(${v},${v + 6},${v + 14})`;
    g.fillRect(Math.floor(R() * 8) * 64, Math.floor(R() * 8) * 64, 64 * (1 + Math.floor(R() * 2)), 64);
  }
  g.fillStyle = '#b8282e';
  g.fillRect(0, 300, w, 26);
  g.fillStyle = '#e8e8e8';
  g.fillRect(0, 326, w, 8);
  g.fillStyle = '#1d2a44';
  g.font = 'bold 54px Arial, sans-serif';
  g.textAlign = 'center';
  g.fillText('SR-7', 256, 250);

  const [hc, hg] = makeCanvas(w, h);
  hg.fillStyle = 'rgb(128,128,128)';
  hg.fillRect(0, 0, w, h);
  hg.fillStyle = 'rgb(30,30,30)';
  for (let k = 0; k <= 8; k++) {
    hg.fillRect(k * 64 - 1, 0, 3, h);
    hg.fillRect(0, k * 64 - 1, w, 3);
  }
  hg.fillStyle = 'rgb(220,220,220)';
  for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) {
    for (const [ox, oy] of [[8, 8], [56, 8], [8, 56], [56, 56]]) {
      hg.beginPath();
      hg.arc(a * 64 + ox, b * 64 + oy, 2.2, 0, 7);
      hg.fill();
    }
  }
  const hd = hg.getImageData(0, 0, w, h).data;
  const H = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) H[p] = hd[p * 4] / 255;
  g.fillStyle = 'rgba(40,44,52,0.55)';
  for (let k = 0; k <= 8; k++) {
    g.fillRect(k * 64 - 1, 0, 2, h);
    g.fillRect(0, k * 64 - 1, w, 2);
  }

  const [ec, eg] = makeCanvas(w, h);
  eg.fillStyle = '#000';
  eg.fillRect(0, 0, w, h);
  eg.fillStyle = '#39d0ff';
  for (let i = 0; i < 6; i++) eg.fillRect(40 + i * 76, 120, 34, 14);
  eg.fillStyle = '#ff8a2a';
  eg.fillRect(0, 300, w, 6);

  return { color: c, normal: heightToNormal(H, w, h, 6, true), emissive: ec };
}

export function paintLaser(w = 32, h = 128) {
  const [c, g] = makeCanvas(w, h);
  const img = g.createImageData(w, h), D = img.data;
  for (let j = 0; j < h; j++) {
    const along = (j + 0.5) / h;
    const ends = Math.min(1, Math.min(along, 1 - along) * 5);
    for (let i = 0; i < w; i++) {
      const across = Math.abs((i + 0.5) / w - 0.5) * 2;
      const a = (Math.exp(-across * across * 10) * 0.8 + Math.exp(-across * across * 60) * 0.2) * ends;
      const k = (j * w + i) * 4;
      D[k] = D[k + 1] = D[k + 2] = Math.min(255, a * 255);
      D[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

export function paintFlash(size = 128) {
  const [c, g] = makeCanvas(size, size);
  const half = size / 2;
  const gr = g.createRadialGradient(half, half, 0, half, half, half);
  gr.addColorStop(0, 'rgba(255,255,240,1)');
  gr.addColorStop(0.25, 'rgba(255,200,90,0.85)');
  gr.addColorStop(0.6, 'rgba(230,80,20,0.35)');
  gr.addColorStop(1, 'rgba(120,20,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  return c;
}
