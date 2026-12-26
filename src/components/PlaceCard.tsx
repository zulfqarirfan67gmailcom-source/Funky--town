import { useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Loader2,
  Ruler,
  X,
  ZoomIn,
} from 'lucide-react';
import { Language, PlaceResult, ViewMode } from '../types/map';
import { getTranslations } from '../data/i18n';
import {
  formatCoordsShort,
  formatDistance,
  haversineDistanceKm,
} from '../lib/geocoding';

interface PlaceCardProps {
  place: PlaceResult;
  loading: boolean;
  isSaved: boolean;
  lang: Language;
  viewMode: ViewMode;
  userLocation: { lat: number; lng: number } | null;
  onToggleSave: (place: PlaceResult) => void;
  onZoomCloser: (place: PlaceResult) => void;
  onMeasureFrom: (place: PlaceResult) => void;
  onClose: () => void;
}

export function PlaceCard({
  place,
  loading,
  isSaved,
  lang,
  viewMode,
  userLocation,
  onToggleSave,
  onZoomCloser,
  onMeasureFrom,
  onClose,
}: PlaceCardProps) {
  const t = getTranslations(lang);
  const isRtl = lang === 'ur';
  const [copied, setCopied] = useState(false);

  const isEarth = !place.bodyId || place.bodyId === 'earth';
  const coordsText = `${place.lat.toFixed(5)}, ${place.lng.toFixed(5)}`;
  const distanceKm =
    isEarth && userLocation
      ? haversineDistanceKm(userLocation.lat, userLocation.lng, place.lat, place.lng)
      : null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(coordsText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in some iframe contexts
    }
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed bottom-[134px] left-3 right-3 z-20 rounded-2xl border border-white/12 bg-[#060c1a]/95 p-4 shadow-2xl sm:bottom-[88px] sm:left-4 sm:right-auto sm:w-[360px]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-slate-300">
              <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
              <span>{t.loadingPoint}</span>
            </div>
          ) : (
            <>
              <h2 className="truncate text-base font-semibold text-white">
                {place.name}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-400">
                {place.shortAddress && <span>{place.shortAddress}</span>}
                {place.shortAddress && place.type && (
                  <span aria-hidden="true">·</span>
                )}
                {place.type && (
                  <span className="capitalize text-slate-500">{place.type}</span>
                )}
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={t.close}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Planetary fact when viewing Moon/planets */}
      {place.fact && (
        <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
          {place.fact}
        </p>
      )}

      {/* Unboxed coordinates + distance metadata */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs">
        <span className="font-mono-data text-slate-300" dir="ltr">
          {formatCoordsShort(place.lat, place.lng)}
        </span>
        {distanceKm !== null && (
          <span className="text-slate-400">
            {formatDistance(distanceKm, t)} · {t.distanceFromYou}
          </span>
        )}
      </div>

      {/* Functional action row */}
      <div className={`mt-3 grid gap-1.5 ${isEarth ? 'grid-cols-4' : 'grid-cols-3'}`}>
        <button
          type="button"
          onClick={() => onZoomCloser(place)}
          className="flex flex-col items-center justify-center gap-1 rounded-xl bg-sky-500/18 px-2 py-2 text-[11px] font-medium text-sky-200 transition-colors hover:bg-sky-500/28 whitespace-nowrap"
        >
          <ZoomIn className="h-4 w-4" />
          <span>{viewMode === '3d' ? t.viewIn3d : t.zoomCloser}</span>
        </button>

        <button
          type="button"
          onClick={() => onToggleSave(place)}
          className={`flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
            isSaved
              ? 'bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
              : 'bg-white/8 text-slate-200 hover:bg-white/14'
          }`}
        >
          <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-amber-300' : ''}`} />
          <span>{isSaved ? t.savedPlace : t.savePlace}</span>
        </button>

        {isEarth && (
          <button
            type="button"
            onClick={() => onMeasureFrom(place)}
            className="flex flex-col items-center justify-center gap-1 rounded-xl bg-white/8 px-2 py-2 text-[11px] font-medium text-slate-200 transition-colors hover:bg-white/14 whitespace-nowrap"
          >
            <Ruler className="h-4 w-4" />
            <span>{t.measureFromHere}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleCopy}
          className="flex flex-col items-center justify-center gap-1 rounded-xl bg-white/8 px-2 py-2 text-[11px] font-medium text-slate-200 transition-colors hover:bg-white/14 whitespace-nowrap"
        >
          {copied ? (
            <Check className="h-4 w-4 text-emerald-300" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
          <span>{copied ? t.copied : t.copyCoords}</span>
        </button>
      </div>
    </div>
  );
}
