import React, { useState } from 'react';
import {
  Check,
  Copy,
  Crosshair,
  Download,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { SensitivityConfig, SensitivityFieldMeta, SensitivityPreset } from '../types';
import {
  BUILT_IN_PRESETS,
  DEFAULT_CONFIG,
  EXTRA_FIELDS,
  formatConfigForClipboard,
  SENSITIVITY_FIELDS,
} from '../data/presets';
import { playTap } from '../utils/audio';

interface SensitivityPanelProps {
  config: SensitivityConfig;
  activePresetId: string | null;
  customPresets: SensitivityPreset[];
  muted: boolean;
  onChange: (key: keyof SensitivityConfig, value: number) => void;
  onSelectPreset: (preset: SensitivityPreset) => void;
  onSaveCustomPreset: (name: string) => void;
  onDeleteCustomPreset: (id: string) => void;
  onReset: () => void;
  onGoToFreeFire: () => void;
}

function SliderRow({
  field,
  value,
  onChange,
}: {
  field: SensitivityFieldMeta;
  value: number;
  onChange: (value: number) => void;
}) {
  const pct = ((value - field.min) / (field.max - field.min)) * 100;

  return (
    <div className="py-4 border-b border-[#23191C] last:border-b-0">
      <div className="flex items-baseline justify-between gap-4 mb-2">
        <div className="min-w-0">
          <label
            htmlFor={`slider-${field.key}`}
            className="text-sm font-semibold text-[#F5F0F1] block"
          >
            {field.label}
          </label>
          <p className="text-xs text-[#8E8185] mt-0.5">{field.description}</p>
        </div>
        <span className="font-mono tabular-nums text-lg font-bold text-[#F87171] shrink-0">
          {value}
          {field.unit ? (
            <span className="text-xs font-medium text-[#A69B9E] ml-0.5">{field.unit}</span>
          ) : null}
        </span>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => onChange(Math.max(field.min, value - (field.key === 'dpi' ? 10 : 1)))}
          aria-label={`Bajar ${field.label}`}
          className="h-9 w-9 shrink-0 rounded-lg bg-[#191215] hover:bg-[#27191D] border border-[#2C1F23] text-[#F5F0F1] font-mono text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]"
        >
          −
        </button>
        <input
          id={`slider-${field.key}`}
          type="range"
          min={field.min}
          max={field.max}
          step={field.key === 'dpi' ? 10 : 1}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="crimson-slider flex-1"
          style={{ ['--slider-pct' as string]: `${pct}%` }}
        />
        <button
          type="button"
          onClick={() => onChange(Math.min(field.max, value + (field.key === 'dpi' ? 10 : 1)))}
          aria-label={`Subir ${field.label}`}
          className="h-9 w-9 shrink-0 rounded-lg bg-[#191215] hover:bg-[#27191D] border border-[#2C1F23] text-[#F5F0F1] font-mono text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]"
        >
          +
        </button>
      </div>
    </div>
  );
}

export function SensitivityPanel({
  config,
  activePresetId,
  customPresets,
  muted,
  onChange,
  onSelectPreset,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  onReset,
  onGoToFreeFire,
}: SensitivityPanelProps) {
  const [copied, setCopied] = useState(false);
  const [savingName, setSavingName] = useState('');
  const [showSaveForm, setShowSaveForm] = useState(false);

  const allPresets = [...BUILT_IN_PRESETS, ...customPresets];
  const currentPreset = allPresets.find((p) => p.id === activePresetId);

  const handleCopy = async () => {
    playTap(muted);
    try {
      await navigator.clipboard.writeText(formatConfigForClipboard(config, currentPreset?.name));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleExportJson = () => {
    playTap(muted);
    const payload = JSON.stringify(
      {
        app: 'Oveja Negra · Free Fire',
        preset: currentPreset?.name ?? 'Personalizada',
        updatedAt: new Date().toISOString(),
        sensibilidad: config,
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'oveja-negra-sensibilidad-ff.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = savingName.trim();
    if (!trimmed) return;
    playTap(muted);
    onSaveCustomPreset(trimmed);
    setSavingName('');
    setShowSaveForm(false);
  };

  return (
    <section className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12 animate-fade-in-up">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#23191C]">
        <div>
          <p className="text-xs font-medium text-[#DC2626] mb-1.5">Herramientas de ajuste</p>
          <h2
            className="text-4xl sm:text-5xl font-bold leading-none tracking-tight text-[#F5F0F1]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Configuración de Sensibilidad
          </h2>
          <p className="mt-2.5 text-sm text-[#A69B9E] max-w-2xl">
            Todo cambio se guarda automáticamente y se aplica en tiempo real al entrar a Free Fire
            dentro de la aplicación.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="h-11 px-4 rounded-xl bg-[#191215] hover:bg-[#26191D] border border-[#2F2125] text-xs font-semibold text-[#F5F0F1] flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]"
          >
            {copied ? <Check className="h-4 w-4 text-[#F87171]" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copiado' : 'Copiar'}
          </button>
          <button
            type="button"
            onClick={() => {
              playTap(muted);
              onGoToFreeFire();
            }}
            className="h-11 px-5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-xs font-semibold text-white flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FCA5A5]"
          >
            <Crosshair className="h-4 w-4" />
            Probar en Free Fire
          </button>
        </div>
      </div>

      {/* Main 2-column layout */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Sliders Column */}
        <div className="lg:col-span-8 space-y-6">
          <div className="rounded-2xl bg-[#110D0F] border border-[#241A1D] px-5 sm:px-7 py-2">
            {SENSITIVITY_FIELDS.map((field) => (
              <SliderRow
                key={field.key}
                field={field}
                value={config[field.key]}
                onChange={(val) => onChange(field.key, val)}
              />
            ))}
          </div>

          <div className="rounded-2xl bg-[#110D0F] border border-[#241A1D] px-5 sm:px-7 py-2">
            {EXTRA_FIELDS.map((field) => (
              <SliderRow
                key={field.key}
                field={field}
                value={config[field.key]}
                onChange={(val) => onChange(field.key, val)}
              />
            ))}
          </div>
        </div>

        {/* Presets & Actions Column */}
        <aside className="lg:col-span-4 space-y-6">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[#F5F0F1]">Perfiles rápidos</h3>
              <button
                type="button"
                onClick={() => {
                  playTap(muted);
                  setShowSaveForm((prev) => !prev);
                }}
                className="text-xs font-medium text-[#F87171] hover:text-[#FCA5A5] flex items-center gap-1 whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5" />
                Guardar perfil
              </button>
            </div>

            {showSaveForm ? (
              <form onSubmit={handleSaveSubmit} className="mb-3 flex gap-2">
                <input
                  type="text"
                  value={savingName}
                  onChange={(e) => setSavingName(e.target.value)}
                  placeholder="Nombre del perfil"
                  maxLength={24}
                  className="h-10 flex-1 rounded-lg bg-[#0A0809] border border-[#342327] px-3 text-sm text-[#F5F0F1] placeholder:text-[#6C5F63] focus:outline-none focus:border-[#DC2626]"
                />
                <button
                  type="submit"
                  className="h-10 px-4 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-xs font-semibold text-white shrink-0"
                >
                  Guardar
                </button>
              </form>
            ) : null}

            <div className="space-y-2">
              {BUILT_IN_PRESETS.map((preset) => {
                const isActive = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      playTap(muted);
                      onSelectPreset(preset);
                    }}
                    className={`w-full text-left rounded-xl px-4 py-3.5 border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] ${
                      isActive
                        ? 'bg-[#211014] border-[#DC2626] text-[#F5F0F1]'
                        : 'bg-[#110D0F] border-[#241A1D] hover:border-[#3D252B] text-[#E6DCDE]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{preset.name}</span>
                      <span className="font-mono tabular-nums text-xs text-[#A69B9E]">
                        Gen {preset.config.general}
                      </span>
                    </div>
                    <p className="text-xs text-[#8E8185] mt-0.5">{preset.style}</p>
                  </button>
                );
              })}

              {customPresets.map((preset) => {
                const isActive = activePresetId === preset.id;
                return (
                  <div
                    key={preset.id}
                    className={`flex items-center gap-2 rounded-xl px-4 py-3 border transition-colors duration-150 ${
                      isActive
                        ? 'bg-[#211014] border-[#DC2626]'
                        : 'bg-[#110D0F] border-[#241A1D] hover:border-[#3D252B]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        playTap(muted);
                        onSelectPreset(preset);
                      }}
                      className="flex-1 text-left min-w-0"
                    >
                      <span className="text-sm font-semibold text-[#F5F0F1] block truncate">
                        {preset.name}
                      </span>
                      <span className="text-xs text-[#8E8185] font-mono tabular-nums">
                        Gen {preset.config.general} · DPI {preset.config.dpi}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playTap(muted);
                        onDeleteCustomPreset(preset.id);
                      }}
                      aria-label={`Eliminar perfil ${preset.name}`}
                      className="h-9 w-9 shrink-0 rounded-lg hover:bg-[#31161C] text-[#8E8185] hover:text-[#FCA5A5] flex items-center justify-center transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-[#23191C] space-y-2.5">
            <button
              type="button"
              onClick={handleExportJson}
              className="w-full h-11 rounded-xl bg-[#191215] hover:bg-[#26191D] border border-[#2F2125] text-xs font-semibold text-[#F5F0F1] flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="h-4 w-4" />
              Exportar archivo JSON
            </button>
            <button
              type="button"
              onClick={() => {
                playTap(muted);
                onReset();
              }}
              className="w-full h-11 rounded-xl bg-transparent hover:bg-[#191215] border border-[#261C1F] text-xs font-medium text-[#A69B9E] hover:text-[#F5F0F1] flex items-center justify-center gap-2 transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
              Restablecer ({DEFAULT_CONFIG.general})
            </button>
          </div>
        </aside>
      </div>
    </section>
  );
}
