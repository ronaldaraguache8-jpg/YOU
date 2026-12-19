import React, { useState } from 'react';
import { Shield, Swords, Zap } from 'lucide-react';
import { CharacterProfile, CharacterSkinId } from '../types';
import { CHARACTER_SKINS, getSkinById } from '../data/character';
import { playTap } from '../utils/audio';

interface CharacterViewProps {
  character: CharacterProfile;
  muted: boolean;
  onUpdateCharacter: (patch: Partial<CharacterProfile>) => void;
  onPlayCharacter: () => void;
}

export function CharacterView({
  character,
  muted,
  onUpdateCharacter,
  onPlayCharacter,
}: CharacterViewProps) {
  const [imgFailed, setImgFailed] = useState<Record<string, boolean>>({});
  const activeSkin = getSkinById(character.skin);

  const handleSelectSkin = (skinId: CharacterSkinId) => {
    playTap(muted);
    onUpdateCharacter({ skin: skinId });
  };

  return (
    <section className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12 animate-fade-in-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#23191C]">
        <div>
          <h2
            className="text-4xl sm:text-5xl font-bold leading-none tracking-tight text-[#F5F0F1]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {character.name.trim() || activeSkin.name}
          </h2>
          <p className="mt-2.5 text-sm text-[#A69B9E] max-w-2xl">
            Cambia tu nombre, elige tu aspecto y entra a la Partida Sangrienta con tu katana.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            playTap(muted);
            onPlayCharacter();
          }}
          className="h-12 px-6 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-sm font-semibold text-white flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FCA5A5]"
        >
          <Swords className="h-4 w-4" />
          Partida Sangrienta
        </button>
      </div>

      {/* Main 2-column Showcase */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Character Vertical Portrait */}
        <div className="lg:col-span-5">
          <div className="relative aspect-[3/4] w-full rounded-2xl overflow-hidden bg-[#110D0F] border border-[#2D1B1F] shadow-2xl shadow-black/75">
            {!imgFailed[activeSkin.id] ? (
              <img
                src={activeSkin.image}
                alt={activeSkin.name}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed((prev) => ({ ...prev, [activeSkin.id]: true }))}
                className="h-full w-full object-cover object-top transition-opacity duration-200"
              />
            ) : (
              <div className="h-full w-full flex flex-col items-center justify-center bg-gradient-to-b from-[#2B0C11] to-[#070607] p-6 text-center">
                <Swords className="h-14 w-14 text-[#DC2626]/70 mb-3" />
              </div>
            )}

            <div className="absolute inset-0 bg-gradient-to-t from-[#070607] via-[#070607]/15 to-transparent pointer-events-none" />

            <div className="absolute bottom-5 left-5 right-5">
              <p
                className="text-3xl font-bold text-[#F5F0F1] leading-tight"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {character.name.trim() || activeSkin.name}
              </p>
              <p className="text-xs text-[#C7BBBE] mt-1">{activeSkin.subtitle}</p>
            </div>
          </div>

          {/* Skin Switcher */}
          <div className="mt-4 grid grid-cols-2 gap-3">
            {CHARACTER_SKINS.map((skin) => {
              const selected = character.skin === skin.id;
              return (
                <button
                  key={skin.id}
                  type="button"
                  onClick={() => handleSelectSkin(skin.id)}
                  className={`text-left rounded-xl p-3 border transition-colors ${
                    selected
                      ? 'bg-[#211014] border-[#DC2626] text-[#F5F0F1]'
                      : 'bg-[#110D0F] border-[#241A1D] hover:border-[#3D252B] text-[#C7BBBE]'
                  }`}
                >
                  <p className="text-xs font-semibold">{skin.name}</p>
                  <p className="text-[11px] text-[#8E8185] mt-0.5 truncate">{skin.subtitle}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Katana & Combat Attributes */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-2xl bg-[#110D0F] border border-[#241A1D] p-5 sm:p-6">
            <div className="flex items-start gap-4">
              <div className="h-11 w-11 rounded-xl bg-[#261014] border border-[#5A1E24] flex items-center justify-center shrink-0">
                <Swords className="h-5 w-5 text-[#EF4444]" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#DC2626]">Arma única</p>
                <h3 className="text-lg font-bold text-[#F5F0F1] mt-0.5">Katana</h3>
                <p className="text-sm text-[#A69B9E] mt-1 leading-relaxed">
                  Hoja forjada de acero damasco con ataques infinitos. Atraviesa el esquive de los
                  samuráis enemigos en combate cuerpo a cuerpo.
                </p>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-[#23191C] grid grid-cols-3 gap-4 text-xs">
              <div>
                <span className="text-[#8E8185] flex items-center gap-1">
                  <Zap className="h-3.5 w-3.5 text-[#DC2626]" />
                  Corte
                </span>
                <p className="mt-1 font-semibold font-mono tabular-nums text-[#F5F0F1]">185</p>
              </div>
              <div>
                <span className="text-[#8E8185] flex items-center gap-1">
                  <Swords className="h-3.5 w-3.5 text-[#DC2626]" />
                  Crítico
                </span>
                <p className="mt-1 font-semibold font-mono tabular-nums text-[#F87171]">320</p>
              </div>
              <div>
                <span className="text-[#8E8185] flex items-center gap-1">
                  <Shield className="h-3.5 w-3.5 text-[#DC2626]" />
                  Vida máxima
                </span>
                <p className="mt-1 font-semibold font-mono tabular-nums text-[#F5F0F1]">200 HP</p>
              </div>
            </div>
          </div>
          {/* Player Name Editor */}
          <div className="rounded-2xl bg-[#110D0F] border border-[#241A1D] p-5 sm:p-6">
            <label htmlFor="player-name" className="block text-base font-bold text-[#F5F0F1] mb-1.5">
              Cambiar nombre
            </label>
            <p className="text-xs text-[#8E8185] mb-3">
              El nombre que escribas aparecerá en tu perfil y en el radar durante la Partida Sangrienta.
            </p>
            <input
              id="player-name"
              type="text"
              maxLength={20}
              placeholder="Escribe tu nombre..."
              value={character.name}
              onChange={(e) => onUpdateCharacter({ name: e.target.value })}
              className="h-11 w-full rounded-xl bg-[#0A0809] border border-[#2E2125] px-3.5 text-sm text-[#F5F0F1] placeholder:text-[#66595D] focus:outline-none focus:border-[#DC2626]"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
