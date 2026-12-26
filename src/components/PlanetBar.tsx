import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { CelestialBodyId, Language } from '../types/map';
import { CELESTIAL_BODIES } from '../data/celestialBodies';
import { getTranslations } from '../data/i18n';

interface PlanetBarProps {
  activeBody: CelestialBodyId;
  lang: Language;
  onSelectBody: (id: CelestialBodyId) => void;
}

export function PlanetBar({ activeBody, lang, onSelectBody }: PlanetBarProps) {
  const t = getTranslations(lang);
  const [open, setOpen] = useState(true);

  return (
    <div
      dir={lang === 'ur' ? 'rtl' : 'ltr'}
      className="fixed bottom-3 left-1/2 z-20 flex max-w-[94vw] -translate-x-1/2 flex-col items-center sm:bottom-4"
    >
      {/* Compact collapse toggle tab */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="mb-1 inline-flex items-center gap-1 rounded-t-lg border border-b-0 border-white/12 bg-[#070d1c]/90 px-3 py-0.5 text-[10px] font-medium text-slate-300 transition-colors hover:text-white"
      >
        <span>{open ? t.hideWorlds : t.showWorlds}</span>
        {open ? (
          <ChevronDown className="h-3 w-3" />
        ) : (
          <ChevronUp className="h-3 w-3" />
        )}
      </button>

      {open && (
        <div className="custom-scroll flex max-w-[92vw] items-center gap-1 overflow-x-auto rounded-2xl border border-white/12 bg-[#070d1c]/92 p-1.5 shadow-2xl">
          {CELESTIAL_BODIES.map((body) => {
            const active = body.id === activeBody;
            return (
              <button
                key={body.id}
                type="button"
                onClick={() => onSelectBody(body.id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-sky-500/25 text-white ring-1 ring-sky-400/50'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                <span className="relative flex h-4 w-4 shrink-0 items-center justify-center" aria-hidden="true">
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{
                      background: `radial-gradient(circle at 35% 32%, #ffffffaa 0%, ${body.swatch} 55%, #0f172a 100%)`,
                    }}
                  />
                  {body.hasRings && (
                    <span
                      className="pointer-events-none absolute h-[3px] w-4 -rotate-12 rounded-full border border-amber-200/75"
                    />
                  )}
                </span>
                <span>{lang === 'ur' ? body.nameUr : body.nameEn}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
