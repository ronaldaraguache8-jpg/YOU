import {
  CharacterProfile,
  CharacterSkinMeta,
  SensitivityConfig,
  WeaponId,
  WeaponSpec,
} from '../types';

export const VEX_SKIN_CLASSIC = '/src/assets/images/musashi_human_ronin_1797655248417.jpg';
export const VEX_SKIN_BLOOD = '/src/assets/images/musashi_human_crimson_1797655248194.jpg';

export const CHARACTER_SKINS: CharacterSkinMeta[] = [
  {
    id: 'clasica',
    name: 'Musashi Ronin',
    subtitle: 'Espadachín nómada realista con doble hoja',
    image: VEX_SKIN_CLASSIC,
  },
  {
    id: 'sangrienta',
    name: 'Musashi Tormenta',
    subtitle: 'Haori forrado en carmesí bajo la lluvia',
    image: VEX_SKIN_BLOOD,
  },
];

export const WEAPONS: WeaponSpec[] = [
  {
    id: 'katana',
    name: 'Katana',
    category: 'Espada',
    description: 'Hoja forjada de acero damasco. Corta y hace sangrar al rival hasta debilitarlo.',
    headDamage: 56,
    bodyDamage: 38,
    magSize: 1,
    fireCooldownMs: 460,
    reloadMs: 0,
    recoilLift: 0,
    automatic: false,
    defaultScope: 'general',
  },
];

export const DEFAULT_CHARACTER: CharacterProfile = {
  name: '',
  alias: '',
  motto: '',
  skin: 'clasica',
  weapon: 'katana',
};

export const CHARACTER_SIGNATURE_SENSITIVITY: SensitivityConfig = {
  general: 180,
  redDot: 170,
  scope2x: 155,
  scope4x: 135,
  sniper: 80,
  freeLook: 150,
  dpi: 600,
  fireButtonSize: 52,
};

export function getSkinById(id: CharacterProfile['skin']): CharacterSkinMeta {
  return CHARACTER_SKINS.find((s) => s.id === id) ?? CHARACTER_SKINS[0];
}

export function getWeaponById(id: WeaponId): WeaponSpec {
  return WEAPONS.find((w) => w.id === id) ?? WEAPONS[0];
}
