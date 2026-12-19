export type SamuraiWeaponKind =
  | 'katana'
  | 'kunai'
  | 'tanto'
  | 'wakizashi'
  | 'yari'
  | 'naginata'
  | 'nodachi'
  | 'katana_oro'
  | 'katana_agua'
  | 'katana_tornado'
  | 'katana_fuego'
  | 'katana_lava';

export type SamuraiRarity = 'Básica' | 'Rara' | 'Épica' | 'Legendaria';

export type ElementalPowerId = 'fuego' | 'lava' | 'agua' | 'tornado' | 'oro';

export interface SamuraiWeaponItem {
  id: SamuraiWeaponKind;
  name: string;
  rarity: SamuraiRarity;
  bodyDamage: number;
  headDamage: number;
  range: number;
  bladeColor: number;
  emissiveColor: number;
  emissiveIntensity: number;
  hiltColor: number;
  slashColor: number;
  maxClashes: number;
  shape: 'kunai' | 'tanto' | 'wakizashi' | 'katana' | 'yari' | 'naginata' | 'nodachi';
  description: string;
  price: number;
}

export interface ElementalPowerItem {
  id: ElementalPowerId;
  name: string;
  rarity: SamuraiRarity;
  damage: number;
  radius: number;
  cooldownSec: number;
  color: number;
  hex: string;
  description: string;
  price: number;
}

function computeWeaponPrice(
  bodyDamage: number,
  headDamage: number,
  range: number,
  maxClashes: number,
  rarity: SamuraiRarity
): number {
  const rarityMult =
    rarity === 'Legendaria' ? 5.2 : rarity === 'Épica' ? 2.15 : rarity === 'Rara' ? 1.45 : 1.0;
  const rawScore = (bodyDamage * 1.4 + headDamage * 0.9 + range * 12 + maxClashes * 8) * rarityMult;
  return Math.max(250, Math.round((rawScore * 6.5) / 50) * 50);
}

function computePowerPrice(damage: number, radius: number, cooldownSec: number, rarity: SamuraiRarity): number {
  const rarityMult = rarity === 'Legendaria' ? 2.15 : 1.45;
  const rawScore = ((damage * 2.2 + radius * 16) / Math.max(2, cooldownSec * 0.45)) * rarityMult;
  return Math.max(8500, Math.round((rawScore * 65) / 500) * 500);
}

const RAW_WEAPONS: Omit<SamuraiWeaponItem, 'price'>[] = [
  {
    id: 'kunai',
    name: 'Kunai de Acero',
    rarity: 'Básica',
    bodyDamage: 32,
    headDamage: 56,
    range: 4.8,
    bladeColor: 0x9aa4b2,
    emissiveColor: 0x000000,
    emissiveIntensity: 0,
    hiltColor: 0x262626,
    slashColor: 0xe2e8f0,
    maxClashes: 4,
    shape: 'kunai',
    description: 'Hoja corta y rápida para ataques ágiles.',
  },
  {
    id: 'tanto',
    name: 'Tantō Ceremonial',
    rarity: 'Básica',
    bodyDamage: 38,
    headDamage: 66,
    range: 5.1,
    bladeColor: 0xc9d4e0,
    emissiveColor: 0x000000,
    emissiveIntensity: 0,
    hiltColor: 0x5c1a20,
    slashColor: 0xf1f5f9,
    maxClashes: 5,
    shape: 'tanto',
    description: 'Daga samurái de precisión letal.',
  },
  {
    id: 'katana',
    name: 'Katana Forjada',
    rarity: 'Básica',
    bodyDamage: 48,
    headDamage: 88,
    range: 6.4,
    bladeColor: 0xe6edf5,
    emissiveColor: 0x000000,
    emissiveIntensity: 0,
    hiltColor: 0x6b1d24,
    slashColor: 0xff2a2a,
    maxClashes: 5,
    shape: 'katana',
    description: 'Acero equilibrado del guerrero clásico.',
  },
  {
    id: 'wakizashi',
    name: 'Wakizashi Doble',
    rarity: 'Rara',
    bodyDamage: 54,
    headDamage: 96,
    range: 5.9,
    bladeColor: 0xd9e4f0,
    emissiveColor: 0x3b82f6,
    emissiveIntensity: 0.14,
    hiltColor: 0x1e3a5f,
    slashColor: 0x93c5fd,
    maxClashes: 6,
    shape: 'wakizashi',
    description: 'Espada corta veloz ideal para duelos.',
  },
  {
    id: 'yari',
    name: 'Lanza Yari',
    rarity: 'Rara',
    bodyDamage: 60,
    headDamage: 102,
    range: 7.8,
    bladeColor: 0xe2e8f0,
    emissiveColor: 0x000000,
    emissiveIntensity: 0,
    hiltColor: 0x5c3a21,
    slashColor: 0xfde68a,
    maxClashes: 7,
    shape: 'yari',
    description: 'Lanza larga samurái con enorme alcance.',
  },
  {
    id: 'naginata',
    name: 'Naginata Imperial',
    rarity: 'Épica',
    bodyDamage: 68,
    headDamage: 112,
    range: 8.2,
    bladeColor: 0xf1f5f9,
    emissiveColor: 0x94a3b8,
    emissiveIntensity: 0.2,
    hiltColor: 0x450a0a,
    slashColor: 0xf87171,
    maxClashes: 8,
    shape: 'naginata',
    description: 'Alabarda curva capaz de barrer rivales.',
  },
  {
    id: 'nodachi',
    name: 'Nodachi Gigante',
    rarity: 'Épica',
    bodyDamage: 78,
    headDamage: 124,
    range: 8.6,
    bladeColor: 0xe5ecf4,
    emissiveColor: 0xdc2626,
    emissiveIntensity: 0.18,
    hiltColor: 0x1f1416,
    slashColor: 0xef4444,
    maxClashes: 9,
    shape: 'nodachi',
    description: 'Espada colosal de campo de batalla.',
  },
  {
    id: 'katana_oro',
    name: 'Katana de Oro',
    rarity: 'Legendaria',
    bodyDamage: 88,
    headDamage: 145,
    range: 7.1,
    bladeColor: 0xffd54f,
    emissiveColor: 0xf59e0b,
    emissiveIntensity: 0.55,
    hiltColor: 0x78350f,
    slashColor: 0xfde047,
    maxClashes: 12,
    shape: 'katana',
    description: 'Hoja sagrada bañada en oro imperial.',
  },
  {
    id: 'katana_agua',
    name: 'Katana de Agua',
    rarity: 'Legendaria',
    bodyDamage: 92,
    headDamage: 150,
    range: 7.2,
    bladeColor: 0x7dd3fc,
    emissiveColor: 0x0ea5e9,
    emissiveIntensity: 0.65,
    hiltColor: 0x0c4a6e,
    slashColor: 0x38bdf8,
    maxClashes: 12,
    shape: 'katana',
    description: 'Cortes fluidos con poder de marea.',
  },
  {
    id: 'katana_tornado',
    name: 'Katana de Tornado',
    rarity: 'Legendaria',
    bodyDamage: 96,
    headDamage: 158,
    range: 7.5,
    bladeColor: 0xd1fae5,
    emissiveColor: 0x10b981,
    emissiveIntensity: 0.62,
    hiltColor: 0x064e3b,
    slashColor: 0x34d399,
    maxClashes: 13,
    shape: 'katana',
    description: 'Invoca ráfagas cortantes de viento.',
  },
  {
    id: 'katana_fuego',
    name: 'Katana de Fuego',
    rarity: 'Legendaria',
    bodyDamage: 105,
    headDamage: 170,
    range: 7.3,
    bladeColor: 0xfdba74,
    emissiveColor: 0xf97316,
    emissiveIntensity: 0.85,
    hiltColor: 0x7c2d12,
    slashColor: 0xf97316,
    maxClashes: 14,
    shape: 'katana',
    description: 'Arde en llamas vivas con cada corte.',
  },
  {
    id: 'katana_lava',
    name: 'Katana de Lava',
    rarity: 'Legendaria',
    bodyDamage: 118,
    headDamage: 192,
    range: 7.6,
    bladeColor: 0xef4444,
    emissiveColor: 0xdc2626,
    emissiveIntensity: 1.05,
    hiltColor: 0x1c1917,
    slashColor: 0xff4500,
    maxClashes: 16,
    shape: 'nodachi',
    description: 'Magma fundido legendario de daño supremo.',
  },
];

export const SAMURAI_WEAPONS: SamuraiWeaponItem[] = RAW_WEAPONS.map((w) => ({
  ...w,
  price: computeWeaponPrice(w.bodyDamage, w.headDamage, w.range, w.maxClashes, w.rarity),
})).sort((a, b) => a.price - b.price);

const RAW_POWERS: Omit<ElementalPowerItem, 'price'>[] = [
  {
    id: 'agua',
    name: 'Onda de Agua',
    rarity: 'Rara',
    damage: 58,
    radius: 8.5,
    cooldownSec: 5.5,
    color: 0x0ea5e9,
    hex: '#38BDF8',
    description: 'Desata un maremoto circular que empuja y golpea.',
  },
  {
    id: 'oro',
    name: 'Tormenta de Oro',
    rarity: 'Legendaria',
    damage: 74,
    radius: 9.0,
    cooldownSec: 6.5,
    color: 0xfacc15,
    hex: '#FDE047',
    description: 'Estallido dorado imperial que cura +25 HP y daña.',
  },
  {
    id: 'tornado',
    name: 'Tornado Cortante',
    rarity: 'Legendaria',
    damage: 82,
    radius: 10.5,
    cooldownSec: 6.0,
    color: 0x10b981,
    hex: '#34D399',
    description: 'Remolino gigante de viento que lanza enemigos.',
  },
  {
    id: 'fuego',
    name: 'Infierno de Fuego',
    rarity: 'Legendaria',
    damage: 96,
    radius: 9.8,
    cooldownSec: 6.5,
    color: 0xf97316,
    hex: '#FB923C',
    description: 'Explosión ígnea ardiente alrededor del samurái.',
  },
  {
    id: 'lava',
    name: 'Erupción de Lava',
    rarity: 'Legendaria',
    damage: 118,
    radius: 11.2,
    cooldownSec: 7.5,
    color: 0xdc2626,
    hex: '#EF4444',
    description: 'Abre el suelo en magma y destroza el área.',
  },
];

export const ELEMENTAL_POWERS: ElementalPowerItem[] = RAW_POWERS.map((p) => ({
  ...p,
  price: computePowerPrice(p.damage, p.radius, p.cooldownSec, p.rarity),
})).sort((a, b) => a.price - b.price);

export function getSamuraiWeapon(id: SamuraiWeaponKind): SamuraiWeaponItem {
  return SAMURAI_WEAPONS.find((w) => w.id === id) ?? SAMURAI_WEAPONS[2];
}

export function getElementalPower(id: ElementalPowerId): ElementalPowerItem {
  return ELEMENTAL_POWERS.find((p) => p.id === id) ?? ELEMENTAL_POWERS[0];
}

export function formatRyo(value: number): string {
  return `${value.toLocaleString('es-ES')} Ryō`;
}
