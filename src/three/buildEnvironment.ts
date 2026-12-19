import * as THREE from 'three';
import {
  createConcreteTexture,
  createContactShadowTexture,
  createEmberParticleTexture,
  createGroundTextures,
  createHairStrandsTexture,
  createHumanSkinTextures,
  createMetalBumpTexture,
  createSkyDomeTexture,
  createWovenFabricTextures,
} from './proceduralTextures';

export type EnemyLifeState = 'alive' | 'dying' | 'dead';

export interface EnemyTarget3D {
  id: number;
  group: THREE.Group;
  bodyPivot: THREE.Group;
  upperPivot: THREE.Group;
  headMesh: THREE.Mesh;
  bodyMesh: THREE.Mesh;
  visorMesh: THREE.Mesh;
  legLPivot: THREE.Group;
  legRPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  swordPivot: THREE.Group;
  slashArcMesh: THREE.Mesh;
  hpBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  woundMeshes: THREE.Mesh[];
  bloodBaseColor: number;
  x: number;
  z: number;
  vx: number;
  homeX: number;
  homeZ: number;
  minX: number;
  maxX: number;
  hp: number;
  maxHp: number;
  flashTimer: number;
  dodgeTimer: number;
  dodgeDir: number;
  dodgeCooldown: number;
  attackTimer: number;
  attackCooldown: number;
  attackDidHit: boolean;
  strafeDir: number;
  strafeTimer: number;
  walkPhase: number;
  // Realistic human wound, bleeding & collapse state
  lifeState: EnemyLifeState;
  woundsCount: number;
  bleedTimer: number;
  bleedRate: number;
  bleedTick: number;
  staggerTimer: number;
  hitDirX: number;
  hitDirZ: number;
  deathTimer: number;
  deathDir: number;
  deathPoolIdx: number;
  respawnTimer: number;
  // Police-style neutral guard state (peaceful until player attacks or challenges!)
  provoked: boolean;
  facingYaw: number;
  patrolPauseTimer: number;
  // Realistic katana draw (unsheathe) & clean 1v1 duel state
  handKatana: THREE.Group;
  scabbardHilt: THREE.Mesh;
  katanaDrawn: boolean;
  drawTimer: number;
  attackCombo: 0 | 1 | 2;
  duelMode: boolean;
  // Sustained iron clash disarm & unarmed fist combat state
  hasKatana: boolean;
  clashCount: number;
  fetchingKatana: boolean;
  punchCombo: 0 | 1;
}

export interface InteractiveDoor {
  id: number;
  x: number; // world position of doorway center
  z: number;
  open: boolean;
  slideProgress: number;
  doorMesh: THREE.Mesh;
  slideDir: number;
  slideDist: number;
}

export interface WallCollider {
  cx: number;
  cz: number;
  cosY: number; // Math.cos(rotY)
  sinY: number; // Math.sin(rotY)
  hx: number;
  hz: number;
  doorRef?: InteractiveDoor;
}

export interface ArenaEnvironment {
  contactShadowTex: THREE.CanvasTexture;
  metalBumpTex: THREE.CanvasTexture;
  embers: THREE.Points;
  bambooMesh: THREE.InstancedMesh;
  keyLight: THREE.DirectionalLight;
  doors: InteractiveDoor[];
  colliders: WallCollider[];
  updateDoors: (dt: number) => void;
  resolveCollisions: (x: number, z: number, radius: number) => { x: number; z: number };
  isWaterAt: (x: number, z: number) => boolean;
  dispose: () => void;
}

export const WORLD_BOUND = 135;

/** Central plaza coordinates for the Feudal Katana Shop ("Tienda de Katanas") */
export const KATANA_SHOP_POS = {
  x: 11.5,
  z: -2.0,
  frontX: 8.3,
  frontZ: -2.0,
};

export function getOpenWorldZone(x: number, z: number): string {
  if (Math.hypot(x - KATANA_SHOP_POS.frontX, z - KATANA_SHOP_POS.frontZ) < 6.5) return 'Tienda de Katanas';
  if (z < -62) return 'Camino del Norte';
  if (z < -28) return 'Puente del Lago';
  if (x >= 44 && x <= 128 && z >= 62 && z <= 132) return 'Playa del Este';
  if (x >= 48 && x <= 74 && z >= -32 && z < 62) return 'Río de Pesca';
  if (x < -30) return 'Villa del Oeste';
  if (x > 30 && z < 26) return 'Bosque de Bambú';
  if (z > 36) return 'Ruinas Antiguas';
  if (z > 10 && Math.abs(x) <= 32) return 'Mercado del Pueblo';
  return 'Santuario Torii';
}

function addLocalCollider(
  colliders: WallCollider[],
  houseX: number,
  houseZ: number,
  rotY: number,
  localX: number,
  localZ: number,
  hx: number,
  hz: number,
  doorRef?: InteractiveDoor
) {
  const cosY = Math.cos(rotY);
  const sinY = Math.sin(rotY);
  colliders.push({
    cx: houseX + localX * cosY + localZ * sinY,
    cz: houseZ - localX * sinY + localZ * cosY,
    cosY,
    sinY,
    hx,
    hz,
    doorRef,
  });
}

function buildFeudalHouse(
  scene: THREE.Scene,
  doorId: number,
  x: number,
  z: number,
  rotY: number,
  width: number,
  depth: number,
  height: number,
  plasterMat: THREE.MeshStandardMaterial,
  woodMat: THREE.MeshStandardMaterial,
  roofMat: THREE.MeshStandardMaterial,
  paperMat: THREE.MeshStandardMaterial,
  stoneMat: THREE.MeshStandardMaterial,
  tatamiMat: THREE.MeshStandardMaterial,
  futonMat: THREE.MeshStandardMaterial,
  cushionMat: THREE.MeshStandardMaterial,
  scrollMat: THREE.MeshStandardMaterial,
  isSoftwareGl: boolean,
  doors: InteractiveDoor[],
  colliders: WallCollider[]
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const wallT = 0.28;
  const floorY = 0.08;
  const doorW = Math.min(2.3, Math.max(2.0, width * 0.31));
  const doorH = Math.min(2.35, height * 0.7);
  const sideFrontW = (width - doorW) / 2;

  // Low walk-in stone plinth + interior wooden floor & woven tatami mat
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(width + 0.9, floorY, depth + 0.9), stoneMat);
  plinth.position.y = floorY / 2;
  plinth.receiveShadow = true;
  g.add(plinth);

  const tatami = new THREE.Mesh(
    new THREE.BoxGeometry(width - wallT * 2.1, 0.03, depth - wallT * 2.1),
    tatamiMat
  );
  tatami.position.y = floorY + 0.015;
  tatami.receiveShadow = true;
  g.add(tatami);

  // Solid Hollow Perimeter Walls (Back, Left, Right + Front Split with Open Doorway!)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(width, height, wallT), plasterMat);
  backWall.position.set(0, floorY + height / 2, -depth / 2 + wallT / 2);
  backWall.castShadow = !isSoftwareGl;
  backWall.receiveShadow = true;

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, height, depth), plasterMat);
  leftWall.position.set(-width / 2 + wallT / 2, floorY + height / 2, 0);
  leftWall.castShadow = !isSoftwareGl;
  leftWall.receiveShadow = true;

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, height, depth), plasterMat);
  rightWall.position.set(width / 2 - wallT / 2, floorY + height / 2, 0);
  rightWall.castShadow = !isSoftwareGl;
  rightWall.receiveShadow = true;

  const frontLeft = new THREE.Mesh(new THREE.BoxGeometry(sideFrontW, height, wallT), plasterMat);
  frontLeft.position.set(-width / 2 + sideFrontW / 2, floorY + height / 2, depth / 2 - wallT / 2);
  frontLeft.castShadow = !isSoftwareGl;
  frontLeft.receiveShadow = true;

  const frontRight = new THREE.Mesh(new THREE.BoxGeometry(sideFrontW, height, wallT), plasterMat);
  frontRight.position.set(width / 2 - sideFrontW / 2, floorY + height / 2, depth / 2 - wallT / 2);
  frontRight.castShadow = !isSoftwareGl;
  frontRight.receiveShadow = true;

  const doorHeader = new THREE.Mesh(
    new THREE.BoxGeometry(doorW + 0.12, Math.max(0.4, height - doorH), wallT),
    woodMat
  );
  doorHeader.position.set(0, floorY + doorH + Math.max(0.4, height - doorH) / 2, depth / 2 - wallT / 2);

  g.add(backWall, leftWall, rightWall, frontLeft, frontRight, doorHeader);

  // Corner timber pillars & doorway frame posts
  const pillarGeo = new THREE.BoxGeometry(0.28, height + 0.08, 0.28);
  const corners: [number, number][] = [
    [-width / 2, -depth / 2],
    [width / 2, -depth / 2],
    [-width / 2, depth / 2],
    [width / 2, depth / 2],
  ];
  for (const [cx, cz] of corners) {
    const p = new THREE.Mesh(pillarGeo, woodMat);
    p.position.set(cx, floorY + height / 2, cz);
    g.add(p);
  }
  const framePostL = new THREE.Mesh(new THREE.BoxGeometry(0.16, doorH + 0.06, 0.34), woodMat);
  framePostL.position.set(-doorW / 2, floorY + doorH / 2, depth / 2 - wallT / 2);
  const framePostR = framePostL.clone();
  framePostR.position.x = doorW / 2;
  g.add(framePostL, framePostR);

  // Interactive sliding Japanese shoji door panel!
  const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.12), woodMat);
  doorMesh.position.set(0, floorY + doorH / 2, depth / 2 - wallT / 2);
  const shojiInset = new THREE.Mesh(new THREE.BoxGeometry(doorW * 0.78, doorH * 0.76, 0.15), paperMat);
  doorMesh.add(shojiInset);
  const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.22), stoneMat);
  doorHandle.position.set(doorW * 0.32, -0.05, 0);
  doorMesh.add(doorHandle);
  g.add(doorMesh);

  const cosY = Math.cos(rotY);
  const sinY = Math.sin(rotY);
  const doorZLocal = depth / 2 - wallT / 2;
  const doorObj: InteractiveDoor = {
    id: doorId,
    x: x + doorZLocal * sinY,
    z: z + doorZLocal * cosY,
    open: false,
    slideProgress: 0,
    doorMesh,
    slideDir: 1,
    slideDist: doorW * 0.94,
  };
  doors.push(doorObj);

  // === FURNISHED JAPANESE INTERIOR (visible when door slides open & when walking inside!) ===
  // Low wooden tea table (chabudai) & sitting cushions (zabuton)
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 0.95), woodMat);
  tableTop.position.set(-width * 0.14, floorY + 0.42, -depth * 0.05);
  tableTop.castShadow = !isSoftwareGl;
  g.add(tableTop);
  for (const [lx, lz] of [[-0.58, -0.34], [0.58, -0.34], [-0.58, 0.34], [0.58, 0.34]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.08), woodMat);
    leg.position.set(-width * 0.14 + lx, floorY + 0.21, -depth * 0.05 + lz);
    g.add(leg);
  }
  const cushion1 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.07, 0.6), cushionMat);
  cushion1.position.set(-width * 0.14 - 0.95, floorY + 0.06, -depth * 0.05);
  const cushion2 = cushion1.clone();
  cushion2.position.x = -width * 0.14 + 0.95;
  g.add(cushion1, cushion2);

  // Small ceramic tea pot on table
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.16, 10), stoneMat);
  pot.position.set(-width * 0.14, floorY + 0.54, -depth * 0.05);
  g.add(pot);

  // Folded futon bed tucked into back-right corner
  const futon = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.18, 2.05), futonMat);
  futon.position.set(width * 0.27, floorY + 0.12, -depth * 0.16);
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.34), paperMat);
  pillow.position.set(width * 0.27, floorY + 0.24, -depth * 0.34);
  g.add(futon, pillow);

  // Warm interior floor lantern (andon)
  const andonBase = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.38), woodMat);
  andonBase.position.set(-width * 0.32, floorY + 0.08, -depth * 0.28);
  const andonGlow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.62, 0.28), paperMat);
  andonGlow.position.set(-width * 0.32, floorY + 0.44, -depth * 0.28);
  g.add(andonBase, andonGlow);

  // Hanging calligraphic scroll on back wall
  const scroll = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.35, 0.06), scrollMat);
  scroll.position.set(0, floorY + height * 0.58, -depth / 2 + wallT + 0.04);
  g.add(scroll);

  // Exterior warm paper window on back wall & wooden porch overhang (engawa)
  const winBack = new THREE.Mesh(new THREE.BoxGeometry(Math.min(2.0, width * 0.32), height * 0.36, 0.08), paperMat);
  winBack.position.set(0, floorY + height * 0.56, -depth / 2 - 0.04);
  const eave = new THREE.Mesh(new THREE.BoxGeometry(width + 0.9, 0.18, 1.3), woodMat);
  eave.position.set(0, floorY + height * 0.78, depth / 2 + 0.55);

  // Sloped overhanging Japanese tiled roof + ridge beam
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(width, depth) * 0.88, 2.35, 4), roofMat);
  roof.position.y = floorY + height + 1.05;
  roof.rotation.y = Math.PI / 4;
  roof.scale.set((width + 1.9) / Math.max(width, depth), 0.92, (depth + 1.9) / Math.max(width, depth));
  roof.castShadow = !isSoftwareGl;
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(width * 0.58, 0.34, 0.42), roofMat);
  ridge.position.y = floorY + height + 2.15;

  g.add(winBack, eave, roof, ridge);
  scene.add(g);

  // Register SOLID wall colliders (plus conditional door collider!)
  addLocalCollider(colliders, x, z, rotY, 0, -depth / 2 + wallT / 2, width / 2, wallT / 2); // back
  addLocalCollider(colliders, x, z, rotY, -width / 2 + wallT / 2, 0, wallT / 2, depth / 2); // left
  addLocalCollider(colliders, x, z, rotY, width / 2 - wallT / 2, 0, wallT / 2, depth / 2); // right
  addLocalCollider(colliders, x, z, rotY, -width / 2 + sideFrontW / 2, doorZLocal, sideFrontW / 2, wallT / 2); // front-left
  addLocalCollider(colliders, x, z, rotY, width / 2 - sideFrontW / 2, doorZLocal, sideFrontW / 2, wallT / 2); // front-right
  addLocalCollider(colliders, x, z, rotY, 0, doorZLocal, doorW / 2, wallT / 2, doorObj); // sliding door!
}

function buildJapaneseShrine(
  scene: THREE.Scene,
  x: number,
  z: number,
  rotY: number,
  woodMat: THREE.MeshStandardMaterial,
  roofMat: THREE.MeshStandardMaterial,
  paperMat: THREE.MeshStandardMaterial,
  isSoftwareGl: boolean
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  // Stone foundation deck
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 0.9, 8.2),
    new THREE.MeshStandardMaterial({ color: 0x3f3937, roughness: 0.9, metalness: 0.05 })
  );
  deck.position.y = 0.45;
  deck.receiveShadow = true;

  // Main wooden hall with glowing shoji paper panels
  const wall = new THREE.Mesh(new THREE.BoxGeometry(8.2, 4.2, 6.2), woodMat);
  wall.position.y = 3.0;
  wall.castShadow = !isSoftwareGl;
  wall.receiveShadow = true;

  const shojiFront = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.5, 0.14), paperMat);
  shojiFront.position.set(0, 2.6, 3.12);
  const shojiBack = shojiFront.clone();
  shojiBack.position.z = -3.12;

  // Curved multi-tier tiled roof
  const roofLower = new THREE.Mesh(new THREE.ConeGeometry(8.8, 2.6, 4), roofMat);
  roofLower.position.y = 6.2;
  roofLower.rotation.y = Math.PI / 4;
  roofLower.scale.set(1.18, 0.85, 0.92);
  roofLower.castShadow = !isSoftwareGl;

  const roofUpper = new THREE.Mesh(new THREE.ConeGeometry(5.4, 2.2, 4), roofMat);
  roofUpper.position.y = 8.4;
  roofUpper.rotation.y = Math.PI / 4;
  roofUpper.scale.set(1.1, 0.88, 0.86);

  const spire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.22, 2.0, 8),
    new THREE.MeshStandardMaterial({ color: 0xc4953d, roughness: 0.3, metalness: 0.88 })
  );
  spire.position.y = 10.1;

  g.add(deck, wall, shojiFront, shojiBack, roofLower, roofUpper, spire);
  scene.add(g);
}

function buildToriiGate(
  scene: THREE.Scene,
  x: number,
  z: number,
  rotY: number,
  scale: number,
  woodMat: THREE.MeshStandardMaterial,
  capMat: THREE.MeshStandardMaterial,
  isSoftwareGl: boolean
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  g.scale.setScalar(scale);

  const pillarL = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.64, 9.6, 12), woodMat);
  pillarL.position.set(-5.8, 4.8, 0);
  pillarL.castShadow = !isSoftwareGl;
  const pillarR = pillarL.clone();
  pillarR.position.x = 5.8;

  const baseL = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.85, 1.0, 10), capMat);
  baseL.position.set(-5.8, 0.5, 0);
  const baseR = baseL.clone();
  baseR.position.x = 5.8;

  const kasagiMain = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.95, 1.25), woodMat);
  kasagiMain.position.set(0, 9.6, 0);
  const kasagiCap = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.42, 1.55), capMat);
  kasagiCap.position.set(0, 10.22, 0);

  const nukiBeam = new THREE.Mesh(new THREE.BoxGeometry(14.0, 0.68, 0.72), woodMat);
  nukiBeam.position.set(0, 7.6, 0);
  const centerPlaque = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.65, 0.32), capMat);
  centerPlaque.position.set(0, 8.65, 0.16);

  g.add(pillarL, pillarR, baseL, baseR, kasagiMain, kasagiCap, nukiBeam, centerPlaque);
  scene.add(g);
}

export function buildArenaEnvironment(
  scene: THREE.Scene,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): ArenaEnvironment {
  // Vast golden-crimson open-world twilight valley atmosphere
  scene.background = new THREE.Color(0x361f22);
  scene.fog = new THREE.FogExp2(0x3b2224, 0.0058);

  // Expansive Sky Dome covering entire enlarged open world
  const skyTex = createSkyDomeTexture();
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(340, 32, 20),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
  );
  scene.add(skyDome);

  // High-Contrast Sunset Lighting for Open-World Depth
  const hemiLight = new THREE.HemisphereLight(0x95b2d6, 0x422a22, 1.15);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffd7a8, 3.05);
  keyLight.position.set(16, 22, -24);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 90;
    keyLight.shadow.camera.left = -22;
    keyLight.shadow.camera.right = 22;
    keyLight.shadow.camera.top = 22;
    keyLight.shadow.camera.bottom = -22;
    keyLight.shadow.bias = -0.00035;
    keyLight.shadow.normalBias = 0.018;
  }
  scene.add(keyLight);
  scene.add(keyLight.target);

  const fillLight = new THREE.DirectionalLight(0xb2c5db, 0.92);
  fillLight.position.set(-28, 18, 36);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xe64c34, 1.18);
  rimLight.position.set(-24, 10, -40);
  scene.add(rimLight);

  // Massive Open-World Ground Terrain (480m × 480m) with Realistic Earth Albedo + High-Relief Bump + Wet Mud Roughness
  const groundSet = createGroundTextures(maxAnisotropy);
  groundSet.map.repeat.set(44, 44);
  groundSet.bumpMap.repeat.set(44, 44);
  groundSet.roughnessMap.repeat.set(44, 44);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(480, 480),
    new THREE.MeshStandardMaterial({
      map: groundSet.map,
      bumpMap: groundSet.bumpMap,
      bumpScale: 0.16,
      roughnessMap: groundSet.roughnessMap,
      roughness: 0.98,
      metalness: 0.03,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Special packed-earth Samurai Duel Ring right near the central plaza (authentic clay dohyō dirt surface)
  const duelRingSoil = new THREE.Mesh(
    new THREE.CircleGeometry(7.2, 40),
    new THREE.MeshStandardMaterial({
      color: 0x7b5b3e,
      map: groundSet.map,
      bumpMap: groundSet.bumpMap,
      bumpScale: 0.19,
      roughnessMap: groundSet.roughnessMap,
      roughness: 0.96,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  duelRingSoil.rotation.x = -Math.PI / 2;
  duelRingSoil.position.set(0, 0.025, -4);
  duelRingSoil.receiveShadow = true;
  const duelRimMat = new THREE.MeshStandardMaterial({ color: 0x3b2c1e, roughness: 0.95 });
  const duelRingRim = new THREE.Mesh(new THREE.TorusGeometry(7.25, 0.22, 8, 42), duelRimMat);
  duelRingRim.rotation.x = Math.PI / 2;
  duelRingRim.position.set(0, 0.04, -4);
  duelRingRim.receiveShadow = true;
  const duelInnerLine = new THREE.Mesh(
    new THREE.RingGeometry(6.75, 6.9, 40),
    new THREE.MeshBasicMaterial({ color: 0xd9c2a0, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
  );
  duelInnerLine.rotation.x = -Math.PI / 2;
  duelInnerLine.position.set(0, 0.032, -4);
  scene.add(duelRingSoil, duelRingRim, duelInnerLine);

  const toriiWoodMat = new THREE.MeshStandardMaterial({
    color: 0x991e22,
    roughness: 0.65,
    metalness: 0.08,
  });
  const toriiCapMat = new THREE.MeshStandardMaterial({
    color: 0x1a1617,
    roughness: 0.55,
    metalness: 0.36,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x2c1f1c,
    roughness: 0.82,
    metalness: 0.08,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x1c1d22,
    roughness: 0.62,
    metalness: 0.25,
  });
  const shojiPaperMat = new THREE.MeshStandardMaterial({
    color: 0xffd79a,
    emissive: 0xff9238,
    emissiveIntensity: 1.9,
    roughness: 0.5,
  });

  const plasterMat = new THREE.MeshStandardMaterial({
    color: 0xcbbba0,
    roughness: 0.9,
    metalness: 0.02,
  });
  const houseStoneMat = new THREE.MeshStandardMaterial({
    color: 0x453e3c,
    roughness: 0.92,
    metalness: 0.05,
  });

  // === ZONE 1: SANTUARIO TORII (Center Avenue leading North to the Lake) ===
  buildToriiGate(scene, 0, -18, 0, 1.0, toriiWoodMat, toriiCapMat, isSoftwareGl);
  buildToriiGate(scene, 0, -32, 0, 0.92, toriiWoodMat, toriiCapMat, isSoftwareGl);
  buildToriiGate(scene, -24, 2, Math.PI / 2, 0.82, toriiWoodMat, toriiCapMat, isSoftwareGl);
  buildToriiGate(scene, 24, 2, Math.PI / 2, 0.82, toriiWoodMat, toriiCapMat, isSoftwareGl);

  // Winding stone pilgrim path linking expanded town zones
  const concreteSet = createConcreteTexture(maxAnisotropy);
  const pathMat = new THREE.MeshStandardMaterial({
    map: concreteSet.map,
    bumpMap: concreteSet.bumpMap,
    bumpScale: 0.04,
    roughness: 0.88,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mainPath = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 176), pathMat);
  mainPath.rotation.x = -Math.PI / 2;
  mainPath.position.set(0, 0.02, -4);
  mainPath.receiveShadow = true;
  const crossPath = new THREE.Mesh(new THREE.PlaneGeometry(168, 5.2), pathMat);
  crossPath.rotation.x = -Math.PI / 2;
  crossPath.position.set(0, 0.022, 2);
  crossPath.receiveShadow = true;
  scene.add(mainPath, crossPath);

  // Dirt road loops for horse-drawn carriages (matching worldLife waypoints!)
  const dirtRoadMat = new THREE.MeshStandardMaterial({
    color: 0x4b392b,
    roughness: 0.96,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const addRoadStrip = (cx: number, cz: number, w: number, l: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), dirtRoadMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(cx, 0.016, cz);
    m.receiveShadow = true;
    scene.add(m);
  };
  // Market loop [-22..22, 10..34]
  addRoadStrip(0, 10, 48, 4.2);
  addRoadStrip(0, 34, 48, 4.2);
  addRoadStrip(-22, 22, 4.2, 28);
  addRoadStrip(22, 22, 4.2, 28);
  // West village loop [-58..-32, -16..26]
  addRoadStrip(-45, -16, 30, 4.0);
  addRoadStrip(-45, 26, 30, 4.0);
  addRoadStrip(-58, 5, 4.0, 46);
  addRoadStrip(-32, 5, 4.0, 46);

  // === ZONE 2: VILLA DEL OESTE (Traditional Shrines + Furnished Feudal Houses with Sliding Doors) ===
  const doors: InteractiveDoor[] = [];
  const colliders: WallCollider[] = [];
  const tatamiMat = new THREE.MeshStandardMaterial({ color: 0x918958, roughness: 0.94, metalness: 0.01 });
  const futonMat = new THREE.MeshStandardMaterial({ color: 0x3b4d63, roughness: 0.88 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: 0x7c2024, roughness: 0.86 });
  const scrollMat = new THREE.MeshStandardMaterial({ color: 0xe6d6b5, roughness: 0.82 });

  buildJapaneseShrine(scene, -45, 4, Math.PI / 2, darkWoodMat, roofMat, shojiPaperMat, isSoftwareGl);
  addLocalCollider(colliders, -45, 4, Math.PI / 2, 0, 0, 5.2, 4.1);
  buildJapaneseShrine(scene, -78, -8, 0.35, darkWoodMat, roofMat, shojiPaperMat, isSoftwareGl);
  addLocalCollider(colliders, -78, -8, 0.35, 0, 0, 5.2, 4.1);

  // 14 Feudal Japanese houses carefully positioned outside carriage loops, stone avenues & lake
  const houseSpecs: [number, number, number, number, number, number][] = [
    // Market square interior & flanks (well-spaced so doors swing freely and you can walk around every home!)
    [-12, 17, 0, 7.6, 5.4, 3.6],
    [12, 17, Math.PI, 7.4, 5.2, 3.8],
    [-12, 27, Math.PI, 7.0, 5.0, 3.5],
    [12, 27, 0, 7.2, 5.2, 3.6],
    // North of market / east & west shrine avenue
    [-15, -11, 0.12, 7.8, 5.6, 3.9],
    [15, -11, -0.1, 7.4, 5.4, 3.7],
    // West village outer perimeter (clear of [-58..-32, -16..26])
    [-69, 10, Math.PI / 2, 8.2, 5.8, 4.0],
    [-69, 22, Math.PI / 2, 7.0, 5.2, 3.5],
    [-46, -26, 0, 8.0, 5.6, 3.8],
    [-46, 37, Math.PI, 7.6, 5.4, 3.6],
    // East & South-East town edge
    [32, 17, -Math.PI / 2, 7.8, 5.6, 3.9],
    [32, 28, -Math.PI / 2, 7.2, 5.2, 3.6],
    [48, -10, -0.25, 7.6, 5.4, 3.8],
    // South road settlement
    [-16, 46, 0.18, 7.6, 5.4, 3.7],
  ];
  houseSpecs.forEach(([hx, hz, ry, hw, hd, hh], i) => {
    buildFeudalHouse(
      scene,
      i + 1,
      hx,
      hz,
      ry,
      hw,
      hd,
      hh,
      plasterMat,
      darkWoodMat,
      roofMat,
      shojiPaperMat,
      houseStoneMat,
      tatamiMat,
      futonMat,
      cushionMat,
      scrollMat,
      isSoftwareGl,
      doors,
      colliders
    );
  });

  // === TIENDA DE KATANAS (Central Plaza Armorer & Blade Shop at x=11.5, z=-2 facing plaza) ===
  const shopGroup = new THREE.Group();
  shopGroup.position.set(KATANA_SHOP_POS.x, 0, KATANA_SHOP_POS.z);
  shopGroup.rotation.y = -Math.PI / 2; // Front counter faces -X toward central plaza & spawn!

  const shopBase = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.24, 4.4), houseStoneMat);
  shopBase.position.y = 0.12;
  shopBase.receiveShadow = true;
  shopGroup.add(shopBase);

  // Back plaster wall & side walls
  const shopBack = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.2, 0.26), plasterMat);
  shopBack.position.set(0, 1.84, -1.75);
  shopBack.castShadow = !isSoftwareGl;
  shopBack.receiveShadow = true;
  const shopLeft = new THREE.Mesh(new THREE.BoxGeometry(0.26, 3.2, 3.5), plasterMat);
  shopLeft.position.set(-2.78, 1.84, -0.1);
  const shopRight = shopLeft.clone();
  shopRight.position.x = 2.78;
  shopGroup.add(shopBack, shopLeft, shopRight);

  // Dark cedar corner posts
  for (const [px, pz] of [[-2.75, 1.55], [2.75, 1.55], [-2.75, -1.7], [2.75, -1.7]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.3, 0.24), darkWoodMat);
    post.position.set(px, 1.86, pz);
    shopGroup.add(post);
  }

  // Front wooden sales counter
  const shopCounter = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.96, 0.85), darkWoodMat);
  shopCounter.position.set(0, 0.72, 1.32);
  shopCounter.castShadow = !isSoftwareGl;
  shopCounter.receiveShadow = true;
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.12, 1.0), toriiWoodMat);
  counterTop.position.set(0, 1.24, 1.32);
  shopGroup.add(shopCounter, counterTop);

  // Traditional sloped tiled roof + crimson ridge
  const shopRoof = new THREE.Mesh(new THREE.ConeGeometry(4.65, 1.95, 4), roofMat);
  shopRoof.rotation.y = Math.PI / 4;
  shopRoof.scale.set(1.16, 1.0, 0.9);
  shopRoof.position.set(0, 4.18, 0.05);
  shopRoof.castShadow = !isSoftwareGl;
  const shopRidge = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 0.34), toriiWoodMat);
  shopRidge.position.set(0, 5.12, 0.05);
  shopGroup.add(shopRoof, shopRidge);

  // Crimson noren fabric curtains hanging from front eave
  const norenMat = new THREE.MeshStandardMaterial({ color: 0x8f1d24, roughness: 0.88, side: THREE.DoubleSide });
  for (let i = -2; i <= 2; i++) {
    const flap = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.72), norenMat);
    flap.position.set(i * 1.02, 2.98, 1.56);
    shopGroup.add(flap);
  }

  // Hanging glowing red paper lanterns (chōchin)
  const shopLanternMat = new THREE.MeshStandardMaterial({
    color: 0xffd18c,
    emissive: 0xff6b1a,
    emissiveIntensity: 1.5,
    roughness: 0.45,
  });
  for (const lx of [-2.35, 2.35]) {
    const lant = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), shopLanternMat);
    lant.scale.set(0.85, 1.18, 0.85);
    lant.position.set(lx, 2.52, 1.88);
    shopGroup.add(lant);
  }

  // Painted wooden signboard reading "KATANAS"
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 128;
  const sCtx = signCanvas.getContext('2d');
  if (sCtx) {
    sCtx.fillStyle = '#241412';
    sCtx.fillRect(0, 0, 512, 128);
    sCtx.strokeStyle = '#d4a353';
    sCtx.lineWidth = 8;
    sCtx.strokeRect(8, 8, 496, 112);
    sCtx.fillStyle = '#f8e7c4';
    sCtx.font = 'bold 64px serif';
    sCtx.textAlign = 'center';
    sCtx.textBaseline = 'middle';
    sCtx.fillText('ARMERÍA', 256, 66);
  }
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 0.72, 0.12),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.65 })
  );
  signBoard.position.set(0, 3.65, 1.92);
  shopGroup.add(signBoard);

  // Gleaming forged katana & elemental legendary blade rack inside & atop counter!
  const displaySteelMat = new THREE.MeshStandardMaterial({
    color: 0xe6edf5,
    metalness: 0.94,
    roughness: 0.12,
  });
  const displayGoldMat = new THREE.MeshStandardMaterial({
    color: 0xd4a353,
    metalness: 0.86,
    roughness: 0.24,
  });
  const displayGripMat = new THREE.MeshStandardMaterial({ color: 0x6b1d24, roughness: 0.72 });
  const rackPostL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.75, 0.18), darkWoodMat);
  rackPostL.position.set(-1.35, 1.35, -1.3);
  const rackPostR = rackPostL.clone();
  rackPostR.position.x = 1.35;
  shopGroup.add(rackPostL, rackPostR);
  const legendaryDisplayColors: [number, number, number][] = [
    [0xffd54f, 0xf59e0b, 0.5],  // Oro
    [0x7dd3fc, 0x0ea5e9, 0.6],  // Agua
    [0xfdba74, 0xf97316, 0.75], // Fuego
    [0xef4444, 0xdc2626, 0.95], // Lava
    [0xd1fae5, 0x10b981, 0.55], // Tornado
  ];
  legendaryDisplayColors.forEach(([col, em, emI], i) => {
    const ry = 0.74 + i * 0.34;
    const bMat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: em,
      emissiveIntensity: emI,
      metalness: 0.72,
      roughness: 0.2,
    });
    const blade = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.048, 0.02), bMat);
    blade.position.set(0.25, ry, -1.26);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.13, 0.11), displayGoldMat);
    guard.position.set(-0.76, ry, -1.26);
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.56, 8), displayGripMat);
    hilt.rotation.z = Math.PI / 2;
    hilt.position.set(-1.05, ry, -1.26);
    shopGroup.add(blade, guard, hilt);
  });

  // Standing Yari spears & Naginata polearms beside the front corner!
  const poleSpecs: [number, number, boolean][] = [
    [-2.42, 1.05, false],
    [-2.18, 1.05, true],
    [2.18, 1.05, false],
    [2.42, 1.05, true],
  ];
  poleSpecs.forEach(([px, pz, isNaginata]) => {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 2.55, 8), darkWoodMat);
    shaft.position.set(px, 1.48, pz);
    const tip = isNaginata
      ? new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.62, 0.085), displaySteelMat)
      : new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.48, 4), displaySteelMat);
    tip.position.set(px, 2.95, pz);
    shopGroup.add(shaft, tip);
  });

  // Showcase Kunai, Tantō & Golden Katana resting on the front counter + golden Ryō coin tray
  const counterBlade = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 0.032, 0.055),
    new THREE.MeshStandardMaterial({ color: 0xffd54f, emissive: 0xf59e0b, emissiveIntensity: 0.45, metalness: 0.85, roughness: 0.2 })
  );
  counterBlade.position.set(-0.55, 1.34, 1.32);
  const counterGuard = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.12), displayGoldMat);
  counterGuard.position.set(-1.28, 1.35, 1.32);
  const counterHilt = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.42, 8), displayGripMat);
  counterHilt.rotation.z = Math.PI / 2;
  counterHilt.position.set(-1.48, 1.34, 1.32);
  for (let k = 0; k < 3; k++) {
    const kunai = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.28, 4), displaySteelMat);
    kunai.rotation.x = Math.PI / 2;
    kunai.position.set(0.55 + k * 0.24, 1.33, 1.32);
    shopGroup.add(kunai);
  }
  const coinTray = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.06, 12), displayGoldMat);
  coinTray.position.set(1.68, 1.33, 1.32);
  shopGroup.add(counterBlade, counterGuard, counterHilt, coinTray);

  // Calm Master Swordsmith / Shopkeeper standing behind the counter
  const smithSkinMat = new THREE.MeshStandardMaterial({ color: 0xe8cfb8, roughness: 0.65 });
  const smithRobeMat = new THREE.MeshStandardMaterial({ color: 0x3a2824, roughness: 0.88 });
  const smithTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.9, 12), smithRobeMat);
  smithTorso.position.set(0, 1.32, 0.15);
  const smithHead = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), smithSkinMat);
  smithHead.position.set(0, 1.98, 0.15);
  const smithBand = new THREE.Mesh(new THREE.TorusGeometry(0.182, 0.025, 6, 16), norenMat);
  smithBand.rotation.x = Math.PI / 2;
  smithBand.position.set(0, 2.04, 0.15);
  const smithBeard = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.16, 8), new THREE.MeshStandardMaterial({ color: 0x221b18, roughness: 0.9 }));
  smithBeard.rotation.x = Math.PI;
  smithBeard.position.set(0, 1.82, 0.3);
  shopGroup.add(smithTorso, smithHead, smithBand, smithBeard);

  scene.add(shopGroup);
  // Solid collider covering the shop footprint so players walk up cleanly to the front counter
  addLocalCollider(colliders, KATANA_SHOP_POS.x, KATANA_SHOP_POS.z, -Math.PI / 2, 0, 0, 2.95, 1.88);

  // === ZONE 3: PUENTE DEL LAGO (North Reflective Pond + Crimson Bridge + Grand Pagoda) ===
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x162934,
    roughness: 0.08,
    metalness: 0.84,
    transparent: true,
    opacity: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(128, 26), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(2, 0.04, -46);
  scene.add(water);

  // Scenic Flowing River branching south from the eastern end of the lake (x=58, width=13m)
  const river = new THREE.Mesh(new THREE.PlaneGeometry(13, 120), waterMat);
  river.rotation.x = -Math.PI / 2;
  river.position.set(58, 0.042, 12);
  scene.add(river);

  // Rocky sandy riverbanks lining both sides of the river
  const bankMat = new THREE.MeshStandardMaterial({ color: 0x5c4f3d, roughness: 0.95 });
  const bankW = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 118), bankMat);
  bankW.rotation.x = -Math.PI / 2;
  bankW.position.set(50.8, 0.025, 13);
  const bankE = bankW.clone();
  bankE.position.x = 65.2;
  scene.add(bankW, bankE);

  // Wooden footbridge crossing the river to the bamboo forest (z = 2 matching crossPath!)
  const riverBridge = new THREE.Mesh(new THREE.BoxGeometry(16, 0.4, 4.8), darkWoodMat);
  riverBridge.position.set(58, 0.22, 2);
  riverBridge.receiveShadow = true;
  const rBridgeRailN = new THREE.Mesh(new THREE.BoxGeometry(16, 0.95, 0.24), toriiWoodMat);
  rBridgeRailN.position.set(58, 0.8, -0.2);
  const rBridgeRailS = rBridgeRailN.clone();
  rBridgeRailS.position.z = 4.2;
  scene.add(riverBridge, rBridgeRailN, rBridgeRailS);

  // 2 Wooden Fishing Docks jutting over the river (matching fishermen in worldLife.ts!)
  const buildDock = (dockZ: number) => {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.28, 3.2), darkWoodMat);
    deck.position.set(54.2, 0.26, dockZ);
    deck.receiveShadow = true;
    scene.add(deck);
    for (const [px, pz] of [[52.2, dockZ - 1.3], [52.2, dockZ + 1.3], [57.2, dockZ - 1.3], [57.2, dockZ + 1.3]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.3, 8), darkWoodMat);
      post.position.set(px, 0.48, pz);
      scene.add(post);
    }
  };
  buildDock(16);
  buildDock(36);

  // Expanding water ripple rings right where the fishermen's lines dip into the river & beach bay
  const rippleMat = new THREE.MeshBasicMaterial({
    color: 0xaad4e6,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const riverRipples: { mesh: THREE.Mesh; phase: number }[] = [
    { x: 60.2, z: 16 },
    { x: 60.2, z: 36 },
    { x: 56.2, z: 26 },
    { x: 60.2, z: 79 },
  ].map((pt, i) => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.28, 18), rippleMat.clone());
    m.rotation.x = -Math.PI / 2;
    m.position.set(pt.x, 0.055, pt.z);
    scene.add(m);
    return { mesh: m, phase: i * 0.28 };
  });

  // === PLAYA DEL ESTE (Golden sandy beach, connected coastal bay, wooden boat pier & foam waves) ===
  const sandMat = new THREE.MeshStandardMaterial({
    color: 0xc2a878,
    roughness: 0.94,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const beachSand = new THREE.Mesh(new THREE.PlaneGeometry(78, 72), sandMat);
  beachSand.rotation.x = -Math.PI / 2;
  beachSand.position.set(74, 0.018, 96);
  beachSand.receiveShadow = true;
  scene.add(beachSand);

  // Shallow sandy seabed fading into the bay water so player sees the shore clearly
  const wetSandMat = new THREE.MeshStandardMaterial({
    color: 0x8e7954,
    roughness: 0.45,
    metalness: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const wetSandStrip = new THREE.Mesh(new THREE.PlaneGeometry(68, 66), wetSandMat);
  wetSandStrip.rotation.x = -Math.PI / 2;
  wetSandStrip.position.set(84, 0.022, 98);
  wetSandStrip.receiveShadow = true;
  scene.add(wetSandStrip);

  // Calm blue-teal coastal bay connecting seamlessly from the southern mouth of the river!
  const bayWater = new THREE.Mesh(new THREE.PlaneGeometry(74, 66), waterMat);
  bayWater.rotation.x = -Math.PI / 2;
  bayWater.position.set(92, 0.044, 101);
  scene.add(bayWater);

  // Animated white shoreline foam bands gently washing up onto the sandy beach
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xe6f2f5,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beachWaves: { mesh: THREE.Mesh; baseX: number; phase: number }[] = [0, 1, 2].map((i) => {
    const wf = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 62), foamMat.clone());
    wf.rotation.x = -Math.PI / 2;
    const baseX = 56.2 + i * 2.1;
    wf.position.set(baseX, 0.052, 101);
    scene.add(wf);
    return { mesh: wf, baseX, phase: i * 0.34 };
  });

  // Wooden Boat Pier / Embarcadero jutting out into the beach bay (for moored fishing boats!)
  const beachPier = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.32, 3.6), darkWoodMat);
  beachPier.position.set(52.2, 0.24, 82);
  beachPier.receiveShadow = true;
  scene.add(beachPier);
  for (const [px, pz] of [
    [47.5, 80.5],
    [47.5, 83.5],
    [52.5, 80.5],
    [52.5, 83.5],
    [57.5, 80.5],
    [57.5, 83.5],
  ]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 1.35, 8), darkWoodMat);
    post.position.set(px, 0.5, pz);
    post.castShadow = !isSoftwareGl;
    scene.add(post);
  }

  // Beach details: wooden shade awning, driftwood logs, crates & coastal boulders (outside pier walkway!)
  const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.12, 3.4), sandMat);
  canopyRoof.position.set(44.5, 2.55, 92);
  canopyRoof.rotation.z = 0.08;
  canopyRoof.castShadow = !isSoftwareGl;
  scene.add(canopyRoof);
  for (const [px, pz] of [
    [42.6, 90.6],
    [46.4, 90.6],
    [42.6, 93.4],
    [46.4, 93.4],
  ]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.55, 7), darkWoodMat);
    pole.position.set(px, 1.27, pz);
    scene.add(pole);
  }
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x6f5133, roughness: 0.88 });
  for (const [cx, cz, s] of [
    [48.5, 87.2, 0.72],
    [49.3, 87.6, 0.54],
    [45.8, 76.2, 0.68],
  ]) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.8, s), crateMat);
    crate.position.set(cx, s * 0.4, cz);
    crate.castShadow = !isSoftwareGl;
    crate.receiveShadow = true;
    scene.add(crate);
  }
  // Smooth coastal rock outcrops on the southern edge of the beach
  const beachRockMat = new THREE.MeshStandardMaterial({ color: 0x4f4b48, roughness: 0.82 });
  for (const [rx, rz, rr] of [
    [49, 114, 1.5],
    [53, 119, 1.9],
    [44, 67, 1.2],
  ]) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rr, 0), beachRockMat);
    rock.scale.set(1.2, 0.65, 1.0);
    rock.position.set(rx, rr * 0.35, rz);
    rock.receiveShadow = true;
    scene.add(rock);
  }

  // Wide dirt trail from Mercado / Ruinas heading directly to Playa del Este
  const beachTrail = new THREE.Mesh(new THREE.PlaneGeometry(42, 4.6), dirtRoadMat);
  beachTrail.rotation.x = -Math.PI / 2;
  beachTrail.position.set(30, 0.015, 82);
  beachTrail.receiveShadow = true;
  scene.add(beachTrail);

  // Bridge deck & crimson railings spanning across the northern lake
  const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.45, 28), darkWoodMat);
  bridgeDeck.position.set(0, 0.25, -46);
  bridgeDeck.receiveShadow = true;
  const railL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.15, 28), toriiWoodMat);
  railL.position.set(-3.45, 0.95, -46);
  const railR = railL.clone();
  railR.position.x = 3.45;
  scene.add(bridgeDeck, railL, railR);

  // Distant Grand Pagoda on the northern shore overlooking the entire valley
  buildJapaneseShrine(scene, 0, -74, 0, darkWoodMat, roofMat, shojiPaperMat, isSoftwareGl);
  addLocalCollider(colliders, 0, -74, 0, 0, 0, 5.2, 4.1);

  // === ZONE 4: BOSQUE DE BAMBÚ (East of the river — InstancedMesh for silky FPS) ===
  const bambooCount = 320;
  const bambooGeo = new THREE.CylinderGeometry(0.14, 0.2, 13.5, 6);
  const bambooMat = new THREE.MeshStandardMaterial({
    color: 0x2e4a2d,
    roughness: 0.68,
    metalness: 0.04,
  });
  const bambooMesh = new THREE.InstancedMesh(bambooGeo, bambooMat, bambooCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < bambooCount; i++) {
    const bx = 68 + Math.random() * 54;
    const bz = -58 + Math.random() * 124;
    const scaleY = 0.75 + Math.random() * 0.6;
    dummy.position.set(bx, 6.2 * scaleY, bz);
    dummy.rotation.set((Math.random() - 0.5) * 0.08, Math.random() * Math.PI, (Math.random() - 0.5) * 0.08);
    dummy.scale.set(0.8 + Math.random() * 0.45, scaleY, 0.8 + Math.random() * 0.45);
    dummy.updateMatrix();
    bambooMesh.setMatrixAt(i, dummy.matrix);
  }
  bambooMesh.computeBoundingSphere();
  bambooMesh.castShadow = !isSoftwareGl;
  bambooMesh.receiveShadow = true;
  scene.add(bambooMesh);

  // Scattered Crimson Japanese Maple Trees (Momiji) across all expanded zones
  const mapleCount = 48;
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 4.4, 7);
  const canopyGeo = new THREE.DodecahedronGeometry(2.6, 1);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x8f1f21,
    roughness: 0.85,
    metalness: 0.04,
  });
  const trunks = new THREE.InstancedMesh(trunkGeo, darkWoodMat, mapleCount);
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, mapleCount);
  for (let i = 0; i < mapleCount; i++) {
    const ang = (i / mapleCount) * Math.PI * 2 + 0.12;
    const rad = 52 + (i % 6) * 14;
    const mx = Math.cos(ang) * rad;
    const mz = Math.sin(ang) * rad;
    if (mz < -31 && mz > -61 && Math.abs(mx) < 58) continue;
    const s = 0.85 + (i % 4) * 0.25;
    dummy.position.set(mx, 2.1 * s, mz);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(mx, 4.9 * s, mz);
    dummy.scale.set(s * 1.25, s * 0.72, s * 1.18);
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);
  }
  trunks.computeBoundingSphere();
  canopies.computeBoundingSphere();
  scene.add(trunks, canopies);

  // === ZONE 5: RUINAS ANTIGUAS (South Stone Monoliths) ===
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x4b4442,
    bumpMap: concreteSet.bumpMap,
    bumpScale: 0.05,
    roughness: 0.88,
    metalness: 0.06,
  });
  const ruinSpecs: [number, number, number, number, number][] = [
    [-22, 54, 2.6, 5.4, 0.2],
    [-9, 62, 3.0, 3.8, -0.3],
    [11, 59, 2.2, 6.2, 0.12],
    [22, 50, 3.4, 4.0, -0.25],
    [0, 74, 4.8, 7.6, 0],
    [-12, -16, 3.8, 1.5, 0.28],
    [12, -16, 3.8, 1.5, -0.28],
  ];
  for (const [rx, rz, rw, rh, ry] of ruinSpecs) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(rw, rh, 1.4), stoneMat);
    pillar.position.set(rx, rh / 2, rz);
    pillar.rotation.y = ry;
    pillar.castShadow = !isSoftwareGl;
    pillar.receiveShadow = true;
    scene.add(pillar);
    addLocalCollider(colliders, rx, rz, ry, 0, 0, rw / 2, 0.72);
  }

  // Far Surrounding Mountain Range (keeps horizon dramatic at ~195m radius)
  const mountainMatFar = new THREE.MeshStandardMaterial({ color: 0x22171b, roughness: 0.96, metalness: 0.02 });
  const mountainMatNear = new THREE.MeshStandardMaterial({ color: 0x2f2124, roughness: 0.94, metalness: 0.04 });
  const peakCount = 48;
  for (let i = 0; i < peakCount; i++) {
    const angle = (i / peakCount) * Math.PI * 2;
    const dist = 175 + (i % 3) * 20;
    const height = 28 + ((i * 7) % 34);
    const radius = 22 + ((i * 3) % 14);
    const peak = new THREE.Mesh(
      new THREE.ConeGeometry(radius, height, 7),
      i % 2 === 0 ? mountainMatFar : mountainMatNear
    );
    peak.position.set(Math.cos(angle) * dist, height / 2 - 1.2, Math.sin(angle) * dist);
    peak.rotation.y = angle + i;
    scene.add(peak);
  }

  // Scattered Volcanic Boulders across the open valley
  const rockGeo = new THREE.DodecahedronGeometry(0.9, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x352f30,
    bumpMap: groundSet.bumpMap,
    bumpScale: 0.06,
    roughness: 0.92,
    metalness: 0.06,
  });
  const rockCount = 76;
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  for (let i = 0; i < rockCount; i++) {
    const angle = (i / rockCount) * Math.PI * 2 + 0.15;
    const dist = 54 + (i % 7) * 12;
    const scale = 0.8 + (i % 4) * 0.55;
    dummy.position.set(Math.cos(angle) * dist, scale * 0.35, Math.sin(angle) * dist);
    dummy.rotation.set(i * 0.4, i * 0.9, 0);
    dummy.scale.set(scale * 1.25, scale * 0.72, scale);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
  }
  rocks.computeBoundingSphere();
  rocks.castShadow = !isSoftwareGl;
  rocks.receiveShadow = true;
  scene.add(rocks);

  // Stone Lanterns (Tōrō) marking the roads, market corners & bridge entrances
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd280,
    emissive: 0xff8c2b,
    emissiveIntensity: 3.4,
    roughness: 0.35,
  });
  const lanternPositions: [number, number][] = [
    [-7, -14],
    [7, -14],
    [-6, -34],
    [6, -34],
    [-25, 10],
    [25, 10],
    [-25, 34],
    [25, 34],
    [-32, -3],
    [32, -3],
    [-58, -16],
    [-58, 26],
    [-8, 42],
    [8, 42],
  ];
  for (let i = 0; i < lanternPositions.length; i++) {
    const [lx, lz] = lanternPositions[i];
    const tGroup = new THREE.Group();
    tGroup.position.set(lx, 0, lz);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 0.9), stoneMat);
    plinth.position.y = 0.14;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 2.2, 8), stoneMat);
    shaft.position.y = 1.35;
    const fireBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.46), lanternGlowMat);
    fireBox.position.y = 2.65;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.82, 0.48, 4), stoneMat);
    roof.position.y = 3.12;
    roof.rotation.y = Math.PI / 4;

    tGroup.add(plinth, shaft, fireBox, roof);
    if (!isSoftwareGl && i < 2) {
      const pLight = new THREE.PointLight(0xff9b45, 5.5, 18, 1.5);
      pLight.position.set(0, 2.65, 0);
      tGroup.add(pLight);
    }
    scene.add(tGroup);
  }

  // Atmospheric Floating Embers & Falling Maple Petals across the expanded open world
  const emberCount = 260;
  const emberPositions = new Float32Array(emberCount * 3);
  for (let i = 0; i < emberCount; i++) {
    emberPositions[i * 3] = (Math.random() - 0.5) * 220;
    emberPositions[i * 3 + 1] = 0.4 + Math.random() * 14;
    emberPositions[i * 3 + 2] = (Math.random() - 0.5) * 220;
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPositions, 3));
  const emberTex = createEmberParticleTexture();
  const embers = new THREE.Points(
    emberGeo,
    new THREE.PointsMaterial({
      map: emberTex,
      size: 0.3,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  scene.add(embers);

  const contactShadowTex = createContactShadowTexture();
  const metalBumpTex = createMetalBumpTexture(maxAnisotropy);

  const updateDoors = (dt: number) => {
    for (const d of doors) {
      const target = d.open ? 1 : 0;
      if (Math.abs(d.slideProgress - target) > 0.002) {
        d.slideProgress = THREE.MathUtils.damp(d.slideProgress, target, 8.5, dt);
        d.doorMesh.position.x = d.slideProgress * d.slideDist * d.slideDir;
      }
    }
    for (const rr of riverRipples) {
      rr.phase = (rr.phase + dt * 0.65) % 1;
      const scale = 0.8 + rr.phase * 4.2;
      rr.mesh.scale.setScalar(scale);
      (rr.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - rr.phase) * 0.45;
    }
    for (const bw of beachWaves) {
      bw.phase = (bw.phase + dt * 0.32) % 1;
      bw.mesh.position.x = bw.baseX - Math.sin(bw.phase * Math.PI) * 1.45;
      (bw.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(bw.phase * Math.PI) * 0.42;
    }
  };

  // Water region test covering the northern lake, eastern river, and Playa del Este bay
  const isWaterAt = (x: number, z: number): boolean => {
    const inLake = x >= -62 && x <= 66 && z >= -59 && z <= -33;
    const inRiver = x >= 51.5 && x <= 64.5 && z >= -48 && z <= 72;
    const inBay = x >= 55 && x <= 129 && z >= 68 && z <= 134;
    return inLake || inRiver || inBay;
  };

  // Smooth OBB circle-vs-wall collision solver (keeps player, enemies & villagers out of walls and closed doors!)
  const resolveCollisions = (inX: number, inZ: number, radius: number): { x: number; z: number } => {
    let x = inX;
    let z = inZ;
    for (let iter = 0; iter < 2; iter++) {
      for (const c of colliders) {
        if (c.doorRef && c.doorRef.open) continue;
        const dx = x - c.cx;
        const dz = z - c.cz;
        // Skip far walls quickly
        if (Math.abs(dx) > c.hx + c.hz + radius + 1 || Math.abs(dz) > c.hx + c.hz + radius + 1) continue;
        const lx = dx * c.cosY - dz * c.sinY;
        const lz = dx * c.sinY + dz * c.cosY;
        const clx = Math.max(-c.hx, Math.min(c.hx, lx));
        const clz = Math.max(-c.hz, Math.min(c.hz, lz));
        const ox = lx - clx;
        const oz = lz - clz;
        const distSq = ox * ox + oz * oz;
        if (distSq < radius * radius) {
          let plx = 0;
          let plz = 0;
          if (distSq > 1e-6) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            plx = (ox / dist) * push;
            plz = (oz / dist) * push;
          } else {
            const penX = c.hx - Math.abs(lx) + radius;
            const penZ = c.hz - Math.abs(lz) + radius;
            if (penX < penZ) {
              plx = lx >= 0 ? penX : -penX;
            } else {
              plz = lz >= 0 ? penZ : -penZ;
            }
          }
          x += plx * c.cosY + plz * c.sinY;
          z += -plx * c.sinY + plz * c.cosY;
        }
      }
    }
    return { x, z };
  };

  const dispose = () => {
    groundSet.dispose();
    concreteSet.dispose();
    skyTex.dispose();
    emberTex.dispose();
    contactShadowTex.dispose();
    metalBumpTex.dispose();
    emberGeo.dispose();
    tatamiMat.dispose();
    futonMat.dispose();
    cushionMat.dispose();
    scrollMat.dispose();
    waterMat.dispose();
    bankMat.dispose();
    rippleMat.dispose();
    sandMat.dispose();
    wetSandMat.dispose();
    foamMat.dispose();
    crateMat.dispose();
    beachRockMat.dispose();
  };

  return {
    contactShadowTex,
    metalBumpTex,
    embers,
    bambooMesh,
    keyLight,
    doors,
    colliders,
    updateDoors,
    resolveCollisions,
    isWaterAt,
    dispose,
  };
}

let sharedEnemySkinTex: ReturnType<typeof createHumanSkinTextures> | null = null;
let sharedEnemyHairTex: ReturnType<typeof createHairStrandsTexture> | null = null;
let sharedEnemyFabricTex: ReturnType<typeof createWovenFabricTextures> | null = null;

function getSharedEnemyTextures() {
  if (!sharedEnemySkinTex) sharedEnemySkinTex = createHumanSkinTextures(4);
  if (!sharedEnemyHairTex) sharedEnemyHairTex = createHairStrandsTexture(4);
  if (!sharedEnemyFabricTex) sharedEnemyFabricTex = createWovenFabricTextures(4, [215, 210, 200], [170, 165, 155], 3, 3);
  return { skinTex: sharedEnemySkinTex, hairTex: sharedEnemyHairTex, fabricTex: sharedEnemyFabricTex };
}

const ENEMY_PALETTES = [
  { kimono: 0x262e3d, accent: 0x6e1f24, hakama: 0x1d1c22, skinTint: 0xf4e4d6 },
  { kimono: 0x3b2a26, accent: 0x7c251c, hakama: 0x221d1a, skinTint: 0xead4c2 },
  { kimono: 0x2b3329, accent: 0x5d241e, hakama: 0x1e201b, skinTint: 0xf0dfce },
  { kimono: 0x2a2630, accent: 0x802028, hakama: 0x1c1920, skinTint: 0xe6cdb8 },
];

export function createEnemyTarget3D(
  id: number,
  x: number,
  z: number,
  vx: number,
  minX: number,
  maxX: number,
  contactShadowTex: THREE.Texture,
  metalBumpTex?: THREE.Texture
): EnemyTarget3D {
  const palette = ENEMY_PALETTES[(id - 1) % ENEMY_PALETTES.length];
  const { skinTex, hairTex, fabricTex } = getSharedEnemyTextures();

  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.45, 1.45),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const skinMat = new THREE.MeshStandardMaterial({
    color: palette.skinTint,
    map: skinTex.map,
    bumpMap: skinTex.bumpMap,
    bumpScale: 0.01,
    roughnessMap: skinTex.roughnessMap,
    roughness: 0.62,
    metalness: 0.02,
  });
  const kimonoMat = new THREE.MeshStandardMaterial({
    color: palette.kimono,
    bumpMap: fabricTex.bumpMap,
    bumpScale: 0.022,
    roughnessMap: fabricTex.roughnessMap,
    roughness: 0.88,
    metalness: 0.03,
  });
  const hakamaMat = new THREE.MeshStandardMaterial({
    color: palette.hakama,
    bumpMap: fabricTex.bumpMap,
    bumpScale: 0.024,
    roughnessMap: fabricTex.roughnessMap,
    roughness: 0.9,
    metalness: 0.02,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: palette.accent,
    bumpMap: fabricTex.bumpMap,
    bumpScale: 0.018,
    roughness: 0.78,
    metalness: 0.05,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x3b2820,
    roughness: 0.62,
    metalness: 0.08,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x262224,
    bumpMap: metalBumpTex ?? null,
    bumpScale: 0.015,
    roughness: 0.42,
    metalness: 0.72,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    map: hairTex.map,
    bumpMap: hairTex.bumpMap,
    bumpScale: 0.022,
    roughness: 0.58,
    metalness: 0.06,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xc29b4a,
    roughness: 0.28,
    metalness: 0.88,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xd9dde2,
    roughness: 0.16,
    metalness: 0.94,
  });
  const woundMatBase = new THREE.MeshStandardMaterial({
    color: 0x6b0b10,
    roughness: 0.22,
    metalness: 0.08,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  // === REALISTIC HUMAN LEGS (Hakama trousers, wrapped shins, tabi boots) ===
  const makeLeg = (side: -1 | 1): THREE.Group => {
    const p = new THREE.Group();
    p.position.set(side * 0.145, 0.88, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.105, 0.46, 12), hakamaMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.062, 0.36, 12), leatherMat);
    shin.position.set(0, -0.58, 0);
    shin.castShadow = true;
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.009, 6, 12), accentMat);
    wrap.rotation.x = Math.PI / 2;
    wrap.position.set(0, -0.49, 0);
    const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.11, 6, 10), kimonoMat);
    foot.rotation.x = Math.PI / 2;
    foot.scale.set(1.05, 0.82, 1);
    foot.position.set(0, -0.81, 0.05);
    p.add(thigh, shin, wrap, foot);
    return p;
  };
  const legLPivot = makeLeg(-1);
  const legRPivot = makeLeg(1);

  // Pelvis & sash belt
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.25, 0.28, 16), hakamaMat);
  pelvis.scale.set(1.08, 1, 0.72);
  pelvis.position.set(0, 0.9, 0);
  pelvis.castShadow = true;

  const obi = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.032, 8, 22), accentMat);
  obi.rotation.x = Math.PI / 2;
  obi.scale.set(1.08, 0.76, 1);
  obi.position.set(0, 1.0, 0);

  // Upper body pivot for realistic hit flinch, hunching & stagger
  const upperPivot = new THREE.Group();
  upperPivot.position.set(0, 1.0, 0);
  bodyPivot.add(legLPivot, legRPivot, pelvis, obi, upperPivot);

  // Natural human kimono torso + light leather chest armor (do)
  const bodyGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.185, 0.02),
      new THREE.Vector2(0.205, 0.22),
      new THREE.Vector2(0.24, 0.44),
      new THREE.Vector2(0.205, 0.56),
      new THREE.Vector2(0.085, 0.61),
      new THREE.Vector2(0, 0.61),
    ],
    18
  );
  bodyGeo.scale(1.06, 1, 0.72);
  const bodyMesh = new THREE.Mesh(bodyGeo, kimonoMat);
  bodyMesh.castShadow = true;
  bodyMesh.userData = { targetId: id, part: 'body' };

  const chestGuard = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.29), leatherMat);
  chestGuard.position.set(0, 0.34, 0.02);
  chestGuard.castShadow = true;

  const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.24, 0.26), armorMat);
  shoulderL.position.set(-0.29, 0.47, 0);
  shoulderL.rotation.z = 0.32;
  shoulderL.castShadow = true;
  const shoulderR = shoulderL.clone();
  shoulderR.position.x = 0.29;
  shoulderR.rotation.z = -0.32;

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.06), accentMat);
  collar.position.set(0, 0.46, 0.145);
  collar.rotation.x = -0.25;

  // Neck + realistic human head (skin, nose, eyebrows, dark eyes, ears, stubble, topknot)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.13, 14), skinMat);
  neck.position.set(0, 0.65, 0);
  neck.castShadow = true;

  const headGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, -0.095),
      new THREE.Vector2(0.048, -0.088),
      new THREE.Vector2(0.082, -0.052),
      new THREE.Vector2(0.098, 0.0),
      new THREE.Vector2(0.102, 0.065),
      new THREE.Vector2(0.096, 0.125),
      new THREE.Vector2(0.072, 0.172),
      new THREE.Vector2(0, 0.188),
    ],
    20
  );
  headGeo.scale(0.92, 1, 1.06);
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.position.set(0, 0.78, 0);
  headMesh.castShadow = true;
  headMesh.userData = { targetId: id, part: 'head' };

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.05, 8), skinMat);
  nose.scale.set(0.85, 1.0, 1.2);
  nose.position.set(0, 0.775, 0.104);
  nose.rotation.x = 0.34;
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), skinMat);
  noseTip.scale.set(1.15, 0.78, 0.9);
  noseTip.position.set(0, 0.758, 0.11);
  upperPivot.add(noseTip);

  const enemyLips = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.0055, 0.026, 4, 8),
    new THREE.MeshStandardMaterial({ color: 0x996353, roughness: 0.6 })
  );
  enemyLips.rotation.z = Math.PI / 2;
  enemyLips.position.set(0, 0.733, 0.095);
  upperPivot.add(enemyLips);

  const earL = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), skinMat);
  earL.scale.set(0.45, 1.05, 0.72);
  earL.position.set(-0.094, 0.78, -0.006);
  const earR = earL.clone();
  earR.position.x = 0.094;

  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xece6df, roughness: 0.24 });
  const irisMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a120e,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const makeEye = (side: -1 | 1): THREE.Group => {
    const eg = new THREE.Group();
    eg.position.set(side * 0.034, 0.8, 0.09);
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), scleraMat);
    w.scale.set(1.2, 0.6, 0.55);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), irisMat);
    iris.position.set(0, 0, 0.005);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.002, 6, 6), glintMat);
    glint.position.set(side * 0.0024, 0.0025, 0.012);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0034, 0.028, 4, 8), hairMat);
    brow.rotation.z = Math.PI / 2 + side * 0.14;
    brow.position.set(0, 0.018, 0.005);
    eg.add(w, iris, glint, brow);
    return eg;
  };
  const eyeL = makeEye(-1);
  const eyeR = makeEye(1);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.108, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hairCap.scale.set(0.95, 1.02, 1.1);
  hairCap.position.set(0, 0.79, -0.012);

  const topknot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.11, 10), hairMat);
  topknot.position.set(0, 0.94, -0.055);
  topknot.rotation.x = -0.58;

  // Varied open-face samurai headgear (even IDs: straw Jingasa hat, odd IDs: iron Kabuto crown)
  const headgear =
    id % 2 === 0
      ? (() => {
          const j = new THREE.Mesh(
            new THREE.ConeGeometry(0.32, 0.13, 18),
            new THREE.MeshStandardMaterial({ color: 0x3b2c1d, roughness: 0.78 })
          );
          j.position.set(0, 0.92, 0);
          j.castShadow = true;
          return j;
        })()
      : (() => {
          const kGroup = new THREE.Group();
          const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.21, 0.06, 12), armorMat);
          brim.position.set(0, 0.87, -0.01);
          const crest = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.025), goldMat);
          crest.position.set(0, 0.92, 0.11);
          kGroup.add(brim, crest);
          return kGroup;
        })();

  // Small headband accent (used as subtle attack telegraph gleam instead of glowing robot visor!)
  const visorMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.102, 0.011, 6, 20),
    new THREE.MeshStandardMaterial({
      color: 0x8f1d24,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.78,
    })
  );
  visorMesh.rotation.x = Math.PI / 2 - 0.12;
  visorMesh.scale.set(0.95, 1.08, 1);
  visorMesh.position.set(0, 0.84, 0.004);

  // Left natural arm (kimono sleeve + leather bracer + human hand)
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.275, 0.48, 0);
  const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.088, 0.28, 10), kimonoMat);
  lSleeve.position.set(-0.02, -0.14, 0.05);
  lSleeve.rotation.x = -0.4;
  lSleeve.castShadow = true;
  const lBracer = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.038, 0.24, 10), leatherMat);
  lBracer.position.set(-0.02, -0.26, 0.17);
  lBracer.rotation.x = -1.1;
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), skinMat);
  lHand.position.set(-0.02, -0.29, 0.29);
  leftArmPivot.add(lSleeve, lBracer, lHand);

  // Right arm holding realistic curved steel katana (no neon blade strip!)
  const swordPivot = new THREE.Group();
  swordPivot.position.set(0.285, 0.47, 0.02);
  const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.088, 0.26, 10), kimonoMat);
  rSleeve.position.set(0.02, -0.12, 0.06);
  rSleeve.rotation.x = -0.5;
  rSleeve.castShadow = true;
  const rBracer = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.038, 0.22, 10), leatherMat);
  rBracer.position.set(0.02, -0.22, 0.19);
  rBracer.rotation.x = -1.2;
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), skinMat);
  rHand.position.set(0.02, -0.24, 0.29);

  // Lacquered waist saya scabbard on left hip (sword visibly rests inside until Samurai draws it!)
  const scabbard = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.056, 0.96), armorMat);
  scabbard.position.set(-0.22, 0.0, -0.18);
  scabbard.rotation.set(0.16, 0.14, 0.08);
  const scabbardHilt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.023, 0.25, 8), accentMat);
  scabbardHilt.rotation.x = Math.PI / 2 + 0.16;
  scabbardHilt.position.set(-0.2, 0.09, 0.36);
  upperPivot.add(scabbard, scabbardHilt);

  // Drawn curved steel katana held in right hand (hidden while sheathed!)
  const handKatana = new THREE.Group();
  const sHilt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.023, 0.26, 8), accentMat);
  sHilt.rotation.x = Math.PI / 2;
  sHilt.position.set(0.02, -0.24, 0.28);
  const sGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.014, 14), goldMat);
  sGuard.rotation.x = Math.PI / 2;
  sGuard.position.set(0.02, -0.24, 0.42);
  const sBlade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.046, 0.96), steelMat);
  sBlade.position.set(0.02, -0.24, 0.9);
  sBlade.castShadow = true;
  handKatana.add(sHilt, sGuard, sBlade);
  handKatana.visible = false; // Sheathed calmly during patrol!

  swordPivot.add(rSleeve, rBracer, rHand, handKatana);
  swordPivot.rotation.set(-0.35, -0.2, 0);

  const slashArcMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.56, 22, 1, -0.85, 1.7),
    new THREE.MeshBasicMaterial({
      color: 0xe6e6ec,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  slashArcMesh.position.set(0, 1.32, 0.68);
  slashArcMesh.rotation.x = -Math.PI / 2 + 0.25;
  bodyPivot.add(slashArcMesh);

  // Progressive crimson blood wound overlays revealed on each katana cut!
  const woundDefs: { pos: [number, number, number]; rot: [number, number, number]; size: [number, number, number] }[] = [
    { pos: [0.02, 0.36, 0.17], rot: [0.1, 0, -0.58], size: [0.34, 0.065, 0.028] }, // Chest diagonal slash
    { pos: [-0.14, 0.44, 0.14], rot: [0, 0.3, 0.45], size: [0.24, 0.08, 0.04] },   // Left shoulder soak
    { pos: [0.12, 0.24, 0.16], rot: [0, -0.2, -0.2], size: [0.26, 0.12, 0.03] },   // Lower torso bleed
    { pos: [-0.03, 0.72, 0.082], rot: [0, 0.12, 0.4], size: [0.11, 0.042, 0.026] }, // Neck/cheek gash
    { pos: [0, 0.38, -0.175], rot: [0, 0, 0.55], size: [0.36, 0.12, 0.03] },       // Back bleed-through
  ];
  const woundMeshes = woundDefs.map((wd) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(...wd.size), woundMatBase.clone());
    m.position.set(...wd.pos);
    m.rotation.set(...wd.rot);
    upperPivot.add(m);
    return m;
  });

  upperPivot.add(
    bodyMesh,
    chestGuard,
    shoulderL,
    shoulderR,
    collar,
    neck,
    headMesh,
    nose,
    earL,
    earR,
    eyeL,
    eyeR,
    hairCap,
    topknot,
    headgear,
    visorMesh,
    leftArmPivot,
    swordPivot
  );

  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.085),
    new THREE.MeshBasicMaterial({ color: 0x090607, side: THREE.DoubleSide })
  );
  hpBg.position.set(0, 2.28, 0);
  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(0.86, 0.05),
    new THREE.MeshBasicMaterial({ color: 0xdc2626, side: THREE.DoubleSide })
  );
  hpBarFill.position.set(0, 2.28, 0.01);
  group.add(hpBg, hpBarFill);

  return {
    id,
    group,
    bodyPivot,
    upperPivot,
    headMesh,
    bodyMesh,
    visorMesh,
    legLPivot,
    legRPivot,
    leftArmPivot,
    swordPivot,
    slashArcMesh,
    hpBg,
    hpBarFill,
    woundMeshes,
    bloodBaseColor: palette.kimono,
    x,
    z,
    vx,
    homeX: x,
    homeZ: z,
    minX,
    maxX,
    hp: 200,
    maxHp: 200,
    flashTimer: 0,
    dodgeTimer: 0,
    dodgeDir: 1,
    dodgeCooldown: 0,
    attackTimer: 0,
    attackCooldown: 1.0 + Math.random() * 0.9,
    attackDidHit: false,
    strafeDir: Math.random() > 0.5 ? 1 : -1,
    strafeTimer: 1.2 + Math.random() * 1.4,
    walkPhase: Math.random() * Math.PI * 2,
    lifeState: 'alive',
    woundsCount: 0,
    bleedTimer: 0,
    bleedRate: 0,
    bleedTick: 0,
    staggerTimer: 0,
    hitDirX: 0,
    hitDirZ: 0,
    deathTimer: 0,
    deathDir: Math.random() > 0.5 ? 1 : -1,
    deathPoolIdx: -1,
    respawnTimer: 0,
    provoked: false,
    facingYaw: Math.random() * Math.PI * 2,
    patrolPauseTimer: 0,
    handKatana,
    scabbardHilt,
    katanaDrawn: false,
    drawTimer: 0,
    attackCombo: 0,
    duelMode: false,
    hasKatana: true,
    clashCount: 0,
    fetchingKatana: false,
    punchCombo: 0,
  };
}
