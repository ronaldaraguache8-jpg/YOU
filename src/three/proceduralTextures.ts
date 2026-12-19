import * as THREE from 'three';

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export interface GroundTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createGroundTextures(maxAnisotropy: number): GroundTextureSet {
  const size = 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  // Realistic feudal Japanese packed-earth & mineral soil base
  ctx.fillStyle = '#5a4330';
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, size, size);

  // Naturally matte packed earth roughness (bright = matte dry soil)
  rCtx.fillStyle = '#e6e6e6';
  rCtx.fillRect(0, 0, size, size);

  // Layered warm clay, ochre, damp loam & dark humus soil patches (seamless wrap hints)
  for (let i = 0; i < 95; i++) {
    const x = hash2(i * 1.37, 2.91) * size;
    const y = hash2(4.19, i * 2.13) * size;
    const rad = 18 + hash2(i, i * 0.7) * 66;
    const tone = hash2(i * 3.1, 7.7);
    const color =
      tone < 0.3
        ? 'rgba(116, 86, 56, 0.34)' // sunlit sandy clay
        : tone < 0.62
          ? 'rgba(66, 47, 32, 0.4)' // damp rich soil
          : tone < 0.85
            ? 'rgba(92, 68, 46, 0.32)' // packed dirt
            : 'rgba(68, 76, 42, 0.22)'; // subtle dry moss/earth patch

    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = x + ox;
        const py = y + oy;
        if (px + rad < 0 || px - rad > size || py + rad < 0 || py - rad > size) continue;
        const grad = ctx.createRadialGradient(px, py, 2, px, py, rad);
        grad.addColorStop(0, color);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();

        const bGrad = bCtx.createRadialGradient(px, py, 2, px, py, rad);
        bGrad.addColorStop(0, tone < 0.3 ? 'rgba(195,195,195,0.28)' : 'rgba(62,62,62,0.28)');
        bGrad.addColorStop(1, 'rgba(128,128,128,0)');
        bCtx.fillStyle = bGrad;
        bCtx.beginPath();
        bCtx.arc(px, py, rad, 0, Math.PI * 2);
        bCtx.fill();
      }
    }
  }

  // Fine soil clods, grit & sand mineral grain for crisp ground realism up close
  for (let i = 0; i < 18000; i++) {
    const x = hash2(i * 0.73, 1.91) * size;
    const y = hash2(3.17, i * 0.89) * size;
    const n = hash2(x * 0.5, y * 0.5);
    const sz = n > 0.92 ? 2.6 + n * 1.6 : 0.7 + n * 1.6;
    const r = Math.floor(68 + n * 62);
    const g = Math.floor(50 + n * 46);
    const b = Math.floor(34 + n * 31);
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${0.38 + n * 0.34})`;
    ctx.fillRect(x, y, sz, sz);

    const bVal = Math.floor(70 + n * 165);
    bCtx.fillStyle = `rgba(${bVal}, ${bVal}, ${bVal}, 0.52)`;
    bCtx.fillRect(x, y, sz, sz);
  }

  // Distinct scattered pebbles & small field stones with subtle shadows
  for (let i = 0; i < 420; i++) {
    const x = hash2(i * 5.1, 8.3) * size;
    const y = hash2(2.7, i * 6.4) * size;
    const rx = 1.6 + hash2(i, 12.1) * 3.4;
    const ry = rx * (0.62 + hash2(i, 19.3) * 0.42);
    const rot = hash2(i, 23.7) * Math.PI;
    const s = Math.floor(92 + hash2(i, 31.2) * 78);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = 'rgba(28, 19, 13, 0.48)';
    ctx.beginPath();
    ctx.ellipse(0.9, 1.0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgb(${s + 8}, ${s + 1}, ${s - 6})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    bCtx.save();
    bCtx.translate(x, y);
    bCtx.rotate(rot);
    bCtx.fillStyle = `rgb(${Math.min(255, s + 65)}, ${Math.min(255, s + 65)}, ${Math.min(255, s + 65)})`;
    bCtx.beginPath();
    bCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.restore();

    rCtx.save();
    rCtx.translate(x, y);
    rCtx.rotate(rot);
    rCtx.fillStyle = 'rgba(135, 135, 135, 0.72)';
    rCtx.beginPath();
    rCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();
  }

  // Organic sun-baked dirt cracks & subtle hoof/cart compaction creases
  ctx.lineWidth = 1.25;
  bCtx.lineWidth = 2.0;
  for (let i = 0; i < 38; i++) {
    let x = hash2(i * 9.3, 4.1) * size;
    let y = hash2(1.4, i * 8.7) * size;
    ctx.strokeStyle = 'rgba(34, 23, 15, 0.42)';
    bCtx.strokeStyle = 'rgba(22, 22, 22, 0.78)';
    ctx.beginPath();
    bCtx.beginPath();
    ctx.moveTo(x, y);
    bCtx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (hash2(i * 3 + s, 11.7) - 0.5) * 44;
      y += (hash2(7.3, i * 5 + s) - 0.5) * 44;
      ctx.lineTo(x, y);
      bCtx.lineTo(x, y);
    }
    ctx.stroke();
    bCtx.stroke();
  }

  // Fine dried grass blades & organic straw flecks baked into soil
  for (let i = 0; i < 240; i++) {
    const x = hash2(i * 2.3, 17.1) * size;
    const y = hash2(14.6, i * 3.7) * size;
    const ang = hash2(i, 41.2) * Math.PI * 2;
    const len = 3 + hash2(i, 52.8) * 7;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(132, 112, 62, 0.45)' : 'rgba(72, 82, 42, 0.42)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Subtle damp muddy footprints / dark wet soil patches reflecting sunlight
  for (let i = 0; i < 6; i++) {
    const x = hash2(i * 7.7, 91.3) * size;
    const y = hash2(63.1, i * 4.9) * size;
    const rx = 24 + hash2(i, 71.1) * 44;
    const ry = 18 + hash2(i, 82.4) * 32;

    const pGrad = rCtx.createRadialGradient(x, y, 4, x, y, rx);
    pGrad.addColorStop(0, 'rgba(38, 38, 38, 0.85)');
    pGrad.addColorStop(0.65, 'rgba(105, 105, 105, 0.65)');
    pGrad.addColorStop(1, 'rgba(230, 230, 230, 0)');
    rCtx.save();
    rCtx.translate(x, y);
    rCtx.scale(1, ry / rx);
    rCtx.translate(-x, -y);
    rCtx.fillStyle = pGrad;
    rCtx.beginPath();
    rCtx.arc(x, y, rx, 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();

    const aGrad = ctx.createRadialGradient(x, y, 4, x, y, rx);
    aGrad.addColorStop(0, 'rgba(38, 26, 18, 0.5)');
    aGrad.addColorStop(1, 'rgba(38, 26, 18, 0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.translate(-x, -y);
    ctx.fillStyle = aGrad;
    ctx.beginPath();
    ctx.arc(x, y, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const configure = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 16);
    tex.anisotropy = maxAnisotropy;
    return tex;
  };

  const map = configure(albedoCanvas, true);
  const bumpMap = configure(bumpCanvas, false);
  const roughnessMap = configure(roughCanvas, false);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createConcreteTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  ctx.fillStyle = '#474240';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const shade = 48 + Math.floor(Math.random() * 52);
    ctx.fillStyle = `rgba(${shade + 4}, ${shade + 1}, ${shade}, 0.48)`;
    ctx.fillRect(x, y, 2, 2);

    const bShade = 80 + Math.floor(Math.random() * 110);
    bCtx.fillStyle = `rgba(${bShade}, ${bShade}, ${bShade}, 0.45)`;
    bCtx.fillRect(x, y, 2, 2);
  }

  // Subtle horizontal concrete formwork seams
  ctx.strokeStyle = 'rgba(20, 18, 17, 0.5)';
  ctx.lineWidth = 2;
  bCtx.strokeStyle = 'rgba(25, 25, 25, 0.75)';
  bCtx.lineWidth = 2.5;
  for (const y of [64, 128, 192]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(size, y);
    bCtx.stroke();
  }

  // Weathered crimson band near top edge
  ctx.fillStyle = 'rgba(155, 28, 34, 0.78)';
  ctx.fillRect(0, 20, size, 12);

  // Rain grime & moss streaks down wall
  for (let i = 0; i < 24; i++) {
    const x = Math.random() * size;
    const w = 4 + Math.random() * 16;
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, 'rgba(12, 10, 10, 0.42)');
    grad.addColorStop(0.55, 'rgba(18, 22, 16, 0.16)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, w, size * (0.45 + Math.random() * 0.5));
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

export function createMetalBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Brushed directional metal micro-scratches
  for (let i = 0; i < 1200; i++) {
    const y = Math.random() * size;
    const x = Math.random() * size;
    const len = 14 + Math.random() * 68;
    const v = 90 + Math.floor(Math.random() * 90);
    ctx.strokeStyle = `rgba(${v}, ${v}, ${v}, 0.35)`;
    ctx.lineWidth = Math.random() * 1.4 + 0.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + (Math.random() - 0.5) * 4);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Photorealistic cinematic sunset-storm sky (deep twilight blue zenith -> warm amber/crimson horizon)
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0.0, '#0d1522');
  grad.addColorStop(0.24, '#1b2434');
  grad.addColorStop(0.42, '#4a2630');
  grad.addColorStop(0.51, '#b84c35');
  grad.addColorStop(0.56, '#ea9251');
  grad.addColorStop(0.61, '#8c2b28');
  grad.addColorStop(0.70, '#2a1618');
  grad.addColorStop(1.0, '#120d0e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Soft glowing low sun piercing the horizon
  const sunX = canvas.width * 0.52;
  const sunY = canvas.height * 0.525;
  const sunHalo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 220);
  sunHalo.addColorStop(0, 'rgba(255, 244, 214, 0.98)');
  sunHalo.addColorStop(0.12, 'rgba(255, 204, 138, 0.72)');
  sunHalo.addColorStop(0.42, 'rgba(218, 92, 54, 0.28)');
  sunHalo.addColorStop(1, 'rgba(218, 92, 54, 0)');
  ctx.fillStyle = sunHalo;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 220, 0, Math.PI * 2);
  ctx.fill();

  // Layered realistic storm/cumulus clouds with warm sunlit undersides
  for (let i = 0; i < 85; i++) {
    const x = Math.random() * canvas.width;
    const y = 70 + Math.random() * 200;
    const w = 90 + Math.random() * 210;
    const h = 14 + Math.random() * 34;

    const lit = y > 175 && Math.abs(x - sunX) < 340;
    const cloudGrad = ctx.createRadialGradient(x, y, 4, x, y, w * 0.5);
    if (lit) {
      cloudGrad.addColorStop(0, 'rgba(235, 138, 86, 0.28)');
      cloudGrad.addColorStop(0.55, 'rgba(92, 42, 46, 0.35)');
      cloudGrad.addColorStop(1, 'rgba(30, 18, 22, 0)');
    } else {
      cloudGrad.addColorStop(0, 'rgba(22, 24, 34, 0.45)');
      cloudGrad.addColorStop(1, 'rgba(22, 24, 34, 0)');
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, h / (w * 0.5));
    ctx.translate(-x, -y);
    ctx.fillStyle = cloudGrad;
    ctx.beginPath();
    ctx.arc(x, y, w * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createEmberParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 220, 165, 1)');
  grad.addColorStop(0.4, 'rgba(239, 98, 52, 0.85)');
  grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMuscleSkinTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  // Rich bronze-ash athletic human skin tone
  ctx.fillStyle = '#735346';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Fine skin pore micro-texture
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = Math.random();
    ctx.fillStyle = v > 0.5 ? 'rgba(148, 108, 88, 0.24)' : 'rgba(62, 40, 34, 0.25)';
    ctx.fillRect(x, y, 2.4, 2.4);
    const bv = Math.floor(108 + v * 48);
    bCtx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.25)`;
    bCtx.fillRect(x, y, 2, 2);
  }

  // Subtle muscle definition & dried crimson battle smears
  for (let i = 0; i < 22; i++) {
    const x = Math.random() * size;
    const grad = ctx.createLinearGradient(x - 16, 0, x + 16, 0);
    grad.addColorStop(0, 'rgba(40, 22, 18, 0)');
    grad.addColorStop(0.5, 'rgba(40, 22, 18, 0.26)');
    grad.addColorStop(1, 'rgba(40, 22, 18, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - 16, 0, 32, size);
  }

  for (let i = 0; i < 16; i++) {
    const x = Math.random() * size;
    const w = 5 + Math.random() * 14;
    const len = 120 + Math.random() * 340;
    const grad = ctx.createLinearGradient(0, 0, 0, len);
    grad.addColorStop(0, 'rgba(128, 12, 18, 0.84)');
    grad.addColorStop(0.68, 'rgba(160, 18, 22, 0.68)');
    grad.addColorStop(1, 'rgba(108, 10, 14, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, w, len);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

export function createFlowingBloodTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Seamless looping vertical crimson blood streams that flow down the body
  const streamCount = 24;
  for (let i = 0; i < streamCount; i++) {
    const bx = (i / streamCount) * size + (Math.random() - 0.5) * 8;
    const sy = Math.random() * size;
    const len = 68 + Math.random() * 145;
    const w = 3.5 + Math.random() * 7.5;

    const drawStream = (oy: number) => {
      const grad = ctx.createLinearGradient(0, oy, 0, oy + len);
      grad.addColorStop(0, 'rgba(120, 8, 12, 0)');
      grad.addColorStop(0.2, 'rgba(155, 14, 18, 0.9)');
      grad.addColorStop(0.75, 'rgba(205, 18, 24, 0.95)');
      grad.addColorStop(0.95, 'rgba(240, 34, 38, 0.98)');
      grad.addColorStop(1, 'rgba(130, 10, 14, 0)');
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(bx - w * 0.42, oy);
      ctx.quadraticCurveTo(bx + (Math.random() - 0.5) * 6, oy + len * 0.5, bx + w * 0.55, oy + len * 0.88);
      ctx.arc(bx, oy + len * 0.88, w * 0.55, 0, Math.PI, false);
      ctx.closePath();
      ctx.fill();

      // Glossy specular wet drop highlight
      ctx.fillStyle = 'rgba(255, 140, 140, 0.6)';
      ctx.beginPath();
      ctx.arc(bx - w * 0.14, oy + len * 0.85, Math.max(1.1, w * 0.2), 0, Math.PI * 2);
      ctx.fill();
    };

    drawStream(sy);
    drawStream(sy - size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createWovenFabricTextures(
  maxAnisotropy: number,
  baseRgb: [number, number, number],
  wearRgb: [number, number, number],
  repeatX = 3,
  repeatY = 3
): PBRTextureSet {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bCtx = b.getContext('2d')!;

  const r = document.createElement('canvas');
  r.width = size;
  r.height = size;
  const rCtx = r.getContext('2d')!;

  const [br, bg, bb] = baseRgb;
  ctx.fillStyle = `rgb(${br}, ${bg}, ${bb})`;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d8d8d8';
  rCtx.fillRect(0, 0, size, size);

  // Fine crosshatch linen/cotton warp and weft threads
  const step = 4;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const checker = ((x / step) + (y / step)) % 2 === 0;
      const n = hash2(x * 0.37, y * 0.53);
      const lift = (checker ? 10 : -9) + (n - 0.5) * 14;
      ctx.fillStyle = `rgb(${Math.max(0, Math.min(255, Math.round(br + lift)))},${Math.max(0, Math.min(255, Math.round(bg + lift)))},${Math.max(0, Math.min(255, Math.round(bb + lift)))})`;
      ctx.fillRect(x, y, step, step);

      const bv = Math.max(0, Math.min(255, Math.round(128 + (checker ? 42 : -36) + (n - 0.5) * 32)));
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, y, step, step);
    }
  }

  // Soft woven slub threads (authentic hand-loomed Japanese indigo linen)
  for (let i = 0; i < 420; i++) {
    const horiz = Math.random() > 0.45;
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 18 + Math.random() * 88;
    const bright = Math.random() > 0.5;
    ctx.fillStyle = bright
      ? `rgba(${Math.min(255, br + 28)}, ${Math.min(255, bg + 30)}, ${Math.min(255, bb + 36)}, 0.16)`
      : `rgba(${Math.max(0, br - 20)}, ${Math.max(0, bg - 20)}, ${Math.max(0, bb - 18)}, 0.2)`;
    ctx.fillRect(x, y, horiz ? len : 2, horiz ? 2 : len);
  }

  // Subtle soft vertical cloth creases & weathering patches
  const [wr, wg, wb] = wearRgb;
  for (let i = 0; i < 24; i++) {
    const cx = Math.random() * size;
    const w = 16 + Math.random() * 44;
    const grad = ctx.createLinearGradient(cx - w, 0, cx + w, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.5, i % 2 === 0 ? 'rgba(0,0,0,0.22)' : `rgba(${wr},${wg},${wb},0.16)`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - w, 0, w * 2, size);

    const bGrad = bCtx.createLinearGradient(cx - w, 0, cx + w, 0);
    bGrad.addColorStop(0, 'rgba(128,128,128,0)');
    bGrad.addColorStop(0.5, i % 2 === 0 ? 'rgba(55,55,55,0.45)' : 'rgba(195,195,195,0.35)');
    bGrad.addColorStop(1, 'rgba(128,128,128,0)');
    bCtx.fillStyle = bGrad;
    bCtx.fillRect(cx - w, 0, w * 2, size);
  }

  // Subtle damp rain patches lowering roughness for cinematic light catch
  for (let i = 0; i < 12; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rad = 28 + Math.random() * 76;
    const rg = rCtx.createRadialGradient(x, y, 4, x, y, rad);
    rg.addColorStop(0, 'rgba(92,92,92,0.58)');
    rg.addColorStop(1, 'rgba(216,216,216,0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(x, y, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  const wrap = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAnisotropy;
    return tex;
  };

  const map = wrap(c, true);
  const bumpMap = wrap(b, false);
  const roughnessMap = wrap(r, false);
  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createLeatherTextures(
  maxAnisotropy: number,
  baseRgb: [number, number, number] = [48, 34, 26]
): PBRTextureSet {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bCtx = b.getContext('2d')!;
  const r = document.createElement('canvas');
  r.width = size;
  r.height = size;
  const rCtx = r.getContext('2d')!;

  const [br, bg, bb] = baseRgb;
  ctx.fillStyle = `rgb(${br},${bg},${bb})`;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#929292';
  rCtx.fillRect(0, 0, size, size);

  // Organic pebbled leather grain
  for (let i = 0; i < 1900; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rad = 1.6 + Math.random() * 2.8;
    const v = hash2(x, y);
    const delta = Math.round((v - 0.5) * 26);
    ctx.fillStyle = `rgba(${Math.max(0, br + delta)},${Math.max(0, bg + delta)},${Math.max(0, bb + delta)},0.55)`;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();

    const bv = Math.round(92 + v * 92);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.55)`;
    bCtx.beginPath();
    bCtx.arc(x, y, rad, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Scuff & oiled crease highlights
  for (let i = 0; i < 36; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 18 + Math.random() * 52;
    const ang = (Math.random() - 0.5) * Math.PI;
    ctx.strokeStyle = 'rgba(110, 82, 62, 0.24)';
    ctx.lineWidth = 1 + Math.random();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();

    rCtx.strokeStyle = 'rgba(48,48,48,0.45)';
    rCtx.lineWidth = 2;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    rCtx.stroke();
  }

  // Stitched border seam lines
  ctx.strokeStyle = 'rgba(148, 120, 88, 0.5)';
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 1.6;
  ctx.strokeRect(8, 8, size - 16, size - 16);

  const wrap = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = maxAnisotropy;
    return tex;
  };
  const map = wrap(c, true);
  const bumpMap = wrap(b, false);
  const roughnessMap = wrap(r, false);
  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createHumanSkinTextures(maxAnisotropy: number): PBRTextureSet {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bCtx = b.getContext('2d')!;
  const r = document.createElement('canvas');
  r.width = size;
  r.height = size;
  const rCtx = r.getContext('2d')!;

  // Natural realistic warm East Asian / sun-weathered traveler skin tone
  ctx.fillStyle = '#c89b7e';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#a8a8a8';
  rCtx.fillRect(0, 0, size, size);

  // Subtle subsurface warmth gradients (cheeks/ears/forehead realism)
  for (let i = 0; i < 36; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rad = 24 + Math.random() * 68;
    const warm = i % 2 === 0;
    const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
    g.addColorStop(0, warm ? 'rgba(182, 118, 92, 0.16)' : 'rgba(218, 182, 152, 0.14)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine realistic human skin pores & micro-texture
  for (let i = 0; i < 9500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = hash2(x * 1.13, y * 0.91);
    ctx.fillStyle = v > 0.5 ? 'rgba(224, 185, 158, 0.14)' : 'rgba(128, 86, 66, 0.14)';
    ctx.fillRect(x, y, 1.8, 1.8);
    const bv = Math.round(112 + v * 34);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.28)`;
    bCtx.fillRect(x, y, 1.8, 1.8);
  }

  // Natural oil sheen variation (subtle realistic skin glow)
  for (let i = 0; i < 16; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rad = 18 + Math.random() * 44;
    const rg = rCtx.createRadialGradient(x, y, 2, x, y, rad);
    rg.addColorStop(0, 'rgba(110,110,110,0.45)');
    rg.addColorStop(1, 'rgba(168,168,168,0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(x, y, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  const wrap = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = maxAnisotropy;
    return tex;
  };
  const map = wrap(c, true);
  const bumpMap = wrap(b, false);
  const roughnessMap = wrap(r, false);
  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createHairStrandsTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const bCtx = b.getContext('2d')!;

  ctx.fillStyle = '#121011';
  ctx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#606060';
  bCtx.fillRect(0, 0, w, h);

  // Fine directional dark hair strands with subtle specular highlights
  for (let i = 0; i < 640; i++) {
    const x = Math.random() * w;
    const tone = 10 + Math.floor(Math.random() * 34);
    ctx.strokeStyle = `rgb(${tone + 2}, ${tone}, ${tone + 1})`;
    ctx.lineWidth = 0.8 + Math.random() * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(
      x + (Math.random() - 0.5) * 14,
      h * 0.33,
      x + (Math.random() - 0.5) * 14,
      h * 0.66,
      x + (Math.random() - 0.5) * 10,
      h
    );
    ctx.stroke();

    const bv = Math.min(255, 80 + tone * 4);
    bCtx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.lineWidth = 1.2;
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

export function createDamascusSteelTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const w = 512;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const bCtx = b.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#727880');
  grad.addColorStop(0.55, '#cfd6de');
  grad.addColorStop(0.75, '#f2f6fa');
  grad.addColorStop(1.0, '#ffffff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // Folded tamahagane wave grain
  for (let i = 0; i < 48; i++) {
    const baseY = (i / 48) * h;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(95, 102, 112, 0.28)' : 'rgba(248, 250, 255, 0.34)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const y = baseY + Math.sin(x * 0.04 + i * 0.7) * 4.5 + Math.cos(x * 0.09 - i) * 2.1;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    bCtx.strokeStyle = i % 2 === 0 ? 'rgba(110,110,110,0.4)' : 'rgba(155,155,155,0.4)';
    bCtx.lineWidth = 1.2;
    bCtx.stroke();
  }

  // Authentic bright wavy Hamon temper line along the cutting edge
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 6) {
    const y = h * 0.74 + Math.sin(x * 0.055) * 6 + Math.sin(x * 0.14) * 3;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

export function createTsukaWrapTexture(maxAnisotropy: number, cordHex = '#19181b'): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  // Pale ray-skin (samegawa) pebbled base showing through diamond windows
  ctx.fillStyle = '#c2b9a5';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = 'rgba(245, 240, 228, 0.72)';
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Diagonal braided silk tsuka-ito diamond wrap
  ctx.strokeStyle = cordHex;
  ctx.lineWidth = 22;
  const step = 64;
  for (let i = -size; i < size * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + size, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 4);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createRopeObiTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bCtx = b.getContext('2d')!;

  ctx.fillStyle = '#78181f';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Diagonal twisted cotton rope strands
  const step = 28;
  for (let i = -size; i < size * 2; i += step) {
    const grad = ctx.createLinearGradient(i, 0, i + step, 0);
    grad.addColorStop(0, '#440c11');
    grad.addColorStop(0.5, '#a8262e');
    grad.addColorStop(1, '#3b0a0e');
    ctx.strokeStyle = grad;
    ctx.lineWidth = step * 0.78;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size * 0.45, size);
    ctx.stroke();

    bCtx.strokeStyle = '#d4d4d4';
    bCtx.lineWidth = step * 0.5;
    bCtx.beginPath();
    bCtx.moveTo(i, 0);
    bCtx.lineTo(i + size * 0.45, size);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 1);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(6, 1);
  bumpMap.anisotropy = maxAnisotropy;

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}
