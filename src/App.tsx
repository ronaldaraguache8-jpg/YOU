import React, { useEffect, useState } from 'react';
import {
  Crosshair,
  Home,
  Lock,
  Swords,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AppView, CharacterProfile, SensitivityConfig, WeaponId } from './types';
import { DEFAULT_CONFIG, EMBLEM_IMAGE, HERO_IMAGE } from './data/presets';
import { DEFAULT_CHARACTER, getSkinById } from './data/character';
import { AccessGate } from './components/AccessGate';
import { FreeFireArena } from './components/FreeFireArena';
import { CharacterView } from './components/CharacterView';
import { playTap } from './utils/audio';

const STORAGE_CHARACTER_KEY = 'oveja_negra_ff_character_v1';

function loadSavedCharacter(): CharacterProfile {
  try {
    const raw = localStorage.getItem(STORAGE_CHARACTER_KEY);
    if (!raw) return DEFAULT_CHARACTER;
    const parsed = JSON.parse(raw) as Partial<CharacterProfile>;
    return {
      ...DEFAULT_CHARACTER,
      skin: parsed.skin === 'sangrienta' ? 'sangrienta' : 'clasica',
      weapon: 'katana',
      name: typeof parsed.name === 'string' ? parsed.name : '',
      alias: '',
      motto: '',
    };
  } catch {
    return DEFAULT_CHARACTER;
  }
}

export default function App() {
  const [unlocked, setUnlocked] = useState(false);
  const [view, setView] = useState<AppView>('inicio');
  const [muted, setMuted] = useState(false);
  const [config] = useState<SensitivityConfig>(DEFAULT_CONFIG);
  const [character, setCharacter] = useState<CharacterProfile>(loadSavedCharacter);
  const [heroFailed, setHeroFailed] = useState(false);
  const [emblemFailed, setEmblemFailed] = useState(false);
  const [charCardFailed, setCharCardFailed] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CHARACTER_KEY, JSON.stringify(character));
    } catch {
      // ignore storage errors
    }
  }, [character]);

  const handleUpdateCharacter = (patch: Partial<CharacterProfile>) => {
    setCharacter((prev) => ({ ...prev, ...patch, weapon: 'katana' }));
  };

  const handleChangeWeapon = (_weapon: WeaponId) => {
    setCharacter((prev) => ({ ...prev, weapon: 'katana' }));
  };

  const navigate = (target: AppView) => {
    playTap(muted);
    setView(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!unlocked) {
    return <AccessGate onUnlock={() => setUnlocked(true)} muted={muted} />;
  }

  const activeSkin = getSkinById(character.skin);

  return (
    <div className="min-h-screen bg-[#070607] text-[#F5F0F1] pb-20 md:pb-10">
      {/* Top Bar: Clean Samurai emblem logo, 3 tabs, primary play button */}
      <header className="sticky top-0 z-30 h-16 bg-[#070607]/90 backdrop-blur-md border-b border-[#22171A]">
        <div className="mx-auto h-full max-w-6xl px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Samurai emblem logo only (no old brand name) */}
          <button
            type="button"
            onClick={() => navigate('inicio')}
            aria-label="Inicio"
            className="h-10 w-10 rounded-full overflow-hidden border border-[#DC2626]/75 bg-[#070607] shrink-0 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]"
          >
            {!emblemFailed ? (
              <img
                src={EMBLEM_IMAGE}
                alt="Emblema samurái"
                referrerPolicy="no-referrer"
                onError={() => setEmblemFailed(true)}
                className="h-full w-full object-cover scale-115"
              />
            ) : (
              <Swords className="h-4 w-4 text-[#DC2626]" />
            )}
          </button>

          {/* Zone 2: Concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium">
            <button
              type="button"
              onClick={() => navigate('inicio')}
              className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 ${
                view === 'inicio'
                  ? 'text-[#F5F0F1] border-b-2 border-[#DC2626]'
                  : 'text-[#A69B9E] hover:text-[#F5F0F1]'
              }`}
            >
              Inicio
            </button>
            <button
              type="button"
              onClick={() => navigate('personaje')}
              className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 ${
                view === 'personaje'
                  ? 'text-[#F5F0F1] border-b-2 border-[#DC2626]'
                  : 'text-[#A69B9E] hover:text-[#F5F0F1]'
              }`}
            >
              Personaje
            </button>
            <button
              type="button"
              onClick={() => navigate('freefire')}
              className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 ${
                view === 'freefire'
                  ? 'text-[#F5F0F1] border-b-2 border-[#DC2626]'
                  : 'text-[#A69B9E] hover:text-[#F5F0F1]'
              }`}
            >
              Partida Sangrienta
            </button>
          </nav>

          {/* Zone 3: Primary action */}
          <button
            type="button"
            onClick={() => navigate('freefire')}
            className="h-10 px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FCA5A5]"
          >
            Partida Sangrienta
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main>
        {view === 'inicio' ? (
          <div className="animate-fade-in-up">
            {/* Hero Section */}
            <section className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 pb-10">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                {/* Left Column */}
                <div className="lg:col-span-5 flex flex-col justify-center">
                  <h1
                    className="text-5xl sm:text-6xl font-bold leading-[0.98] tracking-tight text-[#F5F0F1]"
                    style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
                  >
                    Mundo abierto con katana
                  </h1>
                  <p className="mt-4 text-base text-[#A69B9E] leading-relaxed max-w-md">
                    Explora el valle feudal, enfréntate a los samuráis y suma eliminaciones con tu
                    katana.
                  </p>

                  <div className="mt-7 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => navigate('freefire')}
                      className="h-12 px-6 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-sm font-semibold text-white flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FCA5A5]"
                    >
                      <Swords className="h-4 w-4" />
                      Partida Sangrienta
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('personaje')}
                      className="h-12 px-6 rounded-xl bg-[#161012] hover:bg-[#24171B] border border-[#311F24] text-sm font-semibold text-[#F5F0F1] flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]"
                    >
                      <User className="h-4 w-4 text-[#DC2626]" />
                      Personaje
                    </button>
                  </div>

                  {/* Quiet audio / lock utility controls */}
                  <div className="mt-7 flex items-center gap-5 text-xs text-[#8E8185]">
                    <button
                      type="button"
                      onClick={() => setMuted((m) => !m)}
                      className="flex items-center gap-1.5 hover:text-[#F5F0F1] transition-colors"
                    >
                      {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                      {muted ? 'Sonido desactivado' : 'Sonido activo'}
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        playTap(muted);
                        setUnlocked(false);
                      }}
                      className="flex items-center gap-1.5 hover:text-[#F5F0F1] transition-colors"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      Bloquear
                    </button>
                  </div>
                </div>

                {/* Right Column: Hero Artwork */}
                <div className="lg:col-span-7">
                  <div className="relative h-full min-h-[280px] sm:min-h-[380px] rounded-2xl overflow-hidden bg-[#110D0F] border border-[#2B1A1E] shadow-2xl shadow-black/70">
                    {!heroFailed ? (
                      <img
                        src={HERO_IMAGE}
                        alt="Ronin samurái observando un valle feudal al atardecer"
                        referrerPolicy="no-referrer"
                        onError={() => setHeroFailed(true)}
                        className="h-full w-full object-cover object-center"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-[#2B0C11] to-[#070607]">
                        <Crosshair className="h-16 w-16 text-[#DC2626]/60" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#070607]/80 via-transparent to-transparent pointer-events-none" />
                  </div>
                </div>
              </div>
            </section>

            {/* Playable Character Spotlight */}
            <section className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 pb-12">
              <div className="rounded-2xl bg-[#110D0F] border border-[#241A1D] overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
                <div className="md:col-span-4 relative min-h-[220px] bg-[#0B0809]">
                  {!charCardFailed ? (
                    <img
                      src={activeSkin.image}
                      alt={activeSkin.name}
                      referrerPolicy="no-referrer"
                      onError={() => setCharCardFailed(true)}
                      className="h-full w-full object-cover object-top"
                    />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center bg-[#260D11]">
                      <User className="h-12 w-12 text-[#DC2626]" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t md:bg-gradient-to-r from-transparent to-[#110D0F]/90 pointer-events-none" />
                </div>

                <div className="md:col-span-8 p-6 sm:p-8 flex flex-col justify-center">
                  <h2
                    className="text-3xl sm:text-4xl font-bold text-[#F5F0F1] leading-none"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {character.name.trim() || activeSkin.name}
                  </h2>
                  <p className="mt-2.5 text-sm text-[#A69B9E] max-w-xl">
                    {activeSkin.subtitle}. Equípalo con tu katana y recorre el Santuario Torii, la
                    Aldea Ronin, el Bosque de Bambú, el Puente del Lago y las Ruinas Antiguas.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => navigate('freefire')}
                      className="h-11 px-5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-xs font-semibold text-white flex items-center gap-2 whitespace-nowrap transition-colors"
                    >
                      <Swords className="h-4 w-4" />
                      Partida Sangrienta
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('personaje')}
                      className="h-11 px-5 rounded-xl bg-[#191215] hover:bg-[#26191D] border border-[#2F2125] text-xs font-semibold text-[#F5F0F1] flex items-center gap-2 whitespace-nowrap transition-colors"
                    >
                      <User className="h-4 w-4" />
                      Cambiar nombre y aspecto
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </div>
        ) : null}

        {view === 'personaje' ? (
          <CharacterView
            character={character}
            muted={muted}
            onUpdateCharacter={handleUpdateCharacter}
            onPlayCharacter={() => navigate('freefire')}
          />
        ) : null}

        {view === 'freefire' ? (
          <FreeFireArena
            config={config}
            character={character}
            muted={muted}
            onChange={() => {}}
            onChangeWeapon={handleChangeWeapon}
            onOpenTools={() => {}}
            onOpenCharacter={() => navigate('personaje')}
          />
        ) : null}
      </main>

      {/* Mobile Bottom Tab Bar (3 clean tabs) */}
      <nav
        aria-label="Navegación principal móvil"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#0B0809]/95 backdrop-blur-md border-t border-[#26191D] grid grid-cols-3"
      >
        <button
          type="button"
          onClick={() => navigate('inicio')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
            view === 'inicio' ? 'text-[#EF4444]' : 'text-[#8E8185]'
          }`}
        >
          <Home className="h-5 w-5" />
          <span>Inicio</span>
        </button>
        <button
          type="button"
          onClick={() => navigate('personaje')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
            view === 'personaje' ? 'text-[#EF4444]' : 'text-[#8E8185]'
          }`}
        >
          <User className="h-5 w-5" />
          <span>Personaje</span>
        </button>
        <button
          type="button"
          onClick={() => navigate('freefire')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
            view === 'freefire' ? 'text-[#EF4444]' : 'text-[#8E8185]'
          }`}
        >
          <Swords className="h-5 w-5" />
          <span className="leading-none text-[10px]">Partida Sangrienta</span>
        </button>
      </nav>
    </div>
  );
}
