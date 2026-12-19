import { SensitivityConfig, SensitivityFieldMeta, SensitivityPreset } from '../types';

export const HERO_IMAGE = '/src/assets/images/samurai_hero_banner_1797655525899.jpg';
export const EMBLEM_IMAGE = '/src/assets/images/samurai_emblem_logo_1797655525919.jpg';
export const ARENA_BG_IMAGE = '/src/assets/images/training_arena_bg_1797651355044.jpg';

export const ACCESS_CODE = '00';

export const DEFAULT_CONFIG: SensitivityConfig = {
  general: 186,
  redDot: 172,
  scope2x: 158,
  scope4x: 134,
  sniper: 82,
  freeLook: 145,
  dpi: 600,
  fireButtonSize: 48,
};

export const SENSITIVITY_FIELDS: SensitivityFieldMeta[] = [
  {
    key: 'general',
    label: 'General',
    shortLabel: 'General',
    description: 'Velocidad de cámara y levantamiento de mira sin apuntar.',
    min: 0,
    max: 200,
    unit: '',
  },
  {
    key: 'redDot',
    label: 'Mira de punto rojo',
    shortLabel: 'Punto rojo',
    description: 'Control en combates de corta y media distancia.',
    min: 0,
    max: 200,
    unit: '',
  },
  {
    key: 'scope2x',
    label: 'Mira 2x',
    shortLabel: 'Mira 2x',
    description: 'Estabilidad al rastrear enemigos en movimiento.',
    min: 0,
    max: 200,
    unit: '',
  },
  {
    key: 'scope4x',
    label: 'Mira 4x',
    shortLabel: 'Mira 4x',
    description: 'Precisión sostenida para ráfagas a larga distancia.',
    min: 0,
    max: 200,
    unit: '',
  },
  {
    key: 'sniper',
    label: 'Mira de francotirador',
    shortLabel: 'AWM',
    description: 'Control fino para tiros rápidos con AWM o M82B.',
    min: 0,
    max: 200,
    unit: '',
  },
  {
    key: 'freeLook',
    label: 'Cámara libre',
    shortLabel: 'Cámara libre',
    description: 'Giro del ojo para vigilar flancos sin perder ruta.',
    min: 0,
    max: 200,
    unit: '',
  },
];

export const EXTRA_FIELDS: SensitivityFieldMeta[] = [
  {
    key: 'dpi',
    label: 'DPI de pantalla',
    shortLabel: 'DPI',
    description: 'Multiplica la respuesta del arrastre en pantalla.',
    min: 320,
    max: 960,
    unit: 'dpi',
  },
  {
    key: 'fireButtonSize',
    label: 'Tamaño botón de disparo',
    shortLabel: 'Botón disparo',
    description: 'Ajusta el diámetro del botón rojo dentro de Free Fire.',
    min: 30,
    max: 90,
    unit: '%',
  },
];

export const BUILT_IN_PRESETS: SensitivityPreset[] = [
  {
    id: 'one-tap',
    name: 'One Tap',
    style: 'Todo rojo · Cabeza',
    config: {
      general: 198,
      redDot: 184,
      scope2x: 168,
      scope4x: 146,
      sniper: 88,
      freeLook: 160,
      dpi: 720,
      fireButtonSize: 42,
    },
  },
  {
    id: 'equilibrada',
    name: 'Equilibrada',
    style: 'Control diario',
    config: DEFAULT_CONFIG,
  },
  {
    id: 'rusher',
    name: 'Rusher SMG',
    style: 'Alta velocidad',
    config: {
      general: 200,
      redDot: 192,
      scope2x: 178,
      scope4x: 152,
      sniper: 95,
      freeLook: 175,
      dpi: 800,
      fireButtonSize: 52,
    },
  },
  {
    id: 'francotirador',
    name: 'Francotirador',
    style: 'Precisión fina',
    config: {
      general: 156,
      redDot: 140,
      scope2x: 122,
      scope4x: 108,
      sniper: 64,
      freeLook: 130,
      dpi: 480,
      fireButtonSize: 56,
    },
  },
];

export function formatConfigForClipboard(config: SensitivityConfig, presetName?: string): string {
  const header = presetName
    ? `Oveja Negra · Free Fire (${presetName})`
    : 'Oveja Negra · Free Fire (Sensibilidad)';
  return [
    header,
    `General: ${config.general}`,
    `Mira de punto rojo: ${config.redDot}`,
    `Mira 2x: ${config.scope2x}`,
    `Mira 4x: ${config.scope4x}`,
    `Mira de francotirador: ${config.sniper}`,
    `Cámara libre: ${config.freeLook}`,
    `DPI sugerido: ${config.dpi}`,
    `Botón de disparo: ${config.fireButtonSize}%`,
  ].join('\n');
}
