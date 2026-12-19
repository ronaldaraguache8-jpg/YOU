export type AppView = 'inicio' | 'personaje' | 'herramientas' | 'freefire';

export type ScopeType = 'general' | 'redDot' | 'scope2x' | 'scope4x' | 'sniper';

export type CharacterSkinId = 'clasica' | 'sangrienta';

export type WeaponId = 'mp40' | 'deagle' | 'awm' | 'katana';

export interface SensitivityConfig {
  general: number;
  redDot: number;
  scope2x: number;
  scope4x: number;
  sniper: number;
  freeLook: number;
  dpi: number;
  fireButtonSize: number;
}

export interface SensitivityPreset {
  id: string;
  name: string;
  style: string;
  config: SensitivityConfig;
}

export interface SensitivityFieldMeta {
  key: keyof SensitivityConfig;
  label: string;
  shortLabel: string;
  description: string;
  min: number;
  max: number;
  unit: string;
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  category: string;
  description: string;
  headDamage: number;
  bodyDamage: number;
  magSize: number;
  fireCooldownMs: number;
  reloadMs: number;
  recoilLift: number;
  automatic: boolean;
  defaultScope: ScopeType;
}

export interface CharacterSkinMeta {
  id: CharacterSkinId;
  name: string;
  subtitle: string;
  image: string;
}

export interface CharacterProfile {
  name: string;
  alias: string;
  motto: string;
  skin: CharacterSkinId;
  weapon: WeaponId;
}
