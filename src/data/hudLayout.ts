export type HudControlId =
  | 'joystick'
  | 'fire'
  | 'scope'
  | 'jump'
  | 'crouch'
  | 'prone'
  | 'reload'
  | 'switchWeapon'
  | 'statusBar';

export interface HudControlPlacement {
  x: number; // percentage 4..96
  y: number; // percentage 8..94
  scale: number; // 0.6..1.5
}

export type HudLayout = Record<HudControlId, HudControlPlacement>;

export const HUD_STORAGE_KEY = 'oveja_negra_ff_hud_layout_v1';

export const HUD_CONTROL_LABELS: Record<HudControlId, string> = {
  joystick: 'Joystick',
  fire: 'Katana',
  scope: 'Mira',
  jump: 'Saltar',
  crouch: 'Agachar',
  prone: 'Suelo',
  reload: 'Recargar',
  switchWeapon: 'Arma',
  statusBar: 'Vida',
};

export const DEFAULT_HUD_LAYOUT: HudLayout = {
  joystick: { x: 11, y: 78, scale: 1 },
  statusBar: { x: 50, y: 90, scale: 1 },
  fire: { x: 87, y: 74, scale: 1.05 },
  scope: { x: 81, y: 58, scale: 1 },
  jump: { x: 92, y: 53, scale: 1 },
  switchWeapon: { x: 74, y: 74, scale: 1 },
  reload: { x: 79, y: 88, scale: 1 },
  crouch: { x: 84, y: 90, scale: 1 },
  prone: { x: 94, y: 82, scale: 1 },
};

export function loadHudLayout(): HudLayout {
  try {
    const raw = localStorage.getItem(HUD_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_HUD_LAYOUT };
    const parsed = JSON.parse(raw) as Partial<HudLayout>;
    const merged: HudLayout = { ...DEFAULT_HUD_LAYOUT };
    (Object.keys(DEFAULT_HUD_LAYOUT) as HudControlId[]).forEach((id) => {
      if (parsed[id] && typeof parsed[id].x === 'number' && typeof parsed[id].y === 'number') {
        merged[id] = {
          x: Math.max(4, Math.min(96, parsed[id].x)),
          y: Math.max(8, Math.min(94, parsed[id].y)),
          scale: Math.max(0.6, Math.min(1.5, parsed[id].scale ?? 1)),
        };
      }
    });
    return merged;
  } catch {
    return { ...DEFAULT_HUD_LAYOUT };
  }
}

export function saveHudLayout(layout: HudLayout): void {
  try {
    localStorage.setItem(HUD_STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // ignore storage errors
  }
}
