import { CelestialBodyId } from '../types/map';

export interface PlanetTextureSet {
  albedoCanvas: HTMLCanvasElement;
  bumpCanvas: HTMLCanvasElement;
  ringCanvas?: HTMLCanvasElement;
}

const cache = new Map<Exclude<CelestialBodyId, 'earth'>, PlanetTextureSet>();

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash3(x: number, y: number, z: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = smoothstep(x - ix);
  const fy = smoothstep(y - iy);
  const fz = smoothstep(z - iz);

  const c000 = hash3(ix, iy, iz);
  const c100 = hash3(ix + 1, iy, iz);
  const c010 = hash3(ix, iy + 1, iz);
  const c110 = hash3(ix + 1, iy + 1, iz);
  const c001 = hash3(ix, iy, iz + 1);
  const c101 = hash3(ix + 1, iy, iz + 1);
  const c011 = hash3(ix, iy + 1, iz + 1);
  const c111 = hash3(ix + 1, iy + 1, iz + 1);

  const x00 = lerp(c000, c100, fx);
  const x10 = lerp(c010, c110, fx);
  const x01 = lerp(c001, c101, fx);
  const x11 = lerp(c011, c111, fx);

  return lerp(lerp(x00, x10, fy), lerp(x01, x11, fy), fz);
}

function fbm3(x: number, y: number, z: number, octaves = 5): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * noise3(x * freq, y * freq, z * freq);
    norm += amp;
    freq *= 2.03;
    amp *= 0.5;
  }
  return value / norm;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function angularDist(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = Math.PI / 180;
  const dLat = (lat2 - lat1) * r;
  const dLng = (lng2 - lng1) * r;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * Math.asin(Math.min(1, Math.sqrt(a))) * (180 / Math.PI);
}

function drawCratersOnCanvases(
  albedoCtx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  w: number,
  h: number,
  count: number,
  seed: number,
  tint: [number, number, number],
  maxRadius: number
) {
  const rand = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    const cx = rand() * w;
    const cy = (0.06 + rand() * 0.88) * h;
    const r = 2 + Math.pow(rand(), 2.3) * maxRadius;
    const latFactor = Math.max(0.32, Math.cos(((cy / h) - 0.5) * Math.PI));
    const rx = r / latFactor;
    const ry = r;

    for (const dx of [0, -w, w]) {
      const px = cx + dx;
      if (px + rx < 0 || px - rx > w) continue;

      // Crater floor (darkened)
      albedoCtx.save();
      albedoCtx.translate(px, cy);
      albedoCtx.scale(rx, ry);
      const grad = albedoCtx.createRadialGradient(-0.18, -0.18, 0.05, 0, 0, 1.15);
      grad.addColorStop(0, `rgba(${Math.max(0, tint[0] - 46)},${Math.max(0, tint[1] - 46)},${Math.max(0, tint[2] - 46)},0.52)`);
      grad.addColorStop(0.68, `rgba(${Math.max(0, tint[0] - 28)},${Math.max(0, tint[1] - 28)},${Math.max(0, tint[2] - 28)},0.34)`);
      grad.addColorStop(0.86, `rgba(${Math.min(255, tint[0] + 45)},${Math.min(255, tint[1] + 45)},${Math.min(255, tint[2] + 42)},0.48)`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      albedoCtx.fillStyle = grad;
      albedoCtx.beginPath();
      albedoCtx.arc(0, 0, 1.15, 0, Math.PI * 2);
      albedoCtx.fill();
      albedoCtx.restore();

      // Bump height depression + raised rim
      bumpCtx.save();
      bumpCtx.translate(px, cy);
      bumpCtx.scale(rx, ry);
      const bGrad = bumpCtx.createRadialGradient(0, 0, 0.05, 0, 0, 1.18);
      bGrad.addColorStop(0, 'rgba(20,20,20,0.68)');
      bGrad.addColorStop(0.66, 'rgba(45,45,45,0.45)');
      bGrad.addColorStop(0.85, 'rgba(245,245,245,0.62)');
      bGrad.addColorStop(1, 'rgba(128,128,128,0)');
      bumpCtx.fillStyle = bGrad;
      bumpCtx.beginPath();
      bumpCtx.arc(0, 0, 1.18, 0, Math.PI * 2);
      bumpCtx.fill();
      bumpCtx.restore();
    }
  }
}

function createRingTexture(kind: 'saturn' | 'uranus'): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(512, 16);
  const img = ctx.createImageData(512, 16);
  const d = img.data;

  for (let x = 0; x < 512; x++) {
    const t = x / 511; // 0 = inner edge, 1 = outer edge
    let r = 215;
    let g = 195;
    let b = 152;
    let a = 0;

    if (kind === 'saturn') {
      const fine = Math.sin(t * 210) * 0.5 + 0.5;
      const med = Math.sin(t * 58 + 1.1) * 0.5 + 0.5;
      if (t > 0.04 && t < 0.22) {
        // C Ring (faint dusky inner ring)
        a = 0.22 + fine * 0.1;
        r = 165; g = 152; b = 128;
      } else if (t >= 0.22 && t < 0.56) {
        // B Ring (bright dense golden ring)
        a = 0.72 + med * 0.16 + fine * 0.09;
        r = 228 - fine * 20;
        g = 206 - fine * 18;
        b = 158 - fine * 22;
      } else if (t >= 0.56 && t < 0.625) {
        // Cassini Division (iconic dark gap)
        a = 0.04;
      } else if (t >= 0.625 && t < 0.94) {
        // A Ring
        a = 0.52 + med * 0.14 + fine * 0.07;
        if (t > 0.84 && t < 0.858) a = 0.08; // Encke gap
        r = 198 - fine * 16;
        g = 182 - fine * 14;
        b = 148 - fine * 16;
      } else if (t >= 0.955 && t < 0.975) {
        // Narrow F ring
        a = 0.35;
      }
    } else {
      const band = Math.sin(t * 95) * 0.5 + 0.5;
      r = 148; g = 216; b = 226;
      a = (t > 0.12 && t < 0.88 ? 0.18 + band * 0.18 : 0) * Math.sin(t * Math.PI);
    }

    const ai = Math.round(clamp(a, 0, 1) * 255);
    for (let y = 0; y < 16; y++) {
      const idx = (y * 512 + x) * 4;
      d[idx] = r;
      d[idx + 1] = g;
      d[idx + 2] = b;
      d[idx + 3] = ai;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function getPlanetTextures(id: Exclude<CelestialBodyId, 'earth'>): PlanetTextureSet {
  const existing = cache.get(id);
  if (existing) return existing;

  const w = 1024;
  const h = 512;
  const [albedoCanvas, albedoCtx] = makeCanvas(w, h);
  const [bumpCanvas, bumpCtx] = makeCanvas(w, h);

  const aImg = albedoCtx.createImageData(w, h);
  const bImg = bumpCtx.createImageData(w, h);
  const ad = aImg.data;
  const bd = bImg.data;

  // Real lunar maria patches (lat, lng, radiusDeg, strength)
  const lunarMaria = [
    [32, -16, 26, 0.88],   // Mare Imbrium
    [28, 18, 16, 0.82],    // Mare Serenitatis
    [8.5, 31, 17, 0.86],   // Mare Tranquillitatis
    [18, -57, 30, 0.78],   // Oceanus Procellarum
    [17, 58, 12, 0.84],    // Mare Crisium
    [-3, 51, 14, 0.74],    // Mare Fecunditatis
    [-19, -15, 16, 0.72],  // Mare Nubium
    [-24, -39, 13, 0.7],   // Mare Humorum
    [-53, -169, 28, 0.45], // South Pole-Aitken
  ];

  // Mars albedo patches (lat, lng, radiusDeg, darkness)
  const marsDarkRegions = [
    [8, 68, 22, 0.65],    // Syrtis Major
    [45, -25, 28, 0.55],  // Acidalia Planitia
    [-15, 140, 26, 0.42], // Mare Cimmerium
    [-25, 15, 22, 0.5],   // Terra Sabaea
  ];

  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    const lat = 90 - v * 180;
    const latRad = (lat * Math.PI) / 180;
    const cosLat = Math.cos(latRad);
    const sinLat = Math.sin(latRad);

    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      const lng = u * 360 - 180;
      const lngRad = (lng * Math.PI) / 180;
      const nx = cosLat * Math.cos(lngRad);
      const ny = sinLat;
      const nz = cosLat * Math.sin(lngRad);

      const idx = (y * w + x) * 4;
      let r = 128;
      let g = 128;
      let b = 128;
      let bump = 128;

      if (id === 'moon') {
        const n1 = fbm3(nx * 2.8 + 4, ny * 2.8 + 1, nz * 2.8 + 7, 5);
        const n2 = fbm3(nx * 9.5 + 11, ny * 9.5, nz * 9.5 + 3, 4);
        let shade = 152 + (n1 - 0.5) * 68 + (n2 - 0.5) * 32;

        // Darken real lunar Maria basins
        let mare = 0;
        for (const [mLat, mLng, mRad, str] of lunarMaria) {
          const dist = angularDist(lat, lng, mLat, mLng);
          if (dist < mRad) {
            const falloff = smoothstep(1 - dist / mRad);
            mare = Math.max(mare, falloff * str * (0.78 + n2 * 0.42));
          }
        }
        shade = lerp(shade, 76 + n2 * 26, clamp(mare, 0, 0.92));

        // Bright ejecta rays around Tycho Crater
        const dTycho = angularDist(lat, lng, -43.3, -11.2);
        if (dTycho < 42) {
          const ang = Math.atan2(lat + 43.3, lng + 11.2);
          const ray = Math.pow(Math.abs(Math.sin(ang * 9 + n1 * 1.4)), 7);
          shade += ray * (1 - dTycho / 42) * 38;
        }

        r = shade;
        g = shade * 0.99;
        b = shade * 0.96;
        bump = clamp(128 + (n2 - 0.5) * 140 - mare * 55, 0, 255);
      } else if (id === 'mercury') {
        const n1 = fbm3(nx * 3.4 + 2, ny * 3.4 + 8, nz * 3.4, 5);
        const n2 = fbm3(nx * 10 + 5, ny * 10, nz * 10 + 12, 4);
        let shade = 138 + (n1 - 0.5) * 62 + (n2 - 0.5) * 34;

        const dCaloris = angularDist(lat, lng, 30.5, -170.2);
        if (dCaloris < 22) {
          shade += smoothstep(1 - dCaloris / 22) * 28;
        }

        r = shade * 1.04;
        g = shade * 0.96;
        b = shade * 0.88;
        bump = clamp(128 + (n2 - 0.5) * 155, 0, 255);
      } else if (id === 'venus') {
        const warp = fbm3(nx * 2.2, ny * 2.2 + 3, nz * 2.2, 4);
        const band = fbm3(nx * 1.8 + warp * 0.9, ny * 6.5 + warp * 0.6, nz * 1.8, 5);
        const chevron = Math.sin(latRad * 5 + warp * 4.5 + lngRad * 0.6) * 0.5 + 0.5;
        const t = clamp(band * 0.72 + chevron * 0.28, 0, 1);
        r = lerp(188, 244, t);
        g = lerp(136, 206, t);
        b = lerp(74, 134, t);
        bump = clamp(118 + (band - 0.5) * 45, 0, 255);
      } else if (id === 'mars') {
        const n1 = fbm3(nx * 2.6 + 9, ny * 2.6 + 2, nz * 2.6 + 5, 5);
        const n2 = fbm3(nx * 8.5 + 1, ny * 8.5 + 7, nz * 8.5, 4);
        let dark = 0;
        for (const [mLat, mLng, mRad, str] of marsDarkRegions) {
          const dist = angularDist(lat, lng, mLat, mLng);
          if (dist < mRad) {
            dark = Math.max(dark, smoothstep(1 - dist / mRad) * str * (0.75 + n2 * 0.4));
          }
        }

        // Valles Marineris canyon scar near equator
        let canyon = 0;
        if (lng > -95 && lng < -28 && Math.abs(lat + 13.5 + (n2 - 0.5) * 3.5) < 4.5) {
          canyon = smoothstep(1 - Math.abs(lat + 13.5) / 4.5) * smoothstep(Math.sin(((lng + 95) / 67) * Math.PI));
        }

        // Olympus Mons highland
        const dOlympus = angularDist(lat, lng, 18.6, -133.8);
        const olympus = dOlympus < 10 ? smoothstep(1 - dOlympus / 10) : 0;

        const baseT = clamp(n1 * 0.7 + n2 * 0.3, 0, 1);
        r = lerp(180, 224, baseT);
        g = lerp(84, 128, baseT);
        b = lerp(48, 76, baseT);

        r = lerp(r, 98, dark * 0.8 + canyon * 0.55);
        g = lerp(g, 52, dark * 0.78 + canyon * 0.58);
        b = lerp(b, 38, dark * 0.72 + canyon * 0.52);

        r = lerp(r, 232, olympus * 0.25);
        g = lerp(g, 150, olympus * 0.2);

        // Polar ice caps
        const polarLat = Math.abs(lat) + (n2 - 0.5) * 8;
        if (polarLat > 78) {
          const ice = clamp((polarLat - 78) / 7, 0, 1);
          r = lerp(r, 236, ice);
          g = lerp(g, 234, ice);
          b = lerp(b, 232, ice);
        }

        bump = clamp(128 + (n2 - 0.5) * 145 - canyon * 95 + olympus * 85, 0, 255);
      } else if (id === 'jupiter') {
        const turb = fbm3(nx * 3.5 + 3, ny * 8.0, nz * 3.5 + 7, 5);
        const bandCoord = latRad * 11.5 + (turb - 0.5) * 0.9;
        const b1 = Math.sin(bandCoord) * 0.5 + 0.5;
        const b2 = Math.sin(bandCoord * 2.1 + 1.4) * 0.5 + 0.5;
        const belt = clamp(b1 * 0.65 + b2 * 0.35, 0, 1);

        // Creamy zones vs ochre/rust belts
        r = lerp(164, 238, belt);
        g = lerp(108, 214, belt);
        b = lerp(74, 178, belt);

        // Bluish-gray poles
        const pole = clamp((Math.abs(lat) - 62) / 28, 0, 1);
        r = lerp(r, 118, pole * 0.55);
        g = lerp(g, 114, pole * 0.48);
        b = lerp(b, 116, pole * 0.35);

        // Iconic Great Red Spot
        const dLat = (lat + 22) / 9.5;
        const dLng = (lng + 32) / 18;
        const spotDist = Math.sqrt(dLat * dLat + dLng * dLng);
        if (spotDist < 1.15) {
          const s = smoothstep(1 - clamp(spotDist / 1.15, 0, 1));
          const swirl = Math.sin(spotDist * 14 + turb * 5) * 0.5 + 0.5;
          r = lerp(r, 198 + swirl * 28, s * 0.92);
          g = lerp(g, 76 + swirl * 34, s * 0.88);
          b = lerp(b, 52 + swirl * 18, s * 0.85);
        }

        bump = clamp(128 + (belt - 0.5) * 28, 0, 255);
      } else if (id === 'saturn') {
        const turb = fbm3(nx * 2.4 + 6, ny * 6.0, nz * 2.4, 4);
        const band = Math.sin(latRad * 14 + (turb - 0.5) * 0.35) * 0.5 + 0.5;
        const soft = Math.sin(latRad * 4.5 + 0.7) * 0.5 + 0.5;
        const t = clamp(band * 0.55 + soft * 0.45, 0, 1);

        r = lerp(192, 238, t);
        g = lerp(168, 214, t);
        b = lerp(124, 162, t);

        // Subtle cool hexagonal north pole tint
        if (lat > 66) {
          const p = clamp((lat - 66) / 24, 0, 1);
          r = lerp(r, 142, p * 0.55);
          g = lerp(g, 154, p * 0.42);
          b = lerp(b, 148, p * 0.28);
        }
        bump = clamp(128 + (band - 0.5) * 16, 0, 255);
      } else if (id === 'uranus') {
        const n = fbm3(nx * 2.2, ny * 4.5 + 3, nz * 2.2, 4);
        const band = Math.sin(latRad * 5 + (n - 0.5) * 0.3) * 0.5 + 0.5;
        r = lerp(104, 162, band * 0.7 + n * 0.3);
        g = lerp(194, 232, band * 0.7 + n * 0.3);
        b = lerp(208, 238, band * 0.7 + n * 0.3);
        if (lat > 52) {
          const hood = clamp((lat - 52) / 38, 0, 1);
          r = lerp(r, 206, hood * 0.45);
          g = lerp(g, 240, hood * 0.4);
          b = lerp(b, 244, hood * 0.32);
        }
        bump = 128;
      } else if (id === 'neptune') {
        const turb = fbm3(nx * 3.0 + 1, ny * 7.0, nz * 3.0 + 4, 5);
        const band = Math.sin(latRad * 9 + (turb - 0.5) * 0.6) * 0.5 + 0.5;
        r = lerp(34, 72, band);
        g = lerp(66, 128, band);
        b = lerp(176, 238, band);

        // Great Dark Spot
        const dLat = (lat + 20) / 10;
        const dLng = (lng + 28) / 16;
        const gds = Math.sqrt(dLat * dLat + dLng * dLng);
        if (gds < 1.1) {
          const s = smoothstep(1 - clamp(gds / 1.1, 0, 1));
          r = lerp(r, 18, s * 0.8);
          g = lerp(g, 36, s * 0.78);
          b = lerp(b, 124, s * 0.65);
        }

        // High bright methane cirrus streaks
        if (turb > 0.64 && Math.abs(lat) < 48) {
          const streak = clamp((turb - 0.64) / 0.2, 0, 1);
          r = lerp(r, 198, streak * 0.72);
          g = lerp(g, 224, streak * 0.72);
          b = lerp(b, 255, streak * 0.72);
        }
        bump = 128 + (band - 0.5) * 18;
      } else if (id === 'pluto') {
        const n1 = fbm3(nx * 2.7 + 7, ny * 2.7 + 2, nz * 2.7 + 3, 5);
        const n2 = fbm3(nx * 8.5, ny * 8.5 + 4, nz * 8.5, 4);
        r = lerp(138, 212, n1);
        g = lerp(104, 186, n1);
        b = lerp(84, 158, n1);

        // Dark reddish-brown Cthulhu Macula band
        const dCth = angularDist(lat, lng, -12, -78);
        if (dCth < 42) {
          const c = smoothstep(1 - dCth / 42) * (0.72 + n2 * 0.35);
          r = lerp(r, 92, c * 0.82);
          g = lerp(g, 56, c * 0.82);
          b = lerp(b, 44, c * 0.8);
        }

        // Iconic bright heart-shaped Tombaugh Regio
        const dL = angularDist(lat, lng, 14, 7);
        const dR = angularDist(lat, lng, 10, 23);
        const dB = angularDist(lat, lng, -2, 14);
        const heart = Math.max(
          dL < 16 ? smoothstep(1 - dL / 16) : 0,
          dR < 15 ? smoothstep(1 - dR / 15) : 0,
          dB < 16 ? smoothstep(1 - dB / 16) : 0
        );
        if (heart > 0) {
          r = lerp(r, 240, heart * 0.88);
          g = lerp(g, 232, heart * 0.86);
          b = lerp(b, 218, heart * 0.85);
        }

        bump = clamp(128 + (n2 - 0.5) * 115 - heart * 30, 0, 255);
      }

      ad[idx] = clamp(Math.round(r), 0, 255);
      ad[idx + 1] = clamp(Math.round(g), 0, 255);
      ad[idx + 2] = clamp(Math.round(b), 0, 255);
      ad[idx + 3] = 255;

      const bi = clamp(Math.round(bump), 0, 255);
      bd[idx] = bi;
      bd[idx + 1] = bi;
      bd[idx + 2] = bi;
      bd[idx + 3] = 255;
    }
  }

  albedoCtx.putImageData(aImg, 0, 0);
  bumpCtx.putImageData(bImg, 0, 0);

  // Stamp realistic impact craters on rocky worlds
  if (id === 'moon') {
    drawCratersOnCanvases(albedoCtx, bumpCtx, w, h, 240, 421, [160, 158, 154], 26);
  } else if (id === 'mercury') {
    drawCratersOnCanvases(albedoCtx, bumpCtx, w, h, 260, 991, [145, 134, 122], 24);
  } else if (id === 'mars') {
    drawCratersOnCanvases(albedoCtx, bumpCtx, w, h, 140, 773, [186, 98, 66], 18);
  } else if (id === 'pluto') {
    drawCratersOnCanvases(albedoCtx, bumpCtx, w, h, 65, 317, [165, 138, 118], 13);
  }

  const result: PlanetTextureSet = {
    albedoCanvas,
    bumpCanvas,
    ringCanvas:
      id === 'saturn'
        ? createRingTexture('saturn')
        : id === 'uranus'
          ? createRingTexture('uranus')
          : undefined,
  };

  cache.set(id, result);
  return result;
}
