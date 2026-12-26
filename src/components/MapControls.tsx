import {
  Box,
  Compass,
  Globe,
  Grid,
  LocateFixed,
  Map as MapIcon,
  Minus,
  Moon,
  Mountain,
  Plus,
  RefreshCw,
  Ruler,
  Satellite,
  Tag,
  Undo2,
  X,
} from 'lucide-react';
import {
  BaseLayerId,
  CelestialBody,
  Language,
  MeasurePoint,
  ViewMode,
} from '../types/map';
import { getTranslations } from '../data/i18n';
import { formatCoordsShort, formatDistance } from '../lib/geocoding';

interface MapControlsProps {
  activeBody: CelestialBody;
  viewMode: ViewMode;
  baseLayer: BaseLayerId;
  showLabels: boolean;
  showGrid: boolean;
  terrainEnabled: boolean;
  autoSpin: boolean;
  measureMode: boolean;
  measurePoints: MeasurePoint[];
  measureTotalKm: number;
  lang: Language;
  locating: boolean;
  readoutCoords: { lat: number; lng: number };
  zoomLevel: number;
  pitchLevel: number;
  onChangeViewMode: (mode: ViewMode) => void;
  onChangeLayer: (layer: BaseLayerId) => void;
  onToggleLabels: () => void;
  onToggleGrid: () => void;
  onToggleTerrain: () => void;
  onToggleSpin: () => void;
  onToggleMeasure: () => void;
  onUndoMeasure: () => void;
  onClearMeasure: () => void;
  onToggleLang: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onToggleTilt: () => void;
  onResetNorth: () => void;
  onLocateUser: () => void;
}

export function MapControls({
  activeBody,
  viewMode,
  baseLayer,
  showLabels,
  showGrid,
  terrainEnabled,
  autoSpin,
  measureMode,
  measurePoints,
  measureTotalKm,
  lang,
  locating,
  readoutCoords,
  zoomLevel,
  pitchLevel,
  onChangeViewMode,
  onChangeLayer,
  onToggleLabels,
  onToggleGrid,
  onToggleTerrain,
  onToggleSpin,
  onToggleMeasure,
  onUndoMeasure,
  onClearMeasure,
  onToggleLang,
  onZoomIn,
  onZoomOut,
  onToggleTilt,
  onResetNorth,
  onLocateUser,
}: MapControlsProps) {
  const t = getTranslations(lang);
  const isRtl = lang === 'ur';
  const isEarth = activeBody.id === 'earth';

  const layerItems: { id: BaseLayerId; label: string; Icon: typeof Satellite }[] = [
    { id: 'satellite', label: t.satellite, Icon: Satellite },
    { id: 'street', label: t.street, Icon: MapIcon },
    { id: 'terrain', label: t.terrain, Icon: Mountain },
    { id: 'dark', label: t.dark, Icon: Moon },
  ];

  return (
    <>
      {/* Top-right: 3D Globe / 2D Map segmented control + Language switch */}
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className="fixed right-3 top-[68px] z-20 flex items-center gap-2 sm:right-4 sm:top-4"
      >
        <div
          role="group"
          aria-label="View projection"
          className="flex items-center rounded-xl border border-white/12 bg-[#060c1a]/92 p-1 shadow-2xl"
        >
          <button
            type="button"
            onClick={() => onChangeViewMode('3d')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              viewMode === '3d'
                ? 'bg-sky-500 text-white shadow-sm'
                : 'text-slate-300 hover:bg-white/8 hover:text-white'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{t.mode3d}</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode('2d')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              viewMode === '2d'
                ? 'bg-sky-500 text-white shadow-sm'
                : 'text-slate-300 hover:bg-white/8 hover:text-white'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            <span>{t.mode2d}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleLang}
          aria-label="Switch language"
          className="flex h-[38px] items-center rounded-xl border border-white/12 bg-[#060c1a]/92 px-3 text-xs font-semibold text-slate-200 shadow-2xl transition-colors hover:bg-slate-900 hover:text-white whitespace-nowrap"
        >
          {lang === 'ur' ? 'EN' : 'اردو'}
        </button>
      </div>

      {/* Planet Name & Concise Scientific Summary (when viewing Moon or another planet) */}
      {!isEarth && (
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          className="pointer-events-none fixed left-3 top-[68px] z-10 max-w-[300px] sm:left-4 sm:top-[76px]"
        >
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-semibold text-white drop-shadow">
              {lang === 'ur' ? activeBody.nameUr : activeBody.nameEn}
            </h1>
            <span className="text-xs text-slate-400">
              {lang === 'ur' ? activeBody.subtitleUr : activeBody.subtitleEn}
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-300/90 font-mono-data">
            <span>
              {t.diameter}: {activeBody.diameterKm.toLocaleString()} km
            </span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span>
              {lang === 'ur' ? activeBody.dayLengthUr : activeBody.dayLengthEn}
            </span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span>
              {lang === 'ur' ? activeBody.temperatureUr : activeBody.temperatureEn}
            </span>
          </div>
        </div>
      )}

      {/* Active Measure Distance Bar (Earth only) */}
      {isEarth && measureMode && (
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          className="fixed left-1/2 top-[118px] z-20 flex w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-sky-400/35 bg-[#060c1a]/95 px-4 py-2.5 shadow-2xl sm:top-4"
        >
          <div className="min-w-0 flex-1">
            {measurePoints.length < 2 ? (
              <div className="truncate text-xs font-medium text-sky-200">
                {t.measureActiveHint}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-x-2 text-xs">
                <span className="font-semibold text-white">
                  {formatDistance(measureTotalKm, t)}
                </span>
                <span className="text-slate-400" aria-hidden="true">
                  ·
                </span>
                <span className="text-slate-400">
                  {measurePoints.length} {t.measurePoints}
                </span>
              </div>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {measurePoints.length > 0 && (
              <button
                type="button"
                onClick={onUndoMeasure}
                title={t.measureUndo}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClearMeasure}
              className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 whitespace-nowrap"
            >
              {t.measureClear}
            </button>
            <button
              type="button"
              onClick={onToggleMeasure}
              aria-label={t.close}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Bottom-left: Layer switcher (Earth) OR Name/Grid toggles (Planets) + coordinates */}
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className="fixed bottom-[76px] left-3 z-20 flex flex-col gap-1.5 sm:bottom-4 sm:left-4"
      >
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/12 bg-[#060c1a]/92 p-1 shadow-2xl">
          {isEarth ? (
            <>
              {layerItems.map(({ id, label, Icon }) => {
                const active = baseLayer === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChangeLayer(id)}
                    className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-white/18 text-white'
                        : 'text-slate-300 hover:bg-white/8 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden lg:inline">{label}</span>
                  </button>
                );
              })}

              <div className="mx-0.5 h-4 w-px bg-white/15" aria-hidden="true" />
              <button
                type="button"
                onClick={onToggleLabels}
                title={t.labels}
                className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  showLabels
                    ? 'bg-sky-500/25 text-sky-200'
                    : 'text-slate-400 hover:bg-white/8 hover:text-white'
                }`}
              >
                <Tag className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">{t.labels}</span>
              </button>

              {viewMode === '3d' && (
                <>
                  <div className="mx-0.5 h-4 w-px bg-white/15" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={onToggleTerrain}
                    title={t.terrainElevation}
                    className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      terrainEnabled
                        ? 'bg-emerald-500/22 text-emerald-200'
                        : 'text-slate-400 hover:bg-white/8 hover:text-white'
                    }`}
                  >
                    <Box className="h-3.5 w-3.5" />
                    <span className="hidden xl:inline">{t.terrainElevation}</span>
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onToggleLabels}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  showLabels
                    ? 'bg-sky-500/25 text-sky-200'
                    : 'text-slate-400 hover:bg-white/8 hover:text-white'
                }`}
              >
                <Tag className="h-3.5 w-3.5" />
                <span>{t.planetLandmarks}</span>
              </button>
              <button
                type="button"
                onClick={onToggleGrid}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  showGrid
                    ? 'bg-sky-500/25 text-sky-200'
                    : 'text-slate-400 hover:bg-white/8 hover:text-white'
                }`}
              >
                <Grid className="h-3.5 w-3.5" />
                <span>{t.graticuleGrid}</span>
              </button>
            </>
          )}
        </div>

        {/* Quiet unboxed coordinates */}
        <div
          dir="ltr"
          className="hidden items-center gap-2 px-1.5 text-[11px] text-slate-300/85 drop-shadow sm:flex font-mono-data"
        >
          <span>{formatCoordsShort(readoutCoords.lat, readoutCoords.lng)}</span>
          {isEarth && (
            <>
              <span aria-hidden="true" className="text-slate-500">
                ·
              </span>
              <span>Z {zoomLevel.toFixed(1)}</span>
              {viewMode === '3d' && (
                <>
                  <span aria-hidden="true" className="text-slate-500">
                    ·
                  </span>
                  <span>{Math.round(pitchLevel)}°</span>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* Bottom-right: Vertical map tool stack */}
      <div className="fixed bottom-[76px] right-3 z-20 flex flex-col gap-1.5 sm:bottom-4 sm:right-4">
        <div className="flex flex-col overflow-hidden rounded-xl border border-white/12 bg-[#060c1a]/92 shadow-2xl">
          <button
            type="button"
            onClick={onZoomIn}
            aria-label={t.zoomIn}
            title={t.zoomIn}
            className="flex h-10 w-10 items-center justify-center text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Plus className="h-4 w-4" />
          </button>
          <div className="h-px bg-white/10" aria-hidden="true" />
          <button
            type="button"
            onClick={onZoomOut}
            aria-label={t.zoomOut}
            title={t.zoomOut}
            className="flex h-10 w-10 items-center justify-center text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col overflow-hidden rounded-xl border border-white/12 bg-[#060c1a]/92 shadow-2xl">
          {isEarth && viewMode === '3d' && (
            <>
              <button
                type="button"
                onClick={onToggleTilt}
                aria-label={pitchLevel > 15 ? t.flatView : t.tiltView}
                title={pitchLevel > 15 ? t.flatView : t.tiltView}
                className={`flex h-10 w-10 items-center justify-center text-xs font-bold transition-colors ${
                  pitchLevel > 15
                    ? 'bg-sky-500/25 text-sky-300'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                {pitchLevel > 15 ? '2D' : '3D'}
              </button>
              <div className="h-px bg-white/10" aria-hidden="true" />
            </>
          )}

          <button
            type="button"
            onClick={onResetNorth}
            aria-label={isEarth ? t.resetNorth : t.resetView}
            title={isEarth ? t.resetNorth : t.resetView}
            className="flex h-10 w-10 items-center justify-center text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Compass className="h-4 w-4" />
          </button>

          {isEarth && (
            <>
              <div className="h-px bg-white/10" aria-hidden="true" />
              <button
                type="button"
                onClick={onLocateUser}
                disabled={locating}
                aria-label={t.myLocation}
                title={t.myLocation}
                className={`flex h-10 w-10 items-center justify-center transition-colors ${
                  locating
                    ? 'text-emerald-300'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <LocateFixed className="h-4 w-4" />
              </button>
            </>
          )}

          {viewMode === '3d' && (
            <>
              <div className="h-px bg-white/10" aria-hidden="true" />
              <button
                type="button"
                onClick={onToggleSpin}
                aria-label={t.autoSpin}
                title={t.autoSpin}
                className={`flex h-10 w-10 items-center justify-center transition-colors ${
                  autoSpin
                    ? 'bg-sky-500/25 text-sky-300'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </>
          )}

          {isEarth && (
            <>
              <div className="h-px bg-white/10" aria-hidden="true" />
              <button
                type="button"
                onClick={onToggleMeasure}
                aria-label={t.measure}
                title={t.measure}
                className={`flex h-10 w-10 items-center justify-center transition-colors ${
                  measureMode
                    ? 'bg-sky-500 text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Ruler className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>
    </>
  );
}
