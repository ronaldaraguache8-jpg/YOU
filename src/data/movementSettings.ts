export interface MovementSettings {
  moveSpeed: number; // 0.7..1.4 multiplier
  turnSens: number; // 0.5..2.0 multiplier
  jumpBoost: number; // 0.8..1.3 multiplier
  agility: number; // 0.8..1.5 acceleration & response multiplier
  showLiveTips: boolean; // live movement coaching banner while moving
}

export const MOVEMENT_STORAGE_KEY = 'partida_sangrienta_movement_v1';

export const DEFAULT_MOVEMENT_SETTINGS: MovementSettings = {
  moveSpeed: 1.0,
  turnSens: 1.0,
  jumpBoost: 1.0,
  agility: 1.0,
  showLiveTips: false,
};

export interface MovementPreset {
  id: 'equilibrado' | 'rapido' | 'preciso';
  label: string;
  values: Omit<MovementSettings, 'showLiveTips'>;
}

export const MOVEMENT_PRESETS: MovementPreset[] = [
  {
    id: 'equilibrado',
    label: 'Equilibrado',
    values: { moveSpeed: 1.0, turnSens: 1.0, jumpBoost: 1.0, agility: 1.0 },
  },
  {
    id: 'rapido',
    label: 'Rápido',
    values: { moveSpeed: 1.25, turnSens: 1.35, jumpBoost: 1.15, agility: 1.35 },
  },
  {
    id: 'preciso',
    label: 'Preciso',
    values: { moveSpeed: 0.9, turnSens: 0.75, jumpBoost: 1.0, agility: 1.15 },
  },
];

export const SAMURAI_MOVEMENT_TIPS: string[] = [
  'Muévete en diagonal mientras giras la cámara para rodear a los samuráis sin quedarte quieto.',
  'Toca Agachar en pleno salto para caer al suelo rápido y esquivar tajos.',
  'Alza la katana mientras avanzas o saltas para no perder impulso durante el ataque.',
  'Si hieres a un guardia, aléjate en círculo y vuelve a cortar cuando falle su golpe.',
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function loadMovementSettings(): MovementSettings {
  try {
    const raw = localStorage.getItem(MOVEMENT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_MOVEMENT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<MovementSettings>;
    return {
      moveSpeed: typeof parsed.moveSpeed === 'number' ? clamp(parsed.moveSpeed, 0.7, 1.4) : 1.0,
      turnSens: typeof parsed.turnSens === 'number' ? clamp(parsed.turnSens, 0.5, 2.0) : 1.0,
      jumpBoost: typeof parsed.jumpBoost === 'number' ? clamp(parsed.jumpBoost, 0.8, 1.3) : 1.0,
      agility: typeof parsed.agility === 'number' ? clamp(parsed.agility, 0.8, 1.5) : 1.0,
      showLiveTips: Boolean(parsed.showLiveTips),
    };
  } catch {
    return { ...DEFAULT_MOVEMENT_SETTINGS };
  }
}

export function saveMovementSettings(settings: MovementSettings): void {
  try {
    localStorage.setItem(MOVEMENT_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}
