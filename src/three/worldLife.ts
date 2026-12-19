import * as THREE from 'three';
import { createHairStrandsTexture, createHumanSkinTextures } from './proceduralTextures';
import { playCivilianCry, playHoofStep, playSamuraiSwing } from '../utils/audio';
import { BloodSystem } from './bloodEffects';

export interface VillagerHitResult {
  connected: boolean;
  anyCrit: boolean;
  anyFatal: boolean;
  hits: { sx: number; sy: number; dmg: number; isCrit: boolean; killed: boolean; weaponLabel?: string }[];
}

export interface WorldLifeSystem {
  update: (
    dt: number,
    playerX: number,
    playerZ: number,
    playerY: number,
    combatActive: boolean,
    combatX: number,
    combatZ: number,
    muted: boolean,
    blood: BloodSystem,
    resolveCollisions: (x: number, z: number, radius: number) => { x: number; z: number },
    onPlayerDamaged: (dmg: number, dirX: number, dirZ: number) => void
  ) => void;
  hitVillagers: (
    playerX: number,
    playerZ: number,
    playerYaw: number,
    playerPitch: number,
    combo: 0 | 1 | 2,
    bodyDmg: number,
    headDmg: number,
    camera: THREE.Camera,
    blood: BloodSystem
  ) => VillagerHitResult;
  findNearestMountableHorse: (playerX: number, playerZ: number, maxDist?: number) => { id: number; dist: number } | null;
  mountHorse: (id: number) => boolean;
  dismountHorse: (id: number, x: number, z: number, playerYaw: number) => void;
  updateMountedHorse: (id: number, dt: number, x: number, z: number, playerYaw: number, speed: number, muted: boolean) => void;
  findNearestCarriage: (playerX: number, playerZ: number, maxDist?: number) => { id: number; dist: number } | null;
  mountCarriage: (id: number) => boolean;
  dismountCarriage: (id: number, x: number, z: number, playerYaw: number) => void;
  updateMountedCarriage: (id: number, dt: number, x: number, z: number, playerYaw: number, speed: number, muted: boolean) => void;
  reset: () => void;
  dispose: () => void;
}

interface HorseRig {
  group: THREE.Group;
  legs: THREE.Group[];
  headPivot: THREE.Group;
  tailPivot: THREE.Group;
  phase: number;
}

interface ParkedHorse {
  id: number;
  rig: HorseRig;
  x: number;
  z: number;
  rotY: number;
  homeX: number;
  homeZ: number;
  homeRotY: number;
  mounted: boolean;
  hoofTimer: number;
}

interface MovingCarriage {
  id: number;
  group: THREE.Group;
  horse: HorseRig;
  driverMesh: THREE.Group;
  wheels: THREE.Group[];
  waypoints: [number, number][];
  wpIndex: number;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  yaw: number;
  speed: number;
  hoofTimer: number;
  mounted: boolean;
  playerDriven: boolean;
}

interface NpcRider {
  group: THREE.Group;
  horse: HorseRig;
  waypoints: [number, number][];
  wpIndex: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  hoofTimer: number;
}

interface FishermanActor {
  group: THREE.Group;
  rodPivot: THREE.Group;
  phase: number;
}

interface VillagerActor {
  id: number;
  group: THREE.Group;
  bodyPivot: THREE.Group;
  torsoMesh: THREE.Mesh;
  baseColor: number;
  legL: THREE.Group;
  legR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  basketMesh: THREE.Mesh | null;
  weaponType: 'broom' | 'katana';
  weaponGroup: THREE.Group;
  hpBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  targetX: number;
  targetZ: number;
  yaw: number;
  speed: number;
  phase: number;
  pauseTimer: number;
  fleeTimer: number;
  cryCooldown: number;
  // Combat & human health state
  hp: number;
  maxHp: number;
  lifeState: 'alive' | 'dying' | 'dead';
  provoked: boolean;
  flashTimer: number;
  staggerTimer: number;
  hitDirX: number;
  hitDirZ: number;
  attackTimer: number;
  attackCooldown: number;
  attackDidHit: boolean;
  deathTimer: number;
  deathDir: number;
  deathPoolIdx: number;
  respawnTimer: number;
}

const HORSE_COATS = [0x4a2e1d, 0x261c17, 0x7a5134, 0x8f8276];
const VILLAGER_KIMONOS = [0x7e6b53, 0x4b5c6b, 0x5c684b, 0x8f5b3a, 0x6c545b, 0x8b7e66];

function buildHorse(coatHex: number, leatherMat: THREE.MeshStandardMaterial, hairMat: THREE.MeshStandardMaterial): HorseRig {
  const group = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.72, metalness: 0.04 });
  const hoofMat = new THREE.MeshStandardMaterial({ color: 0x161210, roughness: 0.55 });

  // Muscular barrel torso
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 1.18, 8, 12), coatMat);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 1.24, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Neck + sculpted head & muzzle + ears + mane
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.44, 0.72);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.27, 0.78, 10), coatMat);
  neck.position.set(0, 0.26, 0.2);
  neck.rotation.x = 0.58;
  neck.castShadow = true;

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.44), coatMat);
  skull.position.set(0, 0.5, 0.48);
  skull.rotation.x = 0.48;
  const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.18, 0.26), coatMat);
  muzzle.position.set(0, 0.36, 0.68);
  muzzle.rotation.x = 0.48;

  const earL = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 6), coatMat);
  earL.position.set(-0.08, 0.69, 0.34);
  earL.rotation.x = -0.2;
  const earR = earL.clone();
  earR.position.x = 0.08;

  const mane = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.56, 0.16), hairMat);
  mane.position.set(0, 0.34, 0.11);
  mane.rotation.x = 0.58;

  const bridle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.015, 6, 14), leatherMat);
  bridle.position.set(0, 0.42, 0.58);
  bridle.rotation.x = Math.PI / 2 + 0.4;
  headPivot.add(neck, skull, muzzle, earL, earR, mane, bridle);
  group.add(headPivot);

  // Leather saddle blanket & saddle
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.66), leatherMat);
  saddle.position.set(0, 1.62, -0.05);
  group.add(saddle);

  // Flowing tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 1.38, -0.82);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 0.72, 8), hairMat);
  tail.position.set(0, -0.34, -0.08);
  tail.rotation.x = 0.22;
  tailPivot.add(tail);
  group.add(tailPivot);

  // 4 articulated legs with hooves
  const legPositions: [number, number][] = [
    [-0.22, 0.56],
    [0.22, 0.56],
    [-0.22, -0.58],
    [0.22, -0.58],
  ];
  const legs = legPositions.map(([lx, lz]) => {
    const p = new THREE.Group();
    p.position.set(lx, 1.04, lz);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.068, 0.58, 8), coatMat);
    upper.position.y = -0.26;
    upper.castShadow = true;
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.48, 8), coatMat);
    lower.position.y = -0.74;
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.1, 8), hoofMat);
    hoof.position.y = -0.99;
    p.add(upper, lower, hoof);
    group.add(p);
    return p;
  });

  return { group, legs, headPivot, tailPivot, phase: Math.random() * Math.PI * 2 };
}

function buildWoodenWheel(radius: number, woodMat: THREE.MeshStandardMaterial, ironMat: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.065, 8, 22), woodMat);
  rim.rotation.y = Math.PI / 2;
  const tire = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.05, 0.025, 6, 22), ironMat);
  tire.rotation.y = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.18, 10), ironMat);
  hub.rotation.z = Math.PI / 2;
  g.add(rim, tire, hub);

  for (let i = 0; i < 8; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.04, radius * 1.9, 0.05), woodMat);
    spoke.rotation.x = (i / 8) * Math.PI;
    g.add(spoke);
  }
  return g;
}

function buildSeatedFigure(
  kimonoHex: number,
  skinMat: THREE.MeshStandardMaterial,
  hairMat: THREE.MeshStandardMaterial,
  strawMat: THREE.MeshStandardMaterial,
  withHat: boolean
): THREE.Group {
  const fig = new THREE.Group();
  const kMat = new THREE.MeshStandardMaterial({ color: kimonoHex, roughness: 0.9 });
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.56, 12), kMat);
  torso.position.y = 0.28;
  torso.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), skinMat);
  head.position.y = 0.68;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.116, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hair.position.set(0, 0.7, -0.01);
  const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.48, 8), kMat);
  legL.position.set(-0.22, -0.02, 0.14);
  legL.rotation.set(0.45, 0, -0.35);
  const legR = legL.clone();
  legR.position.x = 0.22;
  legR.rotation.z = 0.35;
  const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.36, 8), kMat);
  armL.position.set(-0.2, 0.34, 0.16);
  armL.rotation.x = -0.85;
  const armR = armL.clone();
  armR.position.x = 0.2;
  fig.add(torso, head, hair, legL, legR, armL, armR);
  if (withHat) {
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.13, 14), strawMat);
    hat.position.y = 0.82;
    fig.add(hat);
  }
  return fig;
}

function buildCarriage(
  id: number,
  horseCoat: number,
  waypoints: [number, number][],
  woodMat: THREE.MeshStandardMaterial,
  darkWoodMat: THREE.MeshStandardMaterial,
  ironMat: THREE.MeshStandardMaterial,
  leatherMat: THREE.MeshStandardMaterial,
  hairMat: THREE.MeshStandardMaterial,
  lanternMat: THREE.MeshStandardMaterial,
  skinMat: THREE.MeshStandardMaterial,
  strawMat: THREE.MeshStandardMaterial
): MovingCarriage {
  const group = new THREE.Group();

  const horse = buildHorse(horseCoat, leatherMat, hairMat);
  horse.group.position.set(0, 0, 2.75);
  group.add(horse.group);

  const shaftL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 2.2), darkWoodMat);
  shaftL.position.set(-0.46, 1.08, 1.55);
  const shaftR = shaftL.clone();
  shaftR.position.x = 0.46;
  group.add(shaftL, shaftR);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.24, 3.0), darkWoodMat);
  chassis.position.set(0, 0.92, -0.8);
  chassis.castShadow = true;
  chassis.receiveShadow = true;

  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 2.6), woodMat);
  sideL.position.set(-0.84, 1.4, -0.85);
  sideL.castShadow = true;
  const sideR = sideL.clone();
  sideR.position.x = 0.84;

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.95, 0.12), woodMat);
  backWall.position.set(0, 1.46, -2.14);

  const canopy = new THREE.Mesh(
    new THREE.CylinderGeometry(1.02, 1.02, 2.95, 14, 1, false, 0, Math.PI),
    darkWoodMat
  );
  canopy.rotation.z = Math.PI / 2;
  canopy.rotation.y = Math.PI / 2;
  canopy.position.set(0, 1.88, -0.85);
  canopy.scale.set(0.95, 0.96, 1);
  canopy.castShadow = true;

  const frontPostL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.08), darkWoodMat);
  frontPostL.position.set(-0.82, 1.9, 0.42);
  const frontPostR = frontPostL.clone();
  frontPostR.position.x = 0.82;

  const driverBench = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.48), woodMat);
  driverBench.position.set(0, 1.28, 0.46);

  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), lanternMat);
  lantern.position.set(-0.86, 2.05, 0.65);

  group.add(chassis, sideL, sideR, backWall, canopy, frontPostL, frontPostR, driverBench, lantern);

  const wRearL = buildWoodenWheel(0.76, woodMat, ironMat);
  wRearL.position.set(-0.98, 0.76, -1.65);
  const wRearR = buildWoodenWheel(0.76, woodMat, ironMat);
  wRearR.position.set(0.98, 0.76, -1.65);
  const wFrontL = buildWoodenWheel(0.58, woodMat, ironMat);
  wFrontL.position.set(-0.96, 0.58, 0.15);
  const wFrontR = buildWoodenWheel(0.58, woodMat, ironMat);
  wFrontR.position.set(0.96, 0.58, 0.15);
  group.add(wRearL, wRearR, wFrontL, wFrontR);

  // NPC villager driver seated on the driver bench (hidden while player drives!)
  const driverMesh = buildSeatedFigure(id === 1 ? 0x4b5c6b : 0x5c684b, skinMat, hairMat, strawMat, true);
  driverMesh.position.set(0, 1.38, 0.48);
  group.add(driverMesh);

  const [sx, sz] = waypoints[0];
  group.position.set(sx, 0, sz);

  return {
    id,
    group,
    horse,
    driverMesh,
    wheels: [wRearL, wRearR, wFrontL, wFrontR],
    waypoints,
    wpIndex: 1 % waypoints.length,
    x: sx,
    z: sz,
    homeX: sx,
    homeZ: sz,
    yaw: 0,
    speed: 3.1 + Math.random() * 0.7,
    hoofTimer: 0.25,
    mounted: false,
    playerDriven: false,
  };
}

function buildVillagerWeapon(
  type: 'broom' | 'katana',
  woodMat: THREE.MeshStandardMaterial,
  steelMat: THREE.MeshStandardMaterial,
  strawMat: THREE.MeshStandardMaterial
): THREE.Group {
  const wg = new THREE.Group();
  if (type === 'broom') {
    // Feudal Japanese bamboo broomstick (escoba) held like a fighting staff
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.38, 8), woodMat);
    pole.rotation.x = Math.PI / 2;
    pole.position.set(0, -0.4, 0.44);
    const bristles = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 9), strawMat);
    bristles.rotation.x = -Math.PI / 2;
    bristles.position.set(0, -0.4, 1.18);
    wg.add(pole, bristles);
  } else {
    // Simple village defense katana
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.26, 8), woodMat);
    hilt.rotation.x = Math.PI / 2;
    hilt.position.set(0, -0.4, 0.1);
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.014, 12), woodMat);
    guard.rotation.x = Math.PI / 2;
    guard.position.set(0, -0.4, 0.23);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.042, 0.88), steelMat);
    blade.position.set(0, -0.4, 0.67);
    wg.add(hilt, guard, blade);
  }
  wg.visible = false;
  return wg;
}

function buildVillager(
  id: number,
  homeX: number,
  homeZ: number,
  skinTex: ReturnType<typeof createHumanSkinTextures>,
  hairTex: ReturnType<typeof createHairStrandsTexture>,
  contactShadowTex: THREE.Texture,
  woodMat: THREE.MeshStandardMaterial,
  steelMat: THREE.MeshStandardMaterial,
  strawMat: THREE.MeshStandardMaterial
): VillagerActor {
  const group = new THREE.Group();
  group.position.set(homeX, 0, homeZ);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const kimonoHex = VILLAGER_KIMONOS[id % VILLAGER_KIMONOS.length];
  const kimonoMat = new THREE.MeshStandardMaterial({ color: kimonoHex, roughness: 0.92, metalness: 0.02 });
  const sashMat = new THREE.MeshStandardMaterial({ color: id % 2 === 0 ? 0x3b2c25 : 0x5c362e, roughness: 0.88 });
  const skinMat = new THREE.MeshStandardMaterial({
    color: id % 2 === 0 ? 0xf2e0cf : 0xe8cfb8,
    map: skinTex.map,
    roughness: 0.68,
  });
  const hairMat = new THREE.MeshStandardMaterial({ map: hairTex.map, roughness: 0.62 });

  const makeLeg = (side: -1 | 1): THREE.Group => {
    const p = new THREE.Group();
    p.position.set(side * 0.12, 0.78, 0);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.068, 0.72, 10), kimonoMat);
    leg.position.y = -0.36;
    leg.castShadow = true;
    const sandal = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 0.2), sashMat);
    sandal.position.set(0, -0.75, 0.04);
    p.add(leg, sandal);
    return p;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  const torsoMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.72, 14), kimonoMat);
  torsoMesh.scale.set(1.06, 1, 0.74);
  torsoMesh.position.set(0, 1.15, 0);
  torsoMesh.castShadow = true;

  const obi = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.028, 6, 18), sashMat);
  obi.rotation.x = Math.PI / 2;
  obi.scale.set(1.05, 0.76, 1);
  obi.position.set(0, 0.96, 0);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), skinMat);
  head.scale.set(0.92, 1.04, 1.0);
  head.position.set(0, 1.66, 0);
  head.castShadow = true;

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hair.position.set(0, 1.68, -0.01);
  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), hairMat);
  bun.position.set(0, 1.78, -0.06);

  if (id % 3 === 0) {
    const hat = new THREE.Mesh(
      new THREE.ConeGeometry(0.29, 0.12, 14),
      strawMat
    );
    hat.position.set(0, 1.79, 0);
    bodyPivot.add(hat);
  }

  const makeArm = (side: -1 | 1): THREE.Group => {
    const p = new THREE.Group();
    p.position.set(side * 0.23, 1.42, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.075, 0.42, 8), kimonoMat);
    sleeve.position.y = -0.2;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), skinMat);
    hand.position.y = -0.42;
    p.add(sleeve, hand);
    return p;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  let basketMesh: THREE.Mesh | null = null;
  if (id % 3 === 1) {
    basketMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.11, 0.18, 10),
      new THREE.MeshStandardMaterial({ color: 0x8b673c, roughness: 0.88 })
    );
    basketMesh.position.set(0, -0.44, 0.08);
    armR.add(basketMesh);
  }

  // Half the villagers arm themselves with a wooden broomstick, half draw a katana when attacked!
  const weaponType: 'broom' | 'katana' = id % 2 === 0 ? 'broom' : 'katana';
  const weaponGroup = buildVillagerWeapon(weaponType, woodMat, steelMat, strawMat);
  armR.add(weaponGroup);

  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.84, 0.075),
    new THREE.MeshBasicMaterial({ color: 0x090607, side: THREE.DoubleSide })
  );
  hpBg.position.set(0, 2.08, 0);
  hpBg.visible = false;
  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(0.78, 0.045),
    new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide })
  );
  hpBarFill.position.set(0, 2.08, 0.01);
  hpBarFill.visible = false;
  group.add(hpBg, hpBarFill);

  bodyPivot.add(legL, legR, torsoMesh, obi, head, hair, bun, armL, armR);

  return {
    id,
    group,
    bodyPivot,
    torsoMesh,
    baseColor: kimonoHex,
    legL,
    legR,
    armL,
    armR,
    basketMesh,
    weaponType,
    weaponGroup,
    hpBg,
    hpBarFill,
    x: homeX,
    z: homeZ,
    homeX,
    homeZ,
    targetX: homeX + (Math.random() - 0.5) * 14,
    targetZ: homeZ + (Math.random() - 0.5) * 14,
    yaw: Math.random() * Math.PI * 2,
    speed: 1.25 + Math.random() * 0.55,
    phase: Math.random() * Math.PI * 2,
    pauseTimer: Math.random() * 2.5,
    fleeTimer: 0,
    cryCooldown: 0,
    hp: 120,
    maxHp: 120,
    lifeState: 'alive',
    provoked: false,
    flashTimer: 0,
    staggerTimer: 0,
    hitDirX: 0,
    hitDirZ: 0,
    attackTimer: 0,
    attackCooldown: 0.9,
    attackDidHit: false,
    deathTimer: 0,
    deathDir: Math.random() > 0.5 ? 1 : -1,
    deathPoolIdx: -1,
    respawnTimer: 0,
  };
}

export function createWorldLifeSystem(
  scene: THREE.Scene,
  contactShadowTex: THREE.Texture
): WorldLifeSystem {
  const skinTex = createHumanSkinTextures(4);
  const hairTex = createHairStrandsTexture(4);
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x61402a, roughness: 0.82 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x33221a, roughness: 0.86 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x2c1e16, roughness: 0.65 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x232225, roughness: 0.45, metalness: 0.78 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xd9dde2, roughness: 0.16, metalness: 0.94 });
  const strawMat = new THREE.MeshStandardMaterial({ color: 0xa48552, roughness: 0.88 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x171312, roughness: 0.72 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffd796,
    emissive: 0xff8c2b,
    emissiveIntensity: 1.5,
    roughness: 0.5,
  });

  const npcSkinMat = new THREE.MeshStandardMaterial({ color: 0xedd5be, map: skinTex.map, roughness: 0.68 });
  const npcHairMat = new THREE.MeshStandardMaterial({ map: hairTex.map, roughness: 0.62 });

  // 2 Drivable horse-drawn carriages with villager drivers patrolling wide dirt road loops
  const carriages: MovingCarriage[] = [
    buildCarriage(
      1,
      HORSE_COATS[0],
      [
        [-22, 10],
        [22, 10],
        [22, 34],
        [-22, 34],
      ],
      woodMat,
      darkWoodMat,
      ironMat,
      leatherMat,
      hairMat,
      lanternMat,
      npcSkinMat,
      strawMat
    ),
    buildCarriage(
      2,
      HORSE_COATS[2],
      [
        [-58, -16],
        [-32, -16],
        [-32, 26],
        [-58, 26],
      ],
      woodMat,
      darkWoodMat,
      ironMat,
      leatherMat,
      hairMat,
      lanternMat,
      npcSkinMat,
      strawMat
    ),
  ];
  carriages.forEach((c) => scene.add(c.group));

  // 2 NPC mounted villagers riding horses peacefully along scenic village & river roads!
  const npcRiderSpecs: { coat: number; kimono: number; path: [number, number][]; speed: number }[] = [
    {
      coat: HORSE_COATS[1],
      kimono: 0x7e6b53,
      path: [
        [26, -24],
        [44, -24],
        [44, 34],
        [26, 34],
      ],
      speed: 4.4,
    },
    {
      coat: HORSE_COATS[3],
      kimono: 0x6c545b,
      path: [
        [-34, -22],
        [34, -22],
      ],
      speed: 4.0,
    },
  ];
  const npcRiders: NpcRider[] = npcRiderSpecs.map((spec) => {
    const group = new THREE.Group();
    const horse = buildHorse(spec.coat, leatherMat, hairMat);
    const rider = buildSeatedFigure(spec.kimono, npcSkinMat, npcHairMat, strawMat, true);
    rider.position.set(0, 1.66, -0.05);
    group.add(horse.group, rider);
    const [sx, sz] = spec.path[0];
    group.position.set(sx, 0, sz);
    scene.add(group);
    return {
      group,
      horse,
      waypoints: spec.path,
      wpIndex: 1 % spec.path.length,
      x: sx,
      z: sz,
      yaw: 0,
      speed: spec.speed,
      hoofTimer: 0.3,
    };
  });

  // 3 Calm villager fishermen on the eastern river docks & riverbank with bamboo rods and lines!
  const lineMat = new THREE.LineBasicMaterial({ color: 0xe5e7eb, transparent: true, opacity: 0.72 });
  const fishermanCoords: [number, number, number][] = [
    [56.6, 0.4, 16],  // Dock 1 -> line hits (60.2, 16)
    [56.6, 0.4, 36],  // Dock 2 -> line hits (60.2, 36)
    [52.6, 0.05, 26], // West bank -> line hits (56.2, 26)
  ];
  const fishermen: FishermanActor[] = fishermanCoords.map(([fx, fy, fz], i) => {
    const group = new THREE.Group();
    group.position.set(fx, fy, fz);
    group.rotation.y = Math.PI / 2; // facing east over the river

    const fig = buildSeatedFigure(VILLAGER_KIMONOS[(i + 2) % VILLAGER_KIMONOS.length], npcSkinMat, npcHairMat, strawMat, true);
    fig.position.set(0, 0.45, 0);
    group.add(fig);

    // Small wooden fishing stool & wicker creel basket beside fisherman
    const stool = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.46), woodMat);
    stool.position.set(0, 0.19, 0);
    const creel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.24, 10), strawMat);
    creel.position.set(0.42, 0.12, 0.1);
    group.add(stool, creel);

    // Pivoting bamboo fishing rod extending out over the water with line down to ripple center
    const rodPivot = new THREE.Group();
    rodPivot.position.set(0.18, 0.85, 0.22);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.032, 3.85, 7), woodMat);
    rod.rotation.x = Math.PI / 2 - 0.38;
    rod.position.set(0, 0.72, 1.72);
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 1.44, 3.45),
      new THREE.Vector3(0, -fy - 0.8, 3.45),
    ]);
    const fishingLine = new THREE.Line(lineGeo, lineMat);
    rodPivot.add(rod, fishingLine);
    group.add(rodPivot);

    scene.add(group);
    return { group, rodPivot, phase: i * 1.9 };
  });

  // 5 Rideable horses placed right near spawn, shrine, inns & village so player can mount immediately!
  const parkedCoords: [number, number, number, number][] = [
    [4.5, 3.5, -0.6, HORSE_COATS[0]],   // Right near spawn for easy mounting!
    [-26, -6, 0.5, HORSE_COATS[1]],
    [-28, -9, 1.1, HORSE_COATS[3]],
    [18, -14, -0.8, HORSE_COATS[0]],
    [46, 18, 2.2, HORSE_COATS[2]],
  ];
  const parkedHorses: ParkedHorse[] = parkedCoords.map(([hx, hz, rotY, coat], idx) => {
    const rig = buildHorse(coat, leatherMat, hairMat);
    rig.group.position.set(hx, 0, hz);
    rig.group.rotation.y = rotY;
    scene.add(rig.group);
    return {
      id: idx + 1,
      rig,
      x: hx,
      z: hz,
      rotY,
      homeX: hx,
      homeZ: hz,
      homeRotY: rotY,
      mounted: false,
      hoofTimer: 0.25,
    };
  });

  // 14 Villagers walking calmly around the town, market & houses (attackable & fight back!)
  const villagerSpawns: [number, number][] = [
    [-10, -4],
    [10, -3],
    [-14, 12],
    [12, 12],
    [-38, -2],
    [-42, 6],
    [-52, 10],
    [-48, -12],
    [32, 12],
    [38, 20],
    [-8, 30],
    [14, 28],
    [-64, 12],
    [52, -4],
  ];
  const villagers = villagerSpawns.map(([vx, vz], i) => {
    const v = buildVillager(i, vx, vz, skinTex, hairTex, contactShadowTex, woodMat, steelMat, strawMat);
    scene.add(v.group);
    return v;
  });

  const provokeVillager = (v: VillagerActor) => {
    v.provoked = true;
    v.fleeTimer = 0;
    v.pauseTimer = 0;
    v.weaponGroup.visible = true;
    if (v.basketMesh) v.basketMesh.visible = false;
  };

  const hitVillagers = (
    playerX: number,
    playerZ: number,
    playerYaw: number,
    playerPitch: number,
    combo: 0 | 1 | 2,
    bodyDmg: number,
    headDmg: number,
    camera: THREE.Camera,
    blood: BloodSystem
  ): VillagerHitResult => {
    const forwardX = -Math.sin(playerYaw);
    const forwardZ = -Math.cos(playerYaw);
    const rightX = Math.cos(playerYaw);
    const rightZ = -Math.sin(playerYaw);
    const dirSign = combo === 1 ? -1 : combo === 2 ? 1 : 0.45;
    const wideArc = combo === 0 ? 0.14 : -0.05;

    const result: VillagerHitResult = { connected: false, anyCrit: false, anyFatal: false, hits: [] };

    for (const v of villagers) {
      if (v.lifeState !== 'alive' || v.hp <= 0) continue;
      const dx = v.x - playerX;
      const dz = v.z - playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist > 6.5) continue;

      const invD = dist > 0.001 ? 1 / dist : 1;
      const dot = (dx * invD) * forwardX + (dz * invD) * forwardZ;
      if (dist < 2.4 || dot > wideArc) {
        result.connected = true;
        const isCrit = dot > 0.72 || playerPitch > 0.08;
        if (isCrit) result.anyCrit = true;
        const dmg = isCrit ? headDmg : bodyDmg;
        v.hp = Math.max(0, v.hp - dmg);
        v.flashTimer = 0.16;
        v.staggerTimer = isCrit ? 0.34 : 0.24;
        v.hitDirX = dx * invD;
        v.hitDirZ = dz * invD;

        // Attacked villager immediately equips broomstick or katana and retaliates!
        const wasPeaceful = !v.provoked;
        provokeVillager(v);

        // Nearby villagers within 11m also grab brooms/katanas to defend their neighbor!
        for (const ally of villagers) {
          if (ally.id !== v.id && ally.lifeState === 'alive' && !ally.provoked) {
            if (Math.hypot(ally.x - v.x, ally.z - v.z) <= 11) {
              provokeVillager(ally);
            }
          }
        }

        blood.spawnBurst(
          v.x - v.hitDirX * 0.14,
          isCrit ? 1.66 : 1.25,
          v.z - v.hitDirZ * 0.14,
          v.hitDirX * 0.6 + rightX * dirSign * 0.65,
          v.hitDirZ * 0.6 + rightZ * dirSign * 0.65,
          v.hp <= 0 ? 20 : 12,
          v.hp <= 0 ? 1.2 : 0.9
        );

        const pos = new THREE.Vector3(v.x, isCrit ? 1.95 : 1.35, v.z);
        const proj = pos.project(camera);
        const sx = (proj.x * 0.5 + 0.5) * 100;
        const sy = (-proj.y * 0.5 + 0.5) * 100;
        const killed = v.hp <= 0;
        if (killed) {
          result.anyFatal = true;
          v.lifeState = 'dying';
          v.deathTimer = 0;
          v.deathDir = Math.random() > 0.5 ? 1 : -1;
          v.attackTimer = 0;
          v.deathPoolIdx = blood.spawnPool(v.x, v.z, 0.72);
        }

        result.hits.push({
          sx,
          sy,
          dmg,
          isCrit,
          killed,
          weaponLabel: wasPeaceful ? (v.weaponType === 'broom' ? 'ESCOBA' : 'KATANA') : undefined,
        });
      }
    }

    return result;
  };

  const findNearestMountableHorse = (playerX: number, playerZ: number, maxDist = 4.2) => {
    let best: { id: number; dist: number } | null = null;
    for (const h of parkedHorses) {
      if (h.mounted) continue;
      const d = Math.hypot(h.x - playerX, h.z - playerZ);
      if (d <= maxDist && (!best || d < best.dist)) {
        best = { id: h.id, dist: d };
      }
    }
    return best;
  };

  const mountHorse = (id: number) => {
    const h = parkedHorses.find((p) => p.id === id);
    if (!h || h.mounted) return false;
    h.mounted = true;
    return true;
  };

  const dismountHorse = (id: number, x: number, z: number, playerYaw: number) => {
    const h = parkedHorses.find((p) => p.id === id);
    if (!h) return;
    h.mounted = false;
    h.x = x;
    h.z = z;
    h.rotY = playerYaw + Math.PI;
    h.rig.group.position.set(x, 0, z);
    h.rig.group.rotation.y = h.rotY;
    for (const leg of h.rig.legs) leg.rotation.x = 0;
  };

  const updateMountedHorse = (
    id: number,
    dt: number,
    x: number,
    z: number,
    playerYaw: number,
    speed: number,
    muted: boolean
  ) => {
    const h = parkedHorses.find((p) => p.id === id);
    if (!h) return;
    h.x = x;
    h.z = z;
    h.rotY = playerYaw + Math.PI; // horse head faces +Z, player faces -Z at yaw=0
    h.rig.group.position.set(x, 0, z);
    h.rig.group.rotation.y = h.rotY;

    if (speed > 0.6) {
      const rate = Math.min(14, 5.5 + speed * 0.55);
      h.rig.phase += dt * rate;
      const swing = Math.sin(h.rig.phase) * Math.min(0.65, 0.25 + speed * 0.032);
      h.rig.legs[0].rotation.x = swing;
      h.rig.legs[1].rotation.x = -swing * 0.92;
      h.rig.legs[2].rotation.x = -swing * 0.95;
      h.rig.legs[3].rotation.x = swing * 0.95;
      h.rig.headPivot.rotation.x = Math.sin(h.rig.phase * 2) * 0.08 + 0.05;
      h.rig.tailPivot.rotation.x = 0.22 + Math.sin(h.rig.phase) * 0.16;

      h.hoofTimer -= dt;
      if (h.hoofTimer <= 0) {
        h.hoofTimer = Math.max(0.18, 0.44 - speed * 0.014);
        playHoofStep(muted);
      }
    } else {
      h.rig.phase += dt * 1.8;
      for (const leg of h.rig.legs) leg.rotation.x = THREE.MathUtils.damp(leg.rotation.x, 0, 10, dt);
      h.rig.headPivot.rotation.x = Math.sin(h.rig.phase) * 0.06 + 0.06;
      h.rig.tailPivot.rotation.z = Math.sin(h.rig.phase * 1.4) * 0.14;
    }
  };

  const findNearestCarriage = (playerX: number, playerZ: number, maxDist = 5.0) => {
    let best: { id: number; dist: number } | null = null;
    for (const c of carriages) {
      if (c.mounted) continue;
      const d = Math.hypot(c.x - playerX, c.z - playerZ);
      if (d <= maxDist && (!best || d < best.dist)) {
        best = { id: c.id, dist: d };
      }
    }
    return best;
  };

  const mountCarriage = (id: number) => {
    const c = carriages.find((item) => item.id === id);
    if (!c || c.mounted) return false;
    c.mounted = true;
    c.playerDriven = true;
    c.driverMesh.visible = false; // Player takes the driver seat!
    return true;
  };

  const dismountCarriage = (id: number, x: number, z: number, playerYaw: number) => {
    const c = carriages.find((item) => item.id === id);
    if (!c) return;
    c.mounted = false;
    c.x = x;
    c.z = z;
    c.yaw = playerYaw + Math.PI;
    c.group.position.set(x, 0, z);
    c.group.rotation.y = c.yaw;
    for (const leg of c.horse.legs) leg.rotation.x = 0;
  };

  const updateMountedCarriage = (
    id: number,
    dt: number,
    x: number,
    z: number,
    playerYaw: number,
    speed: number,
    muted: boolean
  ) => {
    const c = carriages.find((item) => item.id === id);
    if (!c) return;
    const step = Math.hypot(x - c.x, z - c.z);
    c.x = x;
    c.z = z;
    c.yaw = playerYaw + Math.PI; // Carriage + horse point along +Z locally
    c.group.position.set(x, 0, z);
    c.group.rotation.y = c.yaw;

    if (speed > 0.5) {
      for (const w of c.wheels) w.rotation.x += step * 1.45;
      const rate = Math.min(13, 5.2 + speed * 0.55);
      c.horse.phase += dt * rate;
      const swing = Math.sin(c.horse.phase) * Math.min(0.58, 0.25 + speed * 0.028);
      c.horse.legs[0].rotation.x = swing;
      c.horse.legs[1].rotation.x = -swing * 0.92;
      c.horse.legs[2].rotation.x = -swing * 0.95;
      c.horse.legs[3].rotation.x = swing * 0.95;
      c.horse.headPivot.rotation.x = Math.sin(c.horse.phase * 2) * 0.07;
      c.horse.tailPivot.rotation.x = 0.2 + Math.sin(c.horse.phase) * 0.14;

      c.hoofTimer -= dt;
      if (c.hoofTimer <= 0) {
        c.hoofTimer = Math.max(0.22, 0.45 - speed * 0.015);
        playHoofStep(muted);
      }
    } else {
      for (const leg of c.horse.legs) leg.rotation.x = THREE.MathUtils.damp(leg.rotation.x, 0, 10, dt);
    }
  };

  const update = (
    dt: number,
    playerX: number,
    playerZ: number,
    playerY: number,
    combatActive: boolean,
    combatX: number,
    combatZ: number,
    muted: boolean,
    blood: BloodSystem,
    resolveCollisions: (x: number, z: number, radius: number) => { x: number; z: number },
    onPlayerDamaged: (dmg: number, dirX: number, dirZ: number) => void
  ) => {
    // Animate moving horse-drawn carriages along dirt road loops (pause where player parked them!)
    for (const c of carriages) {
      if (c.mounted || c.playerDriven) continue;
      const [tx, tz] = c.waypoints[c.wpIndex];
      const dx = tx - c.x;
      const dz = tz - c.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.2) {
        c.wpIndex = (c.wpIndex + 1) % c.waypoints.length;
      } else {
        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - c.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        c.yaw += diff * Math.min(1, dt * 2.2);

        const step = c.speed * dt;
        c.x += (dx / dist) * step;
        c.z += (dz / dist) * step;
        c.group.position.set(c.x, 0, c.z);
        c.group.rotation.y = c.yaw;

        for (const w of c.wheels) w.rotation.x += step * 1.45;
        c.horse.phase += dt * 7.2;
        const swing = Math.sin(c.horse.phase) * 0.44;
        c.horse.legs[0].rotation.x = swing;
        c.horse.legs[1].rotation.x = -swing;
        c.horse.legs[2].rotation.x = -swing * 0.92;
        c.horse.legs[3].rotation.x = swing * 0.92;
        c.horse.headPivot.rotation.x = Math.sin(c.horse.phase * 2) * 0.06;
        c.horse.tailPivot.rotation.x = 0.14 + Math.sin(c.horse.phase) * 0.12;

        c.hoofTimer -= dt;
        if (c.hoofTimer <= 0) {
          c.hoofTimer = 0.42 + Math.random() * 0.08;
          if (Math.hypot(c.x - playerX, c.z - playerZ) < 17) {
            playHoofStep(muted);
          }
        }
      }
    }

    // Animate NPC villagers riding horses peacefully along town/river roads
    for (const r of npcRiders) {
      const [tx, tz] = r.waypoints[r.wpIndex];
      const dx = tx - r.x;
      const dz = tz - r.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.2) {
        r.wpIndex = (r.wpIndex + 1) % r.waypoints.length;
      } else {
        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - r.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        r.yaw += diff * Math.min(1, dt * 3.0);
        r.x += (dx / dist) * r.speed * dt;
        r.z += (dz / dist) * r.speed * dt;
        r.group.position.set(r.x, 0, r.z);
        r.group.rotation.y = r.yaw;

        r.horse.phase += dt * 8.4;
        const swing = Math.sin(r.horse.phase) * 0.48;
        r.horse.legs[0].rotation.x = swing;
        r.horse.legs[1].rotation.x = -swing;
        r.horse.legs[2].rotation.x = -swing * 0.92;
        r.horse.legs[3].rotation.x = swing * 0.92;
        r.horse.headPivot.rotation.x = Math.sin(r.horse.phase * 2) * 0.07;
        r.horse.tailPivot.rotation.x = 0.16 + Math.sin(r.horse.phase) * 0.12;

        r.hoofTimer -= dt;
        if (r.hoofTimer <= 0) {
          r.hoofTimer = 0.36;
          if (Math.hypot(r.x - playerX, r.z - playerZ) < 16) {
            playHoofStep(muted);
          }
        }
      }
    }

    // Subtle fishing rod bobbing on riverbank fishermen
    for (const fm of fishermen) {
      fm.phase += dt * 1.45;
      const tug = Math.sin(fm.phase * 2.3) > 0.92 ? -0.14 : 0;
      fm.rodPivot.rotation.x = Math.sin(fm.phase) * 0.04 + tug;
    }

    // Idle animation on unmounted parked horses
    for (const h of parkedHorses) {
      if (h.mounted) continue;
      h.rig.phase += dt * 1.8;
      h.rig.headPivot.rotation.x = Math.sin(h.rig.phase) * 0.08 + 0.08;
      h.rig.tailPivot.rotation.z = Math.sin(h.rig.phase * 1.4) * 0.16;
    }

    // Update villagers (calm strolling, fleeing nearby samurai fights, or attacking with broomstick/katana!)
    for (const v of villagers) {
      if (v.lifeState === 'dead') {
        v.hpBg.visible = false;
        v.hpBarFill.visible = false;
        v.respawnTimer -= dt;
        v.group.visible = v.respawnTimer > 1.0;
        if (v.respawnTimer <= 0) {
          v.lifeState = 'alive';
          v.hp = v.maxHp;
          v.provoked = false;
          v.weaponGroup.visible = false;
          if (v.basketMesh) v.basketMesh.visible = true;
          v.x = v.homeX;
          v.z = v.homeZ;
          v.bodyPivot.position.set(0, 0, 0);
          v.bodyPivot.rotation.set(0, 0, 0);
          v.group.position.set(v.x, 0, v.z);
          v.group.visible = true;
        }
        continue;
      }

      if (v.lifeState === 'dying') {
        v.hpBg.visible = false;
        v.hpBarFill.visible = false;
        v.deathTimer += dt;
        const p = Math.min(1, v.deathTimer / 1.35);
        v.bodyPivot.position.y = THREE.MathUtils.lerp(0, 0.14, p);
        v.bodyPivot.rotation.x = THREE.MathUtils.lerp(0, -Math.PI / 2 + 0.08, p * p);
        v.bodyPivot.rotation.z = v.deathDir * 0.22 * p;
        blood.growPool(v.deathPoolIdx, 0.72 + p * 0.65);
        if (v.deathTimer >= 1.35) {
          v.lifeState = 'dead';
          v.respawnTimer = 8.0;
        }
        continue;
      }

      if (v.cryCooldown > 0) v.cryCooldown -= dt;
      if (v.attackCooldown > 0) v.attackCooldown -= dt;

      // Show orange health bar only after attacked
      const showHp = v.provoked || v.hp < v.maxHp;
      v.hpBg.visible = showHp;
      v.hpBarFill.visible = showHp;
      if (showHp) {
        const hpRatio = Math.max(0.01, v.hp / v.maxHp);
        v.hpBarFill.scale.x = hpRatio;
        v.hpBarFill.position.x = -(1 - hpRatio) * 0.39;
      }

      if (v.flashTimer > 0) {
        v.flashTimer = Math.max(0, v.flashTimer - dt);
        (v.torsoMesh.material as THREE.MeshStandardMaterial).color.setHex(0x8e2426);
      } else {
        (v.torsoMesh.material as THREE.MeshStandardMaterial).color.setHex(v.baseColor);
      }

      if (v.staggerTimer > 0) {
        v.staggerTimer = Math.max(0, v.staggerTimer - dt);
        const next = resolveCollisions(v.x + v.hitDirX * 3.5 * dt, v.z + v.hitDirZ * 3.5 * dt, 0.45);
        v.x = next.x;
        v.z = next.z;
        v.bodyPivot.rotation.x = THREE.MathUtils.damp(v.bodyPivot.rotation.x, -0.25, 16, dt);
      } else if (v.provoked) {
        const toX = playerX - v.x;
        const toZ = playerZ - v.z;
        const dist = Math.hypot(toX, toZ) || 0.001;
        const dirX = toX / dist;
        const dirZ = toZ / dist;
        v.yaw = Math.atan2(dirX, dirZ);

        if (v.attackTimer > 0) {
          v.attackTimer = Math.max(0, v.attackTimer - dt);
          const p = 1 - v.attackTimer / 0.48;
          if (p < 0.45) {
            v.armR.rotation.set(-2.1 * (p / 0.45), -0.15, 0);
            v.armL.rotation.set(-0.6, 0.2, 0);
          } else {
            const sp = (p - 0.45) / 0.55;
            v.armR.rotation.set(-2.1 + sp * 2.8, 0.25, 0);
            if (!v.attackDidHit && sp >= 0.3) {
              v.attackDidHit = true;
              playSamuraiSwing(muted);
              if (dist <= 2.95 && playerY < 1.55) {
                const dmg = v.weaponType === 'broom' ? 9 : 14;
                onPlayerDamaged(dmg, dirX, dirZ);
              }
            }
          }
        } else if (dist > 2.25) {
          const chaseSpd = v.weaponType === 'katana' ? 4.4 : 4.0;
          const next = resolveCollisions(v.x + dirX * chaseSpd * dt, v.z + dirZ * chaseSpd * dt, 0.45);
          v.x = next.x;
          v.z = next.z;
          v.phase += dt * 8.5;
          const swing = Math.sin(v.phase) * 0.52;
          v.legL.rotation.x = swing;
          v.legR.rotation.x = -swing;
          v.armL.rotation.x = -swing * 0.6;
          v.armR.rotation.x = -0.55 + Math.sin(v.phase) * 0.12;
          v.bodyPivot.rotation.x = THREE.MathUtils.damp(v.bodyPivot.rotation.x, 0.08, 12, dt);
        } else if (v.attackCooldown <= 0) {
          v.attackTimer = 0.48;
          v.attackCooldown = v.weaponType === 'broom' ? 1.25 : 1.45;
          v.attackDidHit = false;
        }
      } else {
        // Non-provoked civilian behavior: flee samurai fights if very close, otherwise stroll town
        if (combatActive) {
          const cd = Math.hypot(v.x - combatX, v.z - combatZ);
          if (cd < 16 && v.fleeTimer <= 0) {
            v.fleeTimer = 5.0 + Math.random() * 2.0;
            if (v.cryCooldown <= 0 && Math.hypot(v.x - playerX, v.z - playerZ) < 22) {
              playCivilianCry(muted);
              v.cryCooldown = 5.0;
            }
          }
        }

        if (v.fleeTimer > 0) {
          v.fleeTimer -= dt;
          const fx = v.x - combatX;
          const fz = v.z - combatZ;
          const fd = Math.hypot(fx, fz) || 1;
          const next = resolveCollisions(v.x + (fx / fd) * 4.0 * dt, v.z + (fz / fd) * 4.0 * dt, 0.45);
          v.x = Math.max(-128, Math.min(128, next.x));
          v.z = Math.max(-128, Math.min(128, next.z));
          v.yaw = Math.atan2(fx, fz);
          v.phase += dt * 9.5;
          const swing = Math.sin(v.phase) * 0.56;
          v.legL.rotation.x = swing;
          v.legR.rotation.x = -swing;
          v.armL.rotation.x = -swing * 0.9;
          v.armR.rotation.x = swing * 0.9;
        } else if (v.pauseTimer > 0) {
          v.pauseTimer -= dt;
          v.legL.rotation.x = THREE.MathUtils.damp(v.legL.rotation.x, 0, 8, dt);
          v.legR.rotation.x = THREE.MathUtils.damp(v.legR.rotation.x, 0, 8, dt);
          v.armL.rotation.x = THREE.MathUtils.damp(v.armL.rotation.x, 0, 8, dt);
          v.armR.rotation.x = THREE.MathUtils.damp(v.armR.rotation.x, 0, 8, dt);
        } else {
          const dx = v.targetX - v.x;
          const dz = v.targetZ - v.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 1.0) {
            v.pauseTimer = 1.6 + Math.random() * 3.0;
            v.targetX = v.homeX + (Math.random() - 0.5) * 16;
            v.targetZ = v.homeZ + (Math.random() - 0.5) * 16;
          } else {
            const next = resolveCollisions(v.x + (dx / dist) * v.speed * dt, v.z + (dz / dist) * v.speed * dt, 0.45);
            v.x = next.x;
            v.z = next.z;
            const desired = Math.atan2(dx, dz);
            let diff = desired - v.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            v.yaw += diff * Math.min(1, dt * 4);
            v.phase += dt * 4.5;
            const swing = Math.sin(v.phase) * 0.32;
            v.legL.rotation.x = swing;
            v.legR.rotation.x = -swing;
            v.armL.rotation.x = -swing * 0.4;
            v.armR.rotation.x = swing * 0.4;
          }
        }
        v.bodyPivot.rotation.x = THREE.MathUtils.damp(v.bodyPivot.rotation.x, 0, 10, dt);
      }

      v.group.position.set(v.x, 0, v.z);
      v.group.rotation.y = v.yaw;
    }
  };

  const reset = () => {
    for (const c of carriages) {
      c.mounted = false;
      c.playerDriven = false;
      c.driverMesh.visible = true;
      c.x = c.homeX;
      c.z = c.homeZ;
      c.wpIndex = 1 % c.waypoints.length;
      c.group.position.set(c.x, 0, c.z);
    }
    for (const h of parkedHorses) {
      h.mounted = false;
      h.x = h.homeX;
      h.z = h.homeZ;
      h.rotY = h.homeRotY;
      h.rig.group.position.set(h.x, 0, h.z);
      h.rig.group.rotation.y = h.rotY;
      for (const leg of h.rig.legs) leg.rotation.x = 0;
    }
    villagers.forEach((v) => {
      v.x = v.homeX;
      v.z = v.homeZ;
      v.hp = v.maxHp;
      v.lifeState = 'alive';
      v.provoked = false;
      v.weaponGroup.visible = false;
      if (v.basketMesh) v.basketMesh.visible = true;
      v.hpBg.visible = false;
      v.hpBarFill.visible = false;
      v.fleeTimer = 0;
      v.staggerTimer = 0;
      v.attackTimer = 0;
      v.pauseTimer = Math.random() * 1.5;
      v.bodyPivot.position.set(0, 0, 0);
      v.bodyPivot.rotation.set(0, 0, 0);
      v.group.position.set(v.x, 0, v.z);
      v.group.visible = true;
    });
  };

  const dispose = () => {
    skinTex.dispose();
    hairTex.map.dispose();
    hairTex.bumpMap.dispose();
    const groups: THREE.Object3D[] = [
      ...carriages.map((c) => c.group),
      ...npcRiders.map((r) => r.group),
      ...fishermen.map((f) => f.group),
      ...parkedHorses.map((h) => h.rig.group),
      ...villagers.map((v) => v.group),
    ];
    for (const grp of groups) {
      scene.remove(grp);
      grp.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
          obj.geometry.dispose();
        }
      });
    }
    woodMat.dispose();
    darkWoodMat.dispose();
    leatherMat.dispose();
    ironMat.dispose();
    steelMat.dispose();
    strawMat.dispose();
    hairMat.dispose();
    lanternMat.dispose();
    npcSkinMat.dispose();
    npcHairMat.dispose();
    lineMat.dispose();
  };

  return {
    update,
    hitVillagers,
    findNearestMountableHorse,
    mountHorse,
    dismountHorse,
    updateMountedHorse,
    findNearestCarriage,
    mountCarriage,
    dismountCarriage,
    updateMountedCarriage,
    reset,
    dispose,
  };
}
