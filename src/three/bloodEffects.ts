import * as THREE from 'three';

export interface BloodSystem {
  spawnBurst: (
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirZ: number,
    count: number,
    intensity?: number
  ) => void;
  spawnDrip: (x: number, y: number, z: number, count?: number) => void;
  spawnPool: (x: number, z: number, targetRadius: number) => number;
  growPool: (poolIndex: number, targetRadius: number) => void;
  update: (dt: number) => void;
  reset: () => void;
  dispose: () => void;
}

const MAX_DROPLETS = 220;
const MAX_POOLS = 64;

const _dummy = new THREE.Object3D();
const _velDir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _color = new THREE.Color();

function createBloodSplatterTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const cx = size * 0.5;
    const cy = size * 0.5;

    // Deep coagulated center fading to fresh wet crimson edge
    const grad = ctx.createRadialGradient(cx, cy, size * 0.04, cx, cy, size * 0.36);
    grad.addColorStop(0, 'rgba(62, 6, 8, 0.96)');
    grad.addColorStop(0.55, 'rgba(118, 12, 16, 0.92)');
    grad.addColorStop(0.84, 'rgba(148, 16, 20, 0.68)');
    grad.addColorStop(1, 'rgba(92, 8, 12, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.38, 0, Math.PI * 2);
    ctx.fill();

    // Irregular organic splatter lobes
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2 + (rand() - 0.5) * 0.25;
      const dist = size * (0.14 + rand() * 0.23);
      const r = size * (0.03 + rand() * 0.085);
      const lx = cx + Math.cos(angle) * dist;
      const ly = cy + Math.sin(angle) * dist;
      const g = ctx.createRadialGradient(lx, ly, r * 0.1, lx, ly, r);
      g.addColorStop(0, `rgba(${85 + Math.floor(rand() * 48)}, 10, 14, ${0.72 + rand() * 0.24})`);
      g.addColorStop(1, 'rgba(72, 6, 10, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(lx, ly, r * (0.8 + rand() * 0.6), r * (0.7 + rand() * 0.5), angle, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fine satellite droplets
    for (let i = 0; i < 26; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = size * (0.32 + rand() * 0.15);
      const r = size * (0.008 + rand() * 0.02);
      ctx.fillStyle = `rgba(${110 + Math.floor(rand() * 45)}, 12, 16, ${0.55 + rand() * 0.35})`;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(angle) * dist, cy + Math.sin(angle) * dist, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBloodSystem(scene: THREE.Scene): BloodSystem {
  const dropletGeo = new THREE.SphereGeometry(0.055, 6, 5);
  const dropletMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.18,
    metalness: 0.08,
  });
  const dropletMesh = new THREE.InstancedMesh(dropletGeo, dropletMat, MAX_DROPLETS);
  dropletMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dropletMesh.frustumCulled = false;

  const px = new Float32Array(MAX_DROPLETS);
  const py = new Float32Array(MAX_DROPLETS);
  const pz = new Float32Array(MAX_DROPLETS);
  const vx = new Float32Array(MAX_DROPLETS);
  const vy = new Float32Array(MAX_DROPLETS);
  const vz = new Float32Array(MAX_DROPLETS);
  const life = new Float32Array(MAX_DROPLETS);
  const maxLife = new Float32Array(MAX_DROPLETS);
  const baseScale = new Float32Array(MAX_DROPLETS);

  _dummy.position.set(0, -50, 0);
  _dummy.scale.setScalar(0.001);
  _dummy.updateMatrix();
  for (let i = 0; i < MAX_DROPLETS; i++) {
    dropletMesh.setMatrixAt(i, _dummy.matrix);
    _color.setHSL(0.99, 0.92, 0.18 + (i % 5) * 0.025);
    dropletMesh.setColorAt(i, _color);
  }
  dropletMesh.instanceMatrix.needsUpdate = true;
  if (dropletMesh.instanceColor) dropletMesh.instanceColor.needsUpdate = true;
  scene.add(dropletMesh);

  // Persistent ground blood pools & splatters
  const splatterTex = createBloodSplatterTexture();
  const poolGeo = new THREE.PlaneGeometry(2, 2);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshStandardMaterial({
    map: splatterTex,
    transparent: true,
    depthWrite: false,
    roughness: 0.14,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    opacity: 0.92,
  });
  const poolMesh = new THREE.InstancedMesh(poolGeo, poolMat, MAX_POOLS);
  poolMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  poolMesh.frustumCulled = false;

  const poolX = new Float32Array(MAX_POOLS);
  const poolZ = new Float32Array(MAX_POOLS);
  const poolRot = new Float32Array(MAX_POOLS);
  const poolRadius = new Float32Array(MAX_POOLS);
  const poolTarget = new Float32Array(MAX_POOLS);
  const poolAge = new Float32Array(MAX_POOLS);
  const poolActive = new Uint8Array(MAX_POOLS);

  for (let i = 0; i < MAX_POOLS; i++) {
    poolMesh.setMatrixAt(i, _dummy.matrix);
  }
  poolMesh.instanceMatrix.needsUpdate = true;
  scene.add(poolMesh);

  let dropletCursor = 0;
  let poolCursor = 0;
  let activeDroplets = 0;
  let poolsDirty = false;

  const emitDroplet = (
    x: number,
    y: number,
    z: number,
    dvx: number,
    dvy: number,
    dvz: number,
    size: number,
    ttl: number
  ) => {
    const i = dropletCursor;
    dropletCursor = (dropletCursor + 1) % MAX_DROPLETS;
    if (life[i] <= 0) activeDroplets++;
    px[i] = x;
    py[i] = y;
    pz[i] = z;
    vx[i] = dvx;
    vy[i] = dvy;
    vz[i] = dvz;
    life[i] = ttl;
    maxLife[i] = ttl;
    baseScale[i] = size;
  };

  const spawnPool = (x: number, z: number, targetRadius: number): number => {
    const i = poolCursor;
    poolCursor = (poolCursor + 1) % MAX_POOLS;
    poolX[i] = x;
    poolZ[i] = z;
    poolRot[i] = Math.random() * Math.PI * 2;
    poolRadius[i] = Math.max(0.18, targetRadius * 0.35);
    poolTarget[i] = targetRadius;
    poolAge[i] = 0;
    poolActive[i] = 1;
    poolsDirty = true;
    return i;
  };

  const growPool = (poolIndex: number, targetRadius: number) => {
    if (poolIndex < 0 || poolIndex >= MAX_POOLS || !poolActive[poolIndex]) return;
    if (targetRadius > poolTarget[poolIndex]) {
      poolTarget[poolIndex] = Math.min(2.1, targetRadius);
    }
  };

  const spawnBurst = (
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirZ: number,
    count: number,
    intensity = 1.0
  ) => {
    const len = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / len;
    const nz = dirZ / len;
    for (let k = 0; k < count; k++) {
      const spread = (Math.random() - 0.5) * 1.45;
      const cos = Math.cos(spread);
      const sin = Math.sin(spread);
      const bx = nx * cos - nz * sin;
      const bz = nx * sin + nz * cos;
      const speed = (2.1 + Math.random() * 4.8) * intensity;
      emitDroplet(
        x + (Math.random() - 0.5) * 0.24,
        y + (Math.random() - 0.5) * 0.24,
        z + (Math.random() - 0.5) * 0.24,
        bx * speed,
        (1.4 + Math.random() * 3.6) * intensity,
        bz * speed,
        0.55 + Math.random() * 0.95,
        0.48 + Math.random() * 0.48
      );
    }
    // Small splash decal landing behind/under the cut
    spawnPool(
      x + nx * (0.25 + Math.random() * 0.7),
      z + nz * (0.25 + Math.random() * 0.7),
      (0.32 + Math.random() * 0.28) * Math.min(1.5, intensity)
    );
  };

  const spawnDrip = (x: number, y: number, z: number, count = 2) => {
    for (let k = 0; k < count; k++) {
      emitDroplet(
        x + (Math.random() - 0.5) * 0.28,
        y + (Math.random() - 0.5) * 0.14,
        z + (Math.random() - 0.5) * 0.28,
        (Math.random() - 0.5) * 0.65,
        -0.3 + Math.random() * 0.65,
        (Math.random() - 0.5) * 0.65,
        0.42 + Math.random() * 0.42,
        0.45 + Math.random() * 0.35
      );
    }
  };

  const update = (dt: number) => {
    if (activeDroplets > 0) {
      let remaining = 0;
      for (let i = 0; i < MAX_DROPLETS; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        if (life[i] <= 0) {
          _dummy.position.set(0, -50, 0);
          _dummy.scale.setScalar(0.001);
          _dummy.updateMatrix();
          dropletMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        remaining++;
        vy[i] -= 15.5 * dt;
        px[i] += vx[i] * dt;
        py[i] += vy[i] * dt;
        pz[i] += vz[i] * dt;
        if (py[i] <= 0.03) {
          py[i] = 0.03;
          vx[i] *= 0.25;
          vz[i] *= 0.25;
          vy[i] = 0;
          life[i] = Math.min(life[i], 0.12);
        }

        const t = life[i] / maxLife[i];
        const speed = Math.hypot(vx[i], vy[i], vz[i]);
        const s = baseScale[i] * (0.45 + t * 0.65);
        _dummy.position.set(px[i], py[i], pz[i]);
        if (speed > 0.3) {
          _velDir.set(vx[i] / speed, vy[i] / speed, vz[i] / speed);
          _quat.setFromUnitVectors(_up, _velDir);
          _dummy.quaternion.copy(_quat);
          // Stretch droplets along flight path for realistic liquid spray
          _dummy.scale.set(s * 0.65, s * Math.min(3.4, 1.0 + speed * 0.32), s * 0.65);
        } else {
          _dummy.quaternion.identity();
          _dummy.scale.set(s * 1.4, s * 0.35, s * 1.4);
        }
        _dummy.updateMatrix();
        dropletMesh.setMatrixAt(i, _dummy.matrix);
      }
      activeDroplets = remaining;
      dropletMesh.instanceMatrix.needsUpdate = true;
    }

    // Smoothly expand active ground pools and slowly fade very old splatters
    let anyPoolUpdated = poolsDirty;
    for (let i = 0; i < MAX_POOLS; i++) {
      if (!poolActive[i]) continue;
      poolAge[i] += dt;
      if (poolRadius[i] < poolTarget[i] - 0.005) {
        poolRadius[i] = THREE.MathUtils.damp(poolRadius[i], poolTarget[i], 2.2, dt);
        anyPoolUpdated = true;
      }
      if (poolAge[i] > 26) {
        const fade = Math.max(0, 1 - (poolAge[i] - 26) / 6);
        if (fade <= 0.01) {
          poolActive[i] = 0;
          _dummy.position.set(0, -50, 0);
          _dummy.scale.setScalar(0.001);
          _dummy.updateMatrix();
          poolMesh.setMatrixAt(i, _dummy.matrix);
          anyPoolUpdated = true;
          continue;
        }
        _dummy.position.set(poolX[i], 0.025 + (i % 7) * 0.0012, poolZ[i]);
        _dummy.rotation.set(0, poolRot[i], 0);
        _dummy.scale.set(poolRadius[i] * fade, 1, poolRadius[i] * fade);
        _dummy.updateMatrix();
        poolMesh.setMatrixAt(i, _dummy.matrix);
        anyPoolUpdated = true;
      } else if (anyPoolUpdated || poolAge[i] < 0.05) {
        _dummy.position.set(poolX[i], 0.025 + (i % 7) * 0.0012, poolZ[i]);
        _dummy.rotation.set(0, poolRot[i], 0);
        _dummy.scale.set(poolRadius[i], 1, poolRadius[i]);
        _dummy.updateMatrix();
        poolMesh.setMatrixAt(i, _dummy.matrix);
      }
    }
    if (anyPoolUpdated) {
      poolMesh.instanceMatrix.needsUpdate = true;
      poolsDirty = false;
    }
  };

  const reset = () => {
    _dummy.position.set(0, -50, 0);
    _dummy.scale.setScalar(0.001);
    _dummy.updateMatrix();
    for (let i = 0; i < MAX_DROPLETS; i++) {
      life[i] = 0;
      dropletMesh.setMatrixAt(i, _dummy.matrix);
    }
    activeDroplets = 0;
    dropletMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MAX_POOLS; i++) {
      poolActive[i] = 0;
      poolRadius[i] = 0;
      poolTarget[i] = 0;
      poolAge[i] = 0;
      poolMesh.setMatrixAt(i, _dummy.matrix);
    }
    poolsDirty = false;
    poolMesh.instanceMatrix.needsUpdate = true;
  };

  const dispose = () => {
    scene.remove(dropletMesh);
    scene.remove(poolMesh);
    dropletGeo.dispose();
    dropletMat.dispose();
    poolGeo.dispose();
    poolMat.dispose();
    splatterTex.dispose();
  };

  return { spawnBurst, spawnDrip, spawnPool, growPool, update, reset, dispose };
}
