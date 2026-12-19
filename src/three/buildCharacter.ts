import * as THREE from 'three';
import { CharacterSkinId, WeaponId } from '../types';
import {
  createDamascusSteelTextures,
  createHairStrandsTexture,
  createHumanSkinTextures,
  createLeatherTextures,
  createRopeObiTexture,
  createTsukaWrapTexture,
  createWovenFabricTextures,
} from './proceduralTextures';
import { SamuraiWeaponItem } from '../data/samuraiShop';

export interface VexCharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  upperBodyPivot: THREE.Group;
  headGroup: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftKneePivot: THREE.Group;
  rightKneePivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  weaponAnchor: THREE.Group;
  coatTail: THREE.Mesh;
  headbandPivot: THREE.Group;
  ponytailPivot: THREE.Group;
  slashArcMesh: THREE.Mesh;
  muzzlePoint: THREE.Object3D;
  muzzleLight: THREE.PointLight;
  muzzleFlashMesh: THREE.Mesh;
  auraRing: THREE.Mesh;
  applySkin: (skin: CharacterSkinId) => void;
  setWeapon: (weapon: WeaponId, lastGunId?: Exclude<WeaponId, 'katana'>) => void;
  setCustomWeapon: (item: SamuraiWeaponItem) => void;
  updateCombatFlames: (intensity: number, dt: number, now: number) => void;
  updateBlood: (dt: number) => void;
  dispose: () => void;
}

/**
 * Helper to displace a plane mesh smoothly with realistic cloth folds & ruffled edges
 */
function createDrapedClothGeometry(
  width: number,
  height: number,
  segX: number,
  segY: number,
  foldAmp: number,
  flareBottom: number,
  curveBack = 0
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const v = Math.max(0, Math.min(1, 0.5 - y / height)); // 0 top -> 1 bottom
    const u = x / (width * 0.5); // -1 left -> +1 right
    const flare = 1 + v * flareBottom;
    const pleat = Math.sin(u * Math.PI * 2.5) * foldAmp * (0.35 + v * 0.85);
    const billow = Math.pow(v, 1.45) * curveBack;
    pos.setX(i, x * flare);
    pos.setZ(i, pleat + billow);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a traditional pleated hakama leg cylinder with 4 crisp pressed fabric folds
 */
function createPleatedHakamaLegGeometry(
  topR: number,
  bottomR: number,
  length: number
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(topR, bottomR, length, 24, 10, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.001) continue;
    const v = 0.5 - y / length; // 0 top -> 1 bottom
    const ang = Math.atan2(z, x);
    // Natural vertical pleats deepening toward mid-thigh and tapering into ankle wrap
    const pleatStrength = Math.sin(v * Math.PI) * 0.018;
    const fold = Math.cos(ang * 5) * pleatStrength + Math.sin(ang * 3 + 0.5) * (pleatStrength * 0.45);
    const scale = (r + fold) / r;
    pos.setX(i, x * scale * 0.94); // subtly wider front/back natural stance
    pos.setZ(i, z * scale * 1.06);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a realistic curved forged Katana or Wakizashi with hamon Damascus steel, brass habaki, carved tsuba & wrapped tsuka
 */
function buildKatanaMesh(
  bladeMat: THREE.MeshPhysicalMaterial,
  tsukaMat: THREE.MeshStandardMaterial,
  ironMat: THREE.MeshStandardMaterial,
  brassMat: THREE.MeshStandardMaterial,
  edgeAccentMat: THREE.MeshStandardMaterial,
  lengthScale = 1.0
): THREE.Group {
  const group = new THREE.Group();

  // Tsuka (oval diamond-wrapped hilt)
  const hiltLen = 0.29 * lengthScale;
  const hiltGeo = new THREE.CylinderGeometry(0.017, 0.02, hiltLen, 14);
  hiltGeo.scale(0.76, 1, 1.24);
  const hilt = new THREE.Mesh(hiltGeo, tsukaMat);
  hilt.rotation.x = Math.PI / 2;
  hilt.position.set(0, 0, hiltLen * 0.5);
  hilt.castShadow = true;

  // Kashira (butt cap) & Fuchi (collar)
  const kashira = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.018, 0.022, 12), ironMat);
  kashira.scale.set(0.78, 1, 1.24);
  kashira.rotation.x = Math.PI / 2;
  kashira.position.set(0, 0, hiltLen + 0.008);

  const fuchi = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.02, 12), brassMat);
  fuchi.scale.set(0.8, 1, 1.25);
  fuchi.rotation.x = Math.PI / 2;
  fuchi.position.set(0, 0, 0.006);

  // Carved oval Tsuba guard with brass rim
  const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.009, 24), ironMat);
  tsuba.scale.set(0.88, 1, 1.05);
  tsuba.rotation.x = Math.PI / 2;
  tsuba.position.set(0, 0, -0.01);
  tsuba.castShadow = true;

  const tsubaRim = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.0045, 8, 24), brassMat);
  tsubaRim.scale.set(0.88, 1.05, 1);
  tsubaRim.position.set(0, 0, -0.01);

  // Brass Habaki (blade collar)
  const habaki = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.038, 0.036), brassMat);
  habaki.position.set(0, 0.004, -0.032);

  // Curved forged Damascus steel blade (ExtrudeGeometry with authentic sori curve & kissaki point!)
  const bLen = 0.88 * lengthScale;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.019);
  shape.quadraticCurveTo(bLen * 0.55, 0.044, bLen, 0.072);
  shape.lineTo(bLen + 0.085 * lengthScale, 0.055);
  shape.quadraticCurveTo(bLen * 0.62, 0.008, 0, -0.017);
  shape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.006,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.0018,
    bevelThickness: 0.0022,
  });
  bladeGeo.center();
  bladeGeo.rotateY(Math.PI / 2);
  bladeGeo.translate(0, 0.025, -bLen * 0.54 - 0.03);
  const blade = new THREE.Mesh(bladeGeo, bladeMat);
  blade.castShadow = true;

  // Razor thin gleaming crimson/steel glint line along ha (cutting edge)
  const glintCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.012, -0.045),
    new THREE.Vector3(0, 0.005, -bLen * 0.52),
    new THREE.Vector3(0, 0.038, -bLen - 0.01),
  ]);
  const glint = new THREE.Mesh(new THREE.TubeGeometry(glintCurve, 22, 0.0025, 6, false), edgeAccentMat);

  group.add(hilt, kashira, fuchi, tsuba, tsubaRim, habaki, blade, glint);
  return group;
}

/**
 * Builds a traditional curved lacquered Saya (scabbard) with kojiri brass cap & crimson sageo cord wrap
 */
function buildSayaScabbard(
  sayaMat: THREE.MeshStandardMaterial,
  brassMat: THREE.MeshStandardMaterial,
  cordMat: THREE.MeshStandardMaterial,
  lengthScale = 1.0
): THREE.Group {
  const group = new THREE.Group();
  const sLen = 0.98 * lengthScale;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.018 * lengthScale, -sLen * 0.5),
    new THREE.Vector3(0, 0.056 * lengthScale, -sLen),
  ]);
  const bodyGeo = new THREE.TubeGeometry(curve, 24, 0.022, 10, false);
  bodyGeo.scale(0.62, 1.25, 1);
  const body = new THREE.Mesh(bodyGeo, sayaMat);
  body.castShadow = true;

  // Mouth collar (koiguchi) & end cap (kojiri)
  const mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.026, 12), brassMat);
  mouth.scale.set(0.64, 1, 1.24);
  mouth.rotation.x = Math.PI / 2;
  mouth.position.set(0, 0, -0.012);

  const endCap = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.019, 0.05, 12), brassMat);
  endCap.scale.set(0.64, 1, 1.2);
  endCap.rotation.x = Math.PI / 2 - 0.1;
  endCap.position.set(0, 0.054 * lengthScale, -sLen + 0.015);

  // Sageo cord wrap band
  const sageo = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.11, 12), cordMat);
  sageo.scale.set(0.68, 1, 1.3);
  sageo.rotation.x = Math.PI / 2;
  sageo.position.set(0, 0.008 * lengthScale, -0.22 * lengthScale);

  group.add(body, mouth, endCap, sageo);
  return group;
}

function buildWeaponMesh(
  weaponId: WeaponId,
  gunMetal: THREE.MeshStandardMaterial,
  polymerMat: THREE.MeshStandardMaterial,
  crimsonMat: THREE.MeshStandardMaterial,
  bladeMat: THREE.MeshPhysicalMaterial,
  tsukaMat: THREE.MeshStandardMaterial,
  ironMat: THREE.MeshStandardMaterial,
  brassMat: THREE.MeshStandardMaterial,
  edgeAccentMat: THREE.MeshStandardMaterial
): { group: THREE.Group; muzzleZ: number; muzzleY: number } {
  if (weaponId === 'katana') {
    const k = buildKatanaMesh(bladeMat, tsukaMat, ironMat, brassMat, edgeAccentMat, 1.04);
    k.rotation.x = 0.24;
    return { group: k, muzzleZ: -1.08, muzzleY: 0.03 };
  }

  const group = new THREE.Group();

  if (weaponId === 'deagle') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.082, 0.31), gunMetal);
    slide.position.set(0, 0.04, -0.14);
    slide.castShadow = true;

    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.018, 0.28), brassMat);
    rib.position.set(0, 0.082, -0.14);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.08, 14), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.044, -0.32);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.038, 0.26), polymerMat);
    frame.position.set(0, -0.005, -0.11);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.16, 0.082), polymerMat);
    grip.position.set(0, -0.06, -0.01);
    grip.rotation.x = 0.22;

    const triggerGuard = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.005, 6, 12, Math.PI), ironMat);
    triggerGuard.rotation.y = Math.PI / 2;
    triggerGuard.rotation.z = Math.PI;
    triggerGuard.position.set(0, -0.025, -0.09);

    group.add(slide, rib, barrel, frame, grip, triggerGuard);
    return { group, muzzleZ: -0.37, muzzleY: 0.044 };
  }

  if (weaponId === 'awm') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.095, 0.6), polymerMat);
    chassis.position.set(0, 0.02, -0.16);
    chassis.castShadow = true;

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.11, 0.28), polymerMat);
    stock.position.set(0, -0.01, 0.24);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.021, 0.7, 16), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.042, -0.78);
    barrel.castShadow = true;

    const muzzleBrake = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.044, 0.1), ironMat);
    muzzleBrake.position.set(0, 0.042, -1.14);

    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.34, 18), gunMetal);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.115, -0.22);

    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.028, 16),
      new THREE.MeshPhysicalMaterial({ color: 0x3b6e8c, roughness: 0.04, metalness: 0.3, clearcoat: 1.0 })
    );
    lens.position.set(0, 0.115, -0.391);
    lens.rotation.y = Math.PI;

    const ring1 = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.046, 0.024), brassMat);
    ring1.position.set(0, 0.082, -0.12);
    const ring2 = ring1.clone();
    ring2.position.z = -0.31;

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.145, 0.11), crimsonMat);
    mag.position.set(0, -0.08, -0.24);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.14, 0.072), polymerMat);
    grip.position.set(0, -0.07, -0.01);
    grip.rotation.x = 0.24;

    group.add(chassis, stock, barrel, muzzleBrake, scopeTube, lens, ring1, ring2, mag, grip);
    return { group, muzzleZ: -1.2, muzzleY: 0.042 };
  }

  // MP40 Carmesí (refined brushed steel + leather wrap detail)
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.092, 0.46), gunMetal);
  receiver.position.set(0, 0.03, -0.18);
  receiver.castShadow = true;

  const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.018, 0.32), crimsonMat);
  sideStripe.position.set(0, 0.048, -0.19);

  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.014, 0.36), brassMat);
  rail.position.set(0, 0.082, -0.18);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.28, 16), gunMetal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.034, -0.52);

  const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.13, 16), ironMat);
  suppressor.rotation.x = Math.PI / 2;
  suppressor.position.set(0, 0.034, -0.66);

  const curvedMag = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.23, 0.068), polymerMat);
  curvedMag.position.set(0, -0.11, -0.32);
  curvedMag.rotation.x = -0.16;

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.15, 0.068), polymerMat);
  grip.position.set(0, -0.075, -0.02);
  grip.rotation.x = 0.22;

  const stockBar = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.21), gunMetal);
  stockBar.position.set(0, 0.02, 0.16);

  group.add(receiver, sideStripe, rail, barrel, suppressor, curvedMag, grip, stockBar);
  return { group, muzzleZ: -0.75, muzzleY: 0.034 };
}

export function buildVexCharacter(
  initialSkin: CharacterSkinId,
  initialWeapon: WeaponId,
  contactShadowTex: THREE.Texture,
  metalBumpTex?: THREE.Texture,
  maxAnisotropy = 8
): VexCharacterRig {
  const root = new THREE.Group();

  // === HIGH-RESOLUTION PROCEDURAL PBR TEXTURE SETS ===
  const indigoKimonoTex = createWovenFabricTextures(maxAnisotropy, [30, 44, 62], [68, 86, 108], 3, 4);
  const haoriFabricTex = createWovenFabricTextures(maxAnisotropy, [40, 43, 49], [92, 92, 98], 3, 3);
  const hakamaFabricTex = createWovenFabricTextures(maxAnisotropy, [29, 32, 39], [66, 68, 76], 3, 4);
  const leatherTex = createLeatherTextures(maxAnisotropy, [56, 38, 28]);
  const skinTex = createHumanSkinTextures(maxAnisotropy);
  const hairTex = createHairStrandsTexture(maxAnisotropy);
  const damascusTex = createDamascusSteelTextures(maxAnisotropy);
  const tsukaWrapTex = createTsukaWrapTexture(maxAnisotropy, '#19171b');
  const obiRopeTex = createRopeObiTexture(maxAnisotropy);

  // === HIGH-CLARITY OPTIMIZED PBR MATERIALS (physical shaders reserved for blade & eyes) ===
  const skinMat = new THREE.MeshStandardMaterial({
    map: skinTex.map,
    bumpMap: skinTex.bumpMap,
    bumpScale: 0.008,
    roughnessMap: skinTex.roughnessMap,
    roughness: 0.62,
    metalness: 0.02,
  });

  const stubbleMat = new THREE.MeshStandardMaterial({
    color: 0x26201d,
    transparent: true,
    opacity: 0.42,
    roughness: 0.95,
    metalness: 0,
  });

  const kimonoMat = new THREE.MeshStandardMaterial({
    map: indigoKimonoTex.map,
    bumpMap: indigoKimonoTex.bumpMap,
    bumpScale: 0.022,
    roughnessMap: indigoKimonoTex.roughnessMap,
    roughness: 0.92,
    metalness: 0.03,
  });

  const jubanMat = new THREE.MeshStandardMaterial({
    color: 0xc8c0b2,
    bumpMap: indigoKimonoTex.bumpMap,
    bumpScale: 0.012,
    roughness: 0.94,
  });

  const haoriMat = new THREE.MeshStandardMaterial({
    map: haoriFabricTex.map,
    bumpMap: haoriFabricTex.bumpMap,
    bumpScale: 0.028,
    roughnessMap: haoriFabricTex.roughnessMap,
    roughness: 0.9,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const haoriLiningMat = new THREE.MeshStandardMaterial({
    color: 0x70161c,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });

  const hakamaMat = new THREE.MeshStandardMaterial({
    map: hakamaFabricTex.map,
    bumpMap: hakamaFabricTex.bumpMap,
    bumpScale: 0.024,
    roughnessMap: hakamaFabricTex.roughnessMap,
    roughness: 0.92,
    metalness: 0.03,
  });

  const obiMat = new THREE.MeshStandardMaterial({
    map: obiRopeTex.map,
    bumpMap: obiRopeTex.bumpMap,
    bumpScale: 0.036,
    roughness: 0.86,
  });

  const crimsonClothMat = new THREE.MeshStandardMaterial({
    color: 0x8f1d24,
    bumpMap: haoriFabricTex.bumpMap,
    bumpScale: 0.018,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });

  const leatherMat = new THREE.MeshStandardMaterial({
    map: leatherTex.map,
    bumpMap: leatherTex.bumpMap,
    bumpScale: 0.024,
    roughnessMap: leatherTex.roughnessMap,
    roughness: 0.52,
    metalness: 0.08,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    map: hairTex.map,
    bumpMap: hairTex.bumpMap,
    bumpScale: 0.028,
    roughness: 0.56,
    metalness: 0.08,
  });

  const bladeMat = new THREE.MeshPhysicalMaterial({
    map: damascusTex.map,
    bumpMap: damascusTex.bumpMap,
    bumpScale: 0.01,
    metalness: 0.96,
    roughness: 0.14,
    anisotropy: 0.85,
    clearcoat: 0.65,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.45,
  });

  const edgeAccentMat = new THREE.MeshStandardMaterial({
    color: 0xf4f7fb,
    metalness: 0.95,
    roughness: 0.08,
    emissive: 0x38080a,
    emissiveIntensity: 0.0,
  });

  const tsukaMat = new THREE.MeshStandardMaterial({
    map: tsukaWrapTex,
    bumpMap: obiRopeTex.bumpMap,
    bumpScale: 0.018,
    roughness: 0.8,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x262427,
    bumpMap: metalBumpTex ?? null,
    bumpScale: 0.016,
    metalness: 0.88,
    roughness: 0.34,
    envMapIntensity: 1.25,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb6914c,
    bumpMap: metalBumpTex ?? null,
    bumpScale: 0.012,
    metalness: 0.92,
    roughness: 0.24,
    envMapIntensity: 1.35,
  });

  const sayaMat = new THREE.MeshStandardMaterial({
    color: 0x161416,
    roughness: 0.2,
    metalness: 0.22,
    envMapIntensity: 1.3,
  });

  const gunMetal = new THREE.MeshStandardMaterial({
    color: 0x3b383b,
    bumpMap: metalBumpTex ?? null,
    bumpScale: 0.016,
    metalness: 0.93,
    roughness: 0.24,
    envMapIntensity: 1.35,
  });

  const polymerMat = new THREE.MeshStandardMaterial({
    color: 0x1e1d20,
    bumpMap: leatherTex.bumpMap,
    bumpScale: 0.01,
    roughness: 0.72,
    metalness: 0.08,
  });

  // Soft ground contact shadow plane
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.5),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.74,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  root.add(shadowPlane);

  // Crimson Instinto Carmesí aura ring
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.66, 0.86, 40),
    new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.035;
  root.add(auraRing);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // === LEAN, AGILE, REALISTIC HAKAMA LEGS + KYAHAN WRAPS + LACQUERED SUNEATE + TABI BOOTS ===
  const createLeg = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.145, 0.92, 0);

    const thighGeo = createPleatedHakamaLegGeometry(0.148, 0.118, 0.48);
    const thigh = new THREE.Mesh(thighGeo, hakamaMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    thigh.receiveShadow = true;

    const knee = new THREE.Group();
    knee.position.set(0, -0.45, 0);

    // Lower cloth wrap (kyahan) tucked snugly around shin
    const shinCloth = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.068, 0.36, 16), haoriMat);
    shinCloth.position.y = -0.18;
    shinCloth.castShadow = true;
    shinCloth.receiveShadow = true;

    // Curved front leather shin guard (suneate) with horizontal crimson ties
    const suneate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.062, 0.27, 14, 1, true, Math.PI * 0.68, Math.PI * 0.64),
      leatherMat
    );
    suneate.position.set(0, -0.17, -0.012);
    suneate.castShadow = true;

    const tieTop = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.009, 6, 18), crimsonClothMat);
    tieTop.rotation.x = Math.PI / 2;
    tieTop.position.set(0, -0.06, 0);
    const tieBot = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.008, 6, 18), crimsonClothMat);
    tieBot.rotation.x = Math.PI / 2;
    tieBot.position.set(0, -0.27, 0);

    // Sculpted Tabi / Waraji Boot with rounded toe box & contoured tread sole
    const bootUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.125, 8, 12), polymerMat);
    bootUpper.rotation.x = Math.PI / 2;
    bootUpper.scale.set(1.06, 0.85, 1.0);
    bootUpper.position.set(0, -0.405, -0.048);
    bootUpper.castShadow = true;

    const bootAnkle = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.07, 0.095, 14), polymerMat);
    bootAnkle.position.set(0, -0.37, 0.004);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.026, 0.255), leatherMat);
    sole.position.set(0, -0.452, -0.048);
    sole.castShadow = true;

    knee.add(shinCloth, suneate, tieTop, tieBot, bootAnkle, bootUpper, sole);
    hip.add(thigh, knee);
    return { hip, knee };
  };

  const leftLeg = createLeg(-1);
  const rightLeg = createLeg(1);
  const leftLegPivot = leftLeg.hip;
  const rightLegPivot = rightLeg.hip;
  const leftKneePivot = leftLeg.knee;
  const rightKneePivot = rightLeg.knee;
  bodyGroup.add(leftLegPivot, rightLegPivot);

  // === HAKAMA WAIST, KOSHIITA, DOUBLE BRAIDED CRIMSON ROPE OBI & HIP WAKIZASHI ===
  const pelvisGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, -0.14),
      new THREE.Vector2(0.24, -0.12),
      new THREE.Vector2(0.26, -0.02),
      new THREE.Vector2(0.22, 0.08),
      new THREE.Vector2(0.0, 0.1),
    ],
    22
  );
  pelvisGeo.scale(1.06, 1, 0.72);
  const pelvis = new THREE.Mesh(pelvisGeo, hakamaMat);
  pelvis.position.set(0, 0.96, 0);
  pelvis.castShadow = true;
  pelvis.receiveShadow = true;

  // Double-wrapped thick braided crimson rope Obi belt
  const obiLower = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.028, 12, 32), obiMat);
  obiLower.rotation.x = Math.PI / 2 + 0.04;
  obiLower.scale.set(1.08, 0.76, 1);
  obiLower.position.set(0, 1.015, 0);
  obiLower.castShadow = true;

  const obiUpper = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.026, 12, 32), obiMat);
  obiUpper.rotation.x = Math.PI / 2 - 0.04;
  obiUpper.scale.set(1.06, 0.74, 1);
  obiUpper.position.set(0, 1.06, 0);
  obiUpper.castShadow = true;

  // Tied front reef knot + hanging rope tassels
  const obiKnot = new THREE.Group();
  obiKnot.position.set(0.02, 1.035, -0.165);
  const knotL = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.015, 8, 14), obiMat);
  knotL.rotation.set(0.4, 0.5, 0.3);
  knotL.position.x = -0.025;
  const knotR = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.015, 8, 14), obiMat);
  knotR.rotation.set(-0.35, -0.5, -0.3);
  knotR.position.x = 0.025;
  const tasselCurveL = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.02, -0.01, -0.01),
    new THREE.Vector3(-0.055, -0.16, -0.03),
    new THREE.Vector3(-0.04, -0.3, -0.02),
  ]);
  const tasselCurveR = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.025, -0.01, -0.01),
    new THREE.Vector3(0.05, -0.14, -0.035),
    new THREE.Vector3(0.07, -0.25, -0.025),
  ]);
  const tasselL = new THREE.Mesh(new THREE.TubeGeometry(tasselCurveL, 12, 0.013, 8, false), obiMat);
  const tasselR = new THREE.Mesh(new THREE.TubeGeometry(tasselCurveR, 12, 0.013, 8, false), obiMat);
  obiKnot.add(knotL, knotR, tasselL, tasselR);

  // Back hip stiff Hakama Koshiita plate
  const koshiita = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.03), leatherMat);
  koshiita.position.set(0, 1.07, 0.14);
  koshiita.rotation.x = -0.12;

  // Flowing sculpted Haori back flap (sways naturally during sprint & wind)
  const coatTailGeo = createDrapedClothGeometry(0.46, 0.52, 12, 10, 0.026, 0.24, 0.06);
  coatTailGeo.translate(0, -0.25, 0);
  const coatTail = new THREE.Mesh(coatTailGeo, haoriMat);
  coatTail.position.set(0, 0.99, 0.155);
  coatTail.rotation.x = 0.18;
  coatTail.castShadow = true;
  coatTail.receiveShadow = true;

  // Side crimson lining accent visible inside coatTail when moving
  const tailLiningGeo = createDrapedClothGeometry(0.44, 0.5, 10, 8, 0.022, 0.22, 0.052);
  tailLiningGeo.translate(0, -0.25, 0);
  const tailLining = new THREE.Mesh(tailLiningGeo, haoriLiningMat);
  tailLining.position.set(0, -0.005, -0.014);
  tailLining.visible = false;
  coatTail.add(tailLining);

  // Hip Wakizashi secondary sword (iconic Miyamoto Musashi Niten Ichi-ryū dual-blade look!)
  const wakizashi = new THREE.Group();
  const wSaya = buildSayaScabbard(sayaMat, brassMat, obiMat, 0.72);
  const wHilt = buildKatanaMesh(bladeMat, tsukaMat, ironMat, brassMat, edgeAccentMat, 0.62);
  // Keep only hilt+guard+fuchi protruding nicely from the saya mouth
  wHilt.children.slice(5).forEach((c) => (c.visible = false));
  wHilt.rotation.x = Math.PI;
  wHilt.rotation.y = Math.PI;
  wHilt.position.set(0, 0, -0.01);
  wakizashi.add(wSaya, wHilt);
  wakizashi.position.set(-0.23, 1.03, -0.02);
  wakizashi.rotation.set(0.32, 0.16, 0.16);
  // Flip so saya runs backward past left hip and handle sits forward ready to draw
  wakizashi.rotation.y = Math.PI - 0.18;
  wakizashi.rotation.x = -0.34;

  bodyGroup.add(pelvis, obiLower, obiUpper, obiKnot, koshiita, coatTail, wakizashi);

  // === UPPER BODY PIVOT (SLENDER NATURAL ATHLETIC HUMAN TORSO — NOT MUSCULAR) ===
  const upperBodyPivot = new THREE.Group();
  upperBodyPivot.position.set(0, 1.04, 0);
  bodyGroup.add(upperBodyPivot);

  // Sculpted natural slender kimono torso via LatheGeometry
  const torsoGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.185, 0.02),
      new THREE.Vector2(0.195, 0.18),
      new THREE.Vector2(0.228, 0.36),
      new THREE.Vector2(0.245, 0.48),
      new THREE.Vector2(0.205, 0.56),
      new THREE.Vector2(0.088, 0.6),
      new THREE.Vector2(0.0, 0.6),
    ],
    24
  );
  torsoGeo.scale(1.06, 1, 0.68);
  const kimonoTorso = new THREE.Mesh(torsoGeo, kimonoMat);
  kimonoTorso.castShadow = true;
  kimonoTorso.receiveShadow = true;

  // Exposed collarbone/throat patch of natural human skin inside crossed V-neck collar
  const throatPatch = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.095, 0.18, 16), skinMat);
  throatPatch.position.set(0, 0.51, -0.095);
  throatPatch.rotation.x = -0.22;

  // Crossed kimono eri lapels (authentic left-over-right living samurai layering!)
  const collarShapeL = new THREE.Shape();
  collarShapeL.moveTo(-0.08, 0.56);
  collarShapeL.lineTo(0.06, 0.12);
  collarShapeL.lineTo(0.11, 0.14);
  collarShapeL.lineTo(-0.025, 0.58);
  collarShapeL.closePath();
  const collarGeoL = new THREE.ExtrudeGeometry(collarShapeL, {
    depth: 0.02,
    bevelEnabled: true,
    bevelSize: 0.005,
    bevelThickness: 0.005,
    bevelSegments: 2,
  });
  const lapelL = new THREE.Mesh(collarGeoL, kimonoMat);
  lapelL.position.set(-0.015, 0.02, -0.175);
  lapelL.rotation.x = 0.06;

  const collarShapeR = new THREE.Shape();
  collarShapeR.moveTo(0.08, 0.56);
  collarShapeR.lineTo(-0.04, 0.16);
  collarShapeR.lineTo(-0.085, 0.18);
  collarShapeR.lineTo(0.025, 0.58);
  collarShapeR.closePath();
  const collarGeoR = new THREE.ExtrudeGeometry(collarShapeR, {
    depth: 0.018,
    bevelEnabled: true,
    bevelSize: 0.005,
    bevelThickness: 0.005,
    bevelSegments: 2,
  });
  const lapelR = new THREE.Mesh(collarGeoR, kimonoMat);
  lapelR.position.set(0.015, 0.02, -0.165);
  lapelR.rotation.x = 0.06;

  // Crisp inner white Juban collar edging
  const jubanL = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.28, 0.02), jubanMat);
  jubanL.position.set(-0.048, 0.44, -0.155);
  jubanL.rotation.z = -0.32;
  const jubanR = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.28, 0.02), jubanMat);
  jubanR.position.set(0.048, 0.44, -0.148);
  jubanR.rotation.z = 0.32;

  // Draped sleeveless/open-front weathered charcoal Haori mantle over shoulders
  const haoriFrontLGeo = createDrapedClothGeometry(0.18, 0.56, 8, 10, 0.016, 0.18, -0.02);
  const haoriFrontL = new THREE.Mesh(haoriFrontLGeo, haoriMat);
  haoriFrontL.position.set(-0.195, 0.29, -0.152);
  haoriFrontL.rotation.y = Math.PI + 0.32;
  haoriFrontL.rotation.z = 0.06;
  haoriFrontL.castShadow = true;

  const haoriFrontRGeo = createDrapedClothGeometry(0.18, 0.56, 8, 10, 0.016, 0.18, -0.02);
  const haoriFrontR = new THREE.Mesh(haoriFrontRGeo, haoriMat);
  haoriFrontR.position.set(0.195, 0.29, -0.152);
  haoriFrontR.rotation.y = Math.PI - 0.32;
  haoriFrontR.rotation.z = -0.06;
  haoriFrontR.castShadow = true;

  const haoriBackGeo = createDrapedClothGeometry(0.46, 0.58, 12, 10, 0.02, 0.18, 0.04);
  const haoriBack = new THREE.Mesh(haoriBackGeo, haoriMat);
  haoriBack.position.set(0, 0.3, 0.16);
  haoriBack.castShadow = true;
  haoriBack.receiveShadow = true;

  // Subtle crimson haori collar trim (pops on Musashi Tormenta skin)
  const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.54, 0.022), haoriLiningMat);
  trimL.position.set(-0.115, 0.3, -0.178);
  trimL.rotation.z = 0.06;
  trimL.visible = false;
  const trimR = trimL.clone();
  trimR.position.x = 0.115;
  trimR.rotation.z = -0.06;
  trimR.visible = false;

  // Shoulder mantle cap seamlessly bridging front & back haori folds
  const shoulderCapGeo = new THREE.CylinderGeometry(0.24, 0.275, 0.14, 20, 2, false);
  shoulderCapGeo.scale(1.12, 1, 0.68);
  const shoulderCap = new THREE.Mesh(shoulderCapGeo, haoriMat);
  shoulderCap.position.set(0, 0.515, 0.0);
  shoulderCap.castShadow = true;

  // Diagonal aged oiled leather katana baldric strap across chest with brass buckle
  const strapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.18, 0.55, 0.14),
    new THREE.Vector3(0.16, 0.56, -0.14),
    new THREE.Vector3(-0.02, 0.3, -0.188),
    new THREE.Vector3(-0.2, 0.06, -0.13),
    new THREE.Vector3(-0.18, 0.08, 0.14),
    new THREE.Vector3(0.0, 0.32, 0.195),
    new THREE.Vector3(0.18, 0.55, 0.14),
  ]);
  const strapGeo = new THREE.TubeGeometry(strapCurve, 36, 0.02, 8, true);
  strapGeo.scale(1, 1, 0.98);
  const leatherStrap = new THREE.Mesh(strapGeo, leatherMat);
  leatherStrap.castShadow = true;

  const strapBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.056, 0.022), brassMat);
  strapBuckle.position.set(-0.02, 0.32, -0.195);
  strapBuckle.rotation.z = -0.68;

  // Curved Saya scabbard always strapped diagonally on his back
  const backSaya = buildSayaScabbard(sayaMat, brassMat, obiMat, 1.0);
  backSaya.position.set(-0.16, 0.02, 0.215);
  backSaya.rotation.set(Math.PI / 2 - 0.12, 0.06, -0.58);

  // Dynamic back holster slot (holds Katana when shooting gun, OR holds Gun when holding Katana!)
  const backHolster = new THREE.Group();
  backHolster.position.set(0.0, 0.38, 0.22);

  upperBodyPivot.add(
    kimonoTorso,
    throatPatch,
    lapelL,
    lapelR,
    jubanL,
    jubanR,
    haoriFrontL,
    haoriFrontR,
    haoriBack,
    trimL,
    trimR,
    shoulderCap,
    leatherStrap,
    strapBuckle,
    backSaya,
    backHolster
  );

  // === NORMAL, REALISTIC HUMAN HEAD (Miyamoto Musashi Ronin — NO animal head, NO horns!) ===
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.65, 0);
  upperBodyPivot.add(headGroup);

  // Slender natural human neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.13, 18), skinMat);
  neck.position.set(0, -0.02, 0.005);
  neck.castShadow = true;

  // Anatomically contoured human head via LatheGeometry (clean jawline, cheeks, forehead & cranium)
  const headGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, -0.095),
      new THREE.Vector2(0.044, -0.088),
      new THREE.Vector2(0.078, -0.055),
      new THREE.Vector2(0.094, 0.0),
      new THREE.Vector2(0.099, 0.065),
      new THREE.Vector2(0.095, 0.125),
      new THREE.Vector2(0.072, 0.172),
      new THREE.Vector2(0.0, 0.188),
    ],
    26
  );
  headGeo.scale(0.92, 1.0, 1.06);
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.position.set(0, 0.06, 0);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;

  // Sculpted tapered human nose bridge & rounded tip (no boxy block!)
  const noseBridge = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.052, 8), skinMat);
  noseBridge.scale.set(0.85, 1.0, 1.25);
  noseBridge.position.set(0, 0.054, -0.104);
  noseBridge.rotation.x = -0.34;
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 10, 8), skinMat);
  noseTip.scale.set(1.18, 0.78, 0.92);
  noseTip.position.set(0, 0.036, -0.11);
  headGroup.add(noseTip);
  const nose = noseBridge;

  // Light subtle jaw stubble shadow (authentic rugged ronin look)
  const stubble = new THREE.Mesh(
    new THREE.SphereGeometry(0.086, 16, 12, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.56, Math.PI * 0.34),
    stubbleMat
  );
  stubble.scale.set(0.94, 0.96, 1.04);
  stubble.position.set(0, 0.048, -0.015);
  stubble.rotation.y = Math.PI;

  // Realistic soft sculpted upper/lower lips
  const lips = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.006, 0.028, 6, 10),
    new THREE.MeshStandardMaterial({ color: 0x9b6454, roughness: 0.58 })
  );
  lips.rotation.z = Math.PI / 2;
  lips.scale.set(1.0, 0.85, 0.75);
  lips.position.set(0, 0.011, -0.095);

  // Realistic human eyes (sclera + dark iris + wet clearcoat cornea + upper eyelid crease + catchlight glint!)
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xede7e1, roughness: 0.24 });
  const irisMat = new THREE.MeshPhysicalMaterial({
    color: 0x1b120e,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
  });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lidMat = new THREE.MeshStandardMaterial({ color: 0xc2957b, roughness: 0.72 });
  const createEye = (side: -1 | 1): THREE.Group => {
    const eg = new THREE.Group();
    eg.position.set(side * 0.034, 0.082, -0.089);
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), scleraMat);
    white.scale.set(1.2, 0.62, 0.55);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 10, 8), irisMat);
    iris.position.set(0, 0, -0.0055);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 6, 6), glintMat);
    glint.position.set(side * 0.0025, 0.0028, -0.0128);
    const eyelid = new THREE.Mesh(new THREE.CapsuleGeometry(0.0038, 0.025, 4, 8), lidMat);
    eyelid.rotation.z = Math.PI / 2 + side * -0.06;
    eyelid.position.set(0, 0.0078, -0.0075);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0034, 0.028, 4, 8), hairMat);
    brow.rotation.z = Math.PI / 2 + side * -0.1;
    brow.position.set(0, 0.0185, -0.006);
    eg.add(white, iris, glint, eyelid, brow);
    return eg;
  };
  const eyeL = createEye(-1);
  const eyeR = createEye(1);

  // Human ears at sides
  const createEar = (side: -1 | 1): THREE.Mesh => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), skinMat);
    ear.scale.set(0.42, 1.08, 0.72);
    ear.position.set(side * 0.092, 0.068, 0.008);
    return ear;
  };

  // Sculpted wild dark hair crown covering scalp
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.106, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  hairCap.scale.set(0.95, 1.02, 1.1);
  hairCap.position.set(0, 0.072, 0.012);
  hairCap.castShadow = true;

  // Loose windswept samurai side locks framing cheeks (TubeGeometry)
  const makeHairLock = (pts: THREE.Vector3[], radius: number): THREE.Mesh => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, radius, 8, false), hairMat);
    m.castShadow = true;
    return m;
  };
  const lockL = makeHairLock(
    [
      new THREE.Vector3(-0.078, 0.11, -0.055),
      new THREE.Vector3(-0.095, 0.045, -0.068),
      new THREE.Vector3(-0.088, -0.02, -0.058),
    ],
    0.014
  );
  const lockR = makeHairLock(
    [
      new THREE.Vector3(0.078, 0.11, -0.055),
      new THREE.Vector3(0.095, 0.045, -0.068),
      new THREE.Vector3(0.086, -0.015, -0.056),
    ],
    0.014
  );
  const backHair = makeHairLock(
    [
      new THREE.Vector3(0, 0.11, 0.095),
      new THREE.Vector3(0, 0.03, 0.098),
      new THREE.Vector3(0, -0.045, 0.088),
    ],
    0.052
  );

  // Musashi Crimson Hachimaki cloth headband with folded knot + twin fluttering ribbons!
  const headbandBand = new THREE.Mesh(new THREE.TorusGeometry(0.104, 0.016, 10, 32), crimsonClothMat);
  headbandBand.scale.set(0.95, 1.1, 1.0);
  headbandBand.rotation.x = Math.PI / 2 - 0.16;
  headbandBand.position.set(0, 0.112, 0.008);
  headbandBand.castShadow = true;

  const headbandKnot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), crimsonClothMat);
  headbandKnot.position.set(0, 0.095, 0.118);

  const headbandPivot = new THREE.Group();
  headbandPivot.position.set(0, 0.095, 0.12);
  const ribbonGeoL = createDrapedClothGeometry(0.042, 0.34, 4, 8, 0.012, 0.25, 0.04);
  ribbonGeoL.rotateX(Math.PI / 2 + 0.32);
  ribbonGeoL.translate(-0.028, -0.05, 0.16);
  const ribbonL = new THREE.Mesh(ribbonGeoL, crimsonClothMat);
  ribbonL.rotation.y = -0.18;

  const ribbonGeoR = createDrapedClothGeometry(0.038, 0.28, 4, 8, 0.01, 0.22, 0.03);
  ribbonGeoR.rotateX(Math.PI / 2 + 0.44);
  ribbonGeoR.translate(0.03, -0.07, 0.13);
  const ribbonR = new THREE.Mesh(ribbonGeoR, crimsonClothMat);
  ribbonR.rotation.y = 0.22;
  headbandPivot.add(ribbonL, ribbonR);

  // Wild multi-strand tied samurai ponytail flowing dynamically behind head
  const ponytailPivot = new THREE.Group();
  ponytailPivot.position.set(0, 0.145, 0.1);
  const hairTie = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.009, 8, 18), crimsonClothMat);
  hairTie.rotation.x = Math.PI / 2 + 0.35;

  const strand1 = makeHairLock(
    [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.03, 0.11),
      new THREE.Vector3(0, -0.06, 0.21),
    ],
    0.03
  );
  const strand2 = makeHairLock(
    [
      new THREE.Vector3(-0.018, 0, 0),
      new THREE.Vector3(-0.042, 0.015, 0.12),
      new THREE.Vector3(-0.055, -0.09, 0.2),
    ],
    0.018
  );
  const strand3 = makeHairLock(
    [
      new THREE.Vector3(0.018, 0, 0),
      new THREE.Vector3(0.04, 0.02, 0.11),
      new THREE.Vector3(0.05, -0.08, 0.18),
    ],
    0.018
  );
  ponytailPivot.add(hairTie, strand1, strand2, strand3);

  headGroup.add(
    neck,
    headMesh,
    nose,
    stubble,
    lips,
    eyeL,
    eyeR,
    createEar(-1),
    createEar(1),
    hairCap,
    lockL,
    lockR,
    backHair,
    headbandBand,
    headbandKnot,
    headbandPivot,
    ponytailPivot
  );

  // === SLENDER, NATURAL HUMAN ARMS (Rolled Kimono Sleeves + Leather Kote Bracers + Articulated Hands) ===
  const buildRealisticArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.275, 0.495, 0);

    // Relaxed kimono/haori shoulder drape sleeve
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.092, 16, 12), haoriMat);
    shoulder.scale.set(1.0, 0.92, 0.92);
    shoulder.castShadow = true;

    const sleeveGeo = new THREE.CylinderGeometry(0.076, 0.096, 0.3, 16);
    const sleeve = new THREE.Mesh(sleeveGeo, kimonoMat);
    sleeve.position.set(side * 0.015, -0.14, -0.05);
    sleeve.rotation.x = side === -1 ? 0.58 : 0.78;
    sleeve.rotation.z = side === -1 ? -0.14 : 0.06;
    sleeve.castShadow = true;

    // Wrapped cloth forearm + oiled leather kote bracer with crimson lacing
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.04, 0.26, 14), leatherMat);
    fore.position.set(side === -1 ? 0.06 : 0.01, -0.23, -0.22);
    fore.rotation.x = side === -1 ? 1.24 : 1.42;
    fore.rotation.z = side === -1 ? -0.32 : 0;
    fore.castShadow = true;

    const lace1 = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.006, 6, 14), crimsonClothMat);
    lace1.position.set(side === -1 ? 0.075 : 0.01, -0.24, -0.26);
    lace1.rotation.y = side === -1 ? -0.32 : 0;
    const lace2 = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.006, 6, 14), crimsonClothMat);
    lace2.position.set(side === -1 ? 0.095 : 0.01, -0.255, -0.32);
    lace2.rotation.y = side === -1 ? -0.32 : 0;

    // Natural slender human hand (palm + thumb + curled grip fingers)
    const hand = new THREE.Group();
    hand.position.set(side === -1 ? 0.115 : 0.01, -0.255, -0.36);
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.062, 0.075), skinMat);
    palm.castShadow = true;
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.032, 4, 8), skinMat);
    thumb.position.set(side * -0.028, 0.012, -0.01);
    thumb.rotation.z = side * 0.65;
    const fingers = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.034, 4, 8), skinMat);
    fingers.rotation.z = Math.PI / 2;
    fingers.position.set(0, -0.016, -0.035);
    hand.add(palm, thumb, fingers);

    pivot.add(shoulder, sleeve, fore, lace1, lace2, hand);
    return pivot;
  };

  const leftArmPivot = buildRealisticArm(-1);
  const rightArmPivot = buildRealisticArm(1);
  upperBodyPivot.add(leftArmPivot, rightArmPivot);

  // Weapon anchor positioned cleanly inside right hand palm
  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0.01, -0.23, -0.36);
  rightArmPivot.add(weaponAnchor);

  // Dramatic steel-crimson Katana slash arc
  const slashArcMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.68, 28, 1, -0.9, 1.8),
    new THREE.MeshBasicMaterial({
      color: 0xff2a2a,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  slashArcMesh.position.set(0, 1.38, -0.58);
  slashArcMesh.rotation.x = -Math.PI / 2 + 0.35;
  slashArcMesh.rotation.z = 0.25;
  bodyGroup.add(slashArcMesh);

  const muzzlePoint = new THREE.Object3D();
  weaponAnchor.add(muzzlePoint);

  const muzzleFlashMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.14, 0),
    new THREE.MeshBasicMaterial({
      color: 0xffd1b3,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  muzzlePoint.add(muzzleFlashMesh);

  const muzzleLight = new THREE.PointLight(0xff7442, 0, 7, 2);
  muzzlePoint.add(muzzleLight);

  let currentWeaponGroup: THREE.Group | null = null;
  let currentBackGroup: THREE.Group | null = null;

  const setWeapon = (weaponId: WeaponId, lastGunId: Exclude<WeaponId, 'katana'> = 'mp40') => {
    if (currentWeaponGroup) weaponAnchor.remove(currentWeaponGroup);
    if (currentBackGroup) backHolster.remove(currentBackGroup);

    const built = buildWeaponMesh(
      weaponId,
      gunMetal,
      polymerMat,
      crimsonClothMat,
      bladeMat,
      tsukaMat,
      ironMat,
      brassMat,
      edgeAccentMat
    );
    currentWeaponGroup = built.group;
    weaponAnchor.add(built.group);
    muzzlePoint.position.set(0, built.muzzleY, built.muzzleZ);

    // Keep back clean with scabbard when wielding Katana (no guns!)
    if (weaponId !== 'katana') {
      const katanaBack = buildKatanaMesh(bladeMat, tsukaMat, ironMat, brassMat, edgeAccentMat, 0.96);
      katanaBack.rotation.set(Math.PI / 2 + 0.14, 0.0, -0.58);
      katanaBack.position.set(-0.02, 0.0, -0.01);
      currentBackGroup = katanaBack;
      backHolster.add(katanaBack);
    } else {
      currentBackGroup = null;
    }
  };

  const setCustomWeapon = (item: SamuraiWeaponItem) => {
    if (currentWeaponGroup) weaponAnchor.remove(currentWeaponGroup);
    if (currentBackGroup) {
      backHolster.remove(currentBackGroup);
      currentBackGroup = null;
    }
    const grp = new THREE.Group();
    const elemBladeMat = new THREE.MeshPhysicalMaterial({
      color: item.bladeColor,
      emissive: item.emissiveColor,
      emissiveIntensity: item.emissiveIntensity,
      metalness: item.emissiveIntensity > 0.35 ? 0.68 : 0.92,
      roughness: item.emissiveIntensity > 0.35 ? 0.2 : 0.14,
      clearcoat: item.emissiveIntensity > 0.35 ? 0.45 : 0.25,
    });
    const elemHiltMat = new THREE.MeshStandardMaterial({
      color: item.hiltColor,
      roughness: 0.72,
    });
    const woodPoleMat = new THREE.MeshStandardMaterial({ color: 0x543622, roughness: 0.85 });

    if (item.shape === 'kunai') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 6, 12), ironMat);
      ring.position.set(0, 0, 0.16);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.18, 8), elemHiltMat);
      grip.rotation.x = Math.PI / 2;
      grip.position.set(0, 0, 0.06);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.34, 4), elemBladeMat);
      tip.rotation.x = -Math.PI / 2;
      tip.scale.set(0.5, 1, 1);
      tip.position.set(0, 0, -0.18);
      grp.add(ring, grip, tip);
      grp.rotation.x = 0.15;
    } else if (item.shape === 'yari') {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 1.95, 8), woodPoleMat);
      pole.rotation.x = Math.PI / 2;
      pole.position.set(0, 0, -0.45);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.09, 10), brassMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0, -1.42);
      const spearHead = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.44, 4), elemBladeMat);
      spearHead.rotation.x = -Math.PI / 2;
      spearHead.scale.set(0.45, 1, 1);
      spearHead.position.set(0, 0, -1.66);
      grp.add(pole, collar, spearHead);
      grp.rotation.x = 0.16;
    } else if (item.shape === 'naginata') {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 1.75, 8), woodPoleMat);
      pole.rotation.x = Math.PI / 2;
      pole.position.set(0, 0, -0.35);
      const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.018, 12), brassMat);
      guard.rotation.x = Math.PI / 2;
      guard.position.set(0, 0, -1.2);
      const glaive = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.075, 0.68), elemBladeMat);
      glaive.position.set(0, 0.02, -1.52);
      glaive.rotation.x = -0.14;
      grp.add(pole, guard, glaive);
      grp.rotation.x = 0.16;
    } else {
      // tanto / wakizashi / katana / nodachi scaled smoothly!
      const lenScale =
        item.shape === 'tanto'
          ? 0.56
          : item.shape === 'wakizashi'
            ? 0.78
            : item.shape === 'nodachi'
              ? 1.38
              : 1.04;
      const k = buildKatanaMesh(elemBladeMat, elemHiltMat, ironMat, brassMat, elemBladeMat, lenScale);
      k.rotation.x = 0.24;
      grp.add(k);
    }

    (slashArcMesh.material as THREE.MeshBasicMaterial).color.setHex(item.slashColor);
    currentWeaponGroup = grp;
    weaponAnchor.add(grp);
  };

  // Black Blood Flames (llamas negras de sangre) rising dynamically around player during combat!
  const blackFlameGroup = new THREE.Group();
  bodyGroup.add(blackFlameGroup);
  interface BloodFlame {
    blackMesh: THREE.Mesh;
    crimsonMesh: THREE.Mesh;
    angle: number;
    radius: number;
    speed: number;
    phase: number;
  }
  const blackFlames: BloodFlame[] = [];
  const blackFlameMat = new THREE.MeshBasicMaterial({
    color: 0x050102,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const crimsonFlameMat = new THREE.MeshBasicMaterial({
    color: 0xb91c1c,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const flameGeo = new THREE.ConeGeometry(0.11, 0.58, 6);
  for (let i = 0; i < 16; i++) {
    const bm = new THREE.Mesh(flameGeo, blackFlameMat);
    const cm = new THREE.Mesh(flameGeo, crimsonFlameMat);
    cm.scale.set(1.26, 1.12, 1.26);
    blackFlameGroup.add(cm, bm);
    blackFlames.push({
      blackMesh: bm,
      crimsonMesh: cm,
      angle: (i / 16) * Math.PI * 2,
      radius: 0.42 + (i % 3) * 0.17,
      speed: 1.4 + (i % 4) * 0.35,
      phase: i * 0.85,
    });
  }
  let currentFlameLevel = 0;
  const updateCombatFlames = (intensity: number, dt: number, now: number) => {
    currentFlameLevel = THREE.MathUtils.damp(currentFlameLevel, intensity, 5.5, dt);
    const active = currentFlameLevel > 0.03;
    blackFlameGroup.visible = active;
    if (!active) return;
    blackFlameMat.opacity = Math.min(0.88, currentFlameLevel * 0.88);
    crimsonFlameMat.opacity = Math.min(0.58, currentFlameLevel * 0.58);
    const t = now * 0.0022;
    for (const fl of blackFlames) {
      const a = fl.angle + t * fl.speed;
      const rise = ((t * 1.3 + fl.phase) % 1.0);
      const y = 0.08 + rise * 1.85;
      const sway = Math.sin(t * 4.0 + fl.phase) * 0.08;
      const x = Math.cos(a) * (fl.radius + rise * 0.16) + sway;
      const z = Math.sin(a) * (fl.radius + rise * 0.16);
      const s = (1 - rise * 0.65) * (0.65 + currentFlameLevel * 0.65);
      fl.blackMesh.position.set(x, y, z);
      fl.blackMesh.scale.set(s * 0.85, s * 1.1, s * 0.85);
      fl.blackMesh.rotation.z = sway * 2.2;
      fl.crimsonMesh.position.set(x, y - 0.02, z);
      fl.crimsonMesh.scale.set(s * 1.18, s * 1.24, s * 1.18);
      fl.crimsonMesh.rotation.z = sway * 2.2;
    }
  };

  let timeAcc = 0;
  const applySkin = (skin: CharacterSkinId) => {
    if (skin === 'sangrienta') {
      // Musashi Tormenta: rain-soaked darker slate kimono, crimson inner lining & glistening wet sheen
      kimonoMat.color.setHex(0x888f9a);
      kimonoMat.roughness = 0.62;
      haoriMat.color.setHex(0x7c8089);
      haoriMat.roughness = 0.58;
      leatherMat.roughness = 0.26;
      hairMat.roughness = 0.34;
      tailLining.visible = true;
      trimL.visible = true;
      trimR.visible = true;
      crimsonClothMat.color.setHex(0x7f161d);
      edgeAccentMat.color.setHex(0xe04848);
      edgeAccentMat.emissiveIntensity = 0.25;
      coatTail.visible = true;
    } else {
      // Musashi Ronin: classic weathered sunlit indigo kimono & charcoal haori
      kimonoMat.color.setHex(0xffffff);
      kimonoMat.roughness = 0.92;
      haoriMat.color.setHex(0xffffff);
      haoriMat.roughness = 0.9;
      leatherMat.roughness = 0.52;
      hairMat.roughness = 0.56;
      tailLining.visible = false;
      trimL.visible = false;
      trimR.visible = false;
      crimsonClothMat.color.setHex(0x9b1f27);
      edgeAccentMat.color.setHex(0xf4f7fb);
      edgeAccentMat.emissiveIntensity = 0.0;
      coatTail.visible = true;
    }
  };

  // Subtle living ambient shimmer on blade/rain sheen (keeps rig API intact)
  const updateBlood = (dt: number) => {
    timeAcc += dt;
    if (tailLining.visible) {
      bladeMat.envMapIntensity = 1.45 + Math.sin(timeAcc * 2.5) * 0.12;
    }
  };

  applySkin(initialSkin);
  setWeapon(initialWeapon, initialWeapon === 'katana' ? 'mp40' : initialWeapon);

  const dispose = () => {
    indigoKimonoTex.dispose();
    haoriFabricTex.dispose();
    hakamaFabricTex.dispose();
    leatherTex.dispose();
    skinTex.dispose();
    hairTex.dispose();
    damascusTex.dispose();
    tsukaWrapTex.dispose();
    obiRopeTex.dispose();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return {
    root,
    bodyGroup,
    upperBodyPivot,
    headGroup,
    leftLegPivot,
    rightLegPivot,
    leftKneePivot,
    rightKneePivot,
    leftArmPivot,
    rightArmPivot,
    weaponAnchor,
    coatTail,
    headbandPivot,
    ponytailPivot,
    slashArcMesh,
    muzzlePoint,
    muzzleLight,
    muzzleFlashMesh,
    auraRing,
    applySkin,
    setWeapon,
    setCustomWeapon,
    updateCombatFlames,
    updateBlood,
    dispose,
  };
}
