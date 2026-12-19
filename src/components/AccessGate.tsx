import React, { useCallback, useEffect, useState } from 'react';
import { Delete, CornerDownLeft, Lock } from 'lucide-react';
import { ACCESS_CODE, EMBLEM_IMAGE, HERO_IMAGE } from '../data/presets';
import { playError, playTap, playUnlock } from '../utils/audio';

interface AccessGateProps {
  onUnlock: () => void;
  muted: boolean;
}

const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function AccessGate({ onUnlock, muted }: AccessGateProps) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [shaking, setShaking] = useState(false);
  const [emblemFailed, setEmblemFailed] = useState(false);
  const [bgFailed, setBgFailed] = useState(false);

  const verifyCode = useCallback(
    (candidate: string) => {
      if (candidate === ACCESS_CODE) {
        playUnlock(muted);
        setError('');
        onUnlock();
      } else {
        playError(muted);
        setError('Código incorrecto. Intenta nuevamente.');
        setShaking(true);
        window.setTimeout(() => {
          setShaking(false);
          setCode('');
        }, 320);
      }
    },
    [muted, onUnlock]
  );

  const appendDigit = useCallback(
    (digit: string) => {
      setError('');
      setCode((prev) => {
        if (prev.length >= 2) return prev;
        playTap(muted);
        const next = prev + digit;
        if (next.length === 2) {
          window.setTimeout(() => verifyCode(next), 120);
        }
        return next;
      });
    },
    [muted, verifyCode]
  );

  const handleBackspace = useCallback(() => {
    playTap(muted);
    setError('');
    setCode((prev) => prev.slice(0, -1));
  }, [muted]);

  const handleSubmit = useCallback(() => {
    if (code.length === 0) return;
    verifyCode(code);
  }, [code, verifyCode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (e.key === 'Enter') {
        handleSubmit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appendDigit, handleBackspace, handleSubmit]);

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#070607] flex items-center justify-center p-4 sm:p-8">
      {/* Atmospheric background */}
      {!bgFailed ? (
        <img
          src={HERO_IMAGE}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="absolute inset-0 h-full w-full object-cover object-center opacity-25 scale-105 select-none pointer-events-none"
        />
      ) : null}
      <div className="absolute inset-0 bg-gradient-to-b from-[#070607]/85 via-[#070607]/75 to-[#070607]" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(185,28,28,0.22),transparent_58%)] pointer-events-none" />

      {/* Centered Lock Card */}
      <div className="relative z-10 w-full max-w-[420px] rounded-2xl bg-[#110D0F]/95 border border-[#2D1B1F] p-6 sm:p-8 shadow-2xl shadow-black/70 animate-fade-in-up">
        <div className="flex flex-col items-center text-center">
          <div className="h-24 w-24 rounded-full overflow-hidden border border-[#5A1E24] bg-[#070607] mb-5 flex items-center justify-center shadow-lg shadow-red-950/50">
            {!emblemFailed ? (
              <img
                src={EMBLEM_IMAGE}
                alt="Emblema samurái"
                referrerPolicy="no-referrer"
                onError={() => setEmblemFailed(true)}
                className="h-full w-full object-cover scale-115"
              />
            ) : (
              <Lock className="h-9 w-9 text-[#DC2626]" />
            )}
          </div>

          <p className="mt-1 text-sm text-[#A69B9E]">
            Ingresa el código de dos dígitos para entrar.
          </p>

          {/* Code Slots */}
          <div
            className={`mt-6 flex items-center justify-center gap-4 ${shaking ? 'animate-shake' : ''}`}
            aria-label="Código de acceso"
          >
            {[0, 1].map((index) => {
              const filled = index < code.length;
              return (
                <div
                  key={index}
                  className={`h-16 w-16 rounded-xl flex items-center justify-center text-3xl font-bold font-mono tabular-nums transition-colors duration-150 border ${
                    error
                      ? 'bg-[#2A0E12] border-[#DC2626] text-[#FCA5A5]'
                      : filled
                        ? 'bg-[#1F1215] border-[#DC2626] text-[#F5F0F1]'
                        : 'bg-[#0A0809] border-[#2E2326] text-[#5B4F53]'
                  }`}
                >
                  {filled ? code[index] : '·'}
                </div>
              );
            })}
          </div>

          <div className="mt-3 min-h-[20px]">
            {error ? (
              <p className="text-xs font-medium text-[#F87171]" role="alert">
                {error}
              </p>
            ) : (
              <p className="text-xs text-[#7E7276]">Puedes usar el teclado o los botones</p>
            )}
          </div>
        </div>

        {/* Numeric Keypad */}
        <div className="mt-5 grid grid-cols-3 gap-2.5">
          {KEYPAD_DIGITS.map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => appendDigit(digit)}
              className="h-14 rounded-xl bg-[#191215] hover:bg-[#26181C] active:scale-[0.97] border border-[#2A1F22] text-xl font-semibold font-mono tabular-nums text-[#F5F0F1] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]"
            >
              {digit}
            </button>
          ))}

          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Borrar dígito"
            className="h-14 rounded-xl bg-[#140E10] hover:bg-[#221519] active:scale-[0.97] border border-[#261C1F] text-[#A69B9E] hover:text-[#F5F0F1] flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]"
          >
            <Delete className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => appendDigit('0')}
            className="h-14 rounded-xl bg-[#191215] hover:bg-[#26181C] active:scale-[0.97] border border-[#2A1F22] text-xl font-semibold font-mono tabular-nums text-[#F5F0F1] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]"
          >
            0
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            aria-label="Confirmar código"
            className="h-14 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] active:scale-[0.97] text-white flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FCA5A5]"
          >
            <CornerDownLeft className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
