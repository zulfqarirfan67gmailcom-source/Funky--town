import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Loader2,
  MapPin,
  Mountain,
  Orbit,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  CelestialBody,
  CelestialBodyId,
  ExploreDestination,
  Language,
  PlaceResult,
  PlanetLandmark,
  SavedPlace,
} from '../types/map';
import { getTranslations } from '../data/i18n';
import { EXPLORE_DESTINATIONS } from '../data/destinations';
import { CELESTIAL_BODIES } from '../data/celestialBodies';
import { formatCoordsShort, searchPlaces } from '../lib/geocoding';

interface SearchPanelProps {
  lang: Language;
  activeBody: CelestialBodyId;
  savedPlaces: SavedPlace[];
  recentPlaces: PlaceResult[];
  onSelectPlace: (place: PlaceResult) => void;
  onSelectDestination: (dest: ExploreDestination) => void;
  onSelectBody: (id: CelestialBodyId) => void;
  onSelectLandmark: (landmark: PlanetLandmark) => void;
  onRemoveSaved: (id: string) => void;
  onClearRecent: () => void;
  onResetWorld: () => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
}

type DrawerTab = 'planets' | 'explore' | 'saved' | 'recent';

export function SearchPanel({
  lang,
  activeBody,
  savedPlaces,
  recentPlaces,
  onSelectPlace,
  onSelectDestination,
  onSelectBody,
  onSelectLandmark,
  onRemoveSaved,
  onClearRecent,
  onResetWorld,
  searchInputRef,
}: SearchPanelProps) {
  const t = getTranslations(lang);
  const isRtl = lang === 'ur';

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<DrawerTab>('planets');
  const [destFilter, setDestFilter] = useState<'all' | 'landmark' | 'city' | 'mountain'>('all');

  const panelRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Instant local matches for Solar System planets, Moon, and planetary landmarks
  const solarMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return { bodies: [] as CelestialBody[], landmarks: [] as PlanetLandmark[] };

    const bodies = CELESTIAL_BODIES.filter(
      (b) =>
        b.nameEn.toLowerCase().includes(q) ||
        b.nameUr.includes(q) ||
        b.subtitleEn.toLowerCase().includes(q) ||
        b.subtitleUr.includes(q)
    );

    const landmarks: PlanetLandmark[] = [];
    for (const b of CELESTIAL_BODIES) {
      for (const lm of b.landmarks) {
        if (
          lm.nameEn.toLowerCase().includes(q) ||
          lm.nameUr.includes(q) ||
          lm.typeEn.toLowerCase().includes(q) ||
          lm.typeUr.includes(q)
        ) {
          landmarks.push(lm);
        }
      }
    }
    return { bodies: bodies.slice(0, 5), landmarks: landmarks.slice(0, 5) };
  }, [query]);

  // Debounced live Earth search
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      abortRef.current?.abort();
      setResults([]);
      setLoading(false);
      setError(null);
      return;
    }

    const timer = window.setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setError(null);
      try {
        const items = await searchPlaces(trimmed, lang, controller.signal);
        if (!controller.signal.aborted) {
          setResults(items);
          setDropdownOpen(true);
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError' && !controller.signal.aborted) {
          setResults([]);
          setError(t.searchError);
          setDropdownOpen(true);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
    };
  }, [query, lang, t.searchError]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleChoosePlace = (place: PlaceResult) => {
    setQuery(place.name);
    setDropdownOpen(false);
    setDrawerOpen(false);
    onSelectPlace(place);
  };

  const handleChooseBody = (body: CelestialBody) => {
    setQuery(lang === 'ur' ? body.nameUr : body.nameEn);
    setDropdownOpen(false);
    setDrawerOpen(false);
    onSelectBody(body.id);
  };

  const handleChooseLandmark = (lm: PlanetLandmark) => {
    setQuery(lang === 'ur' ? lm.nameUr : lm.nameEn);
    setDropdownOpen(false);
    setDrawerOpen(false);
    onSelectLandmark(lm);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (solarMatches.bodies.length > 0) {
        handleChooseBody(solarMatches.bodies[0]);
      } else if (solarMatches.landmarks.length > 0) {
        handleChooseLandmark(solarMatches.landmarks[0]);
      } else if (results.length > 0) {
        handleChoosePlace(results[0]);
      }
    } else if (e.key === 'Escape') {
      setDropdownOpen(false);
      searchInputRef.current?.blur();
    }
  };

  const filteredDestinations =
    destFilter === 'all'
      ? EXPLORE_DESTINATIONS
      : EXPLORE_DESTINATIONS.filter((d) => d.category === destFilter);

  const hasSolarMatches =
    solarMatches.bodies.length > 0 || solarMatches.landmarks.length > 0;

  return (
    <div
      ref={panelRef}
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed left-3 right-3 top-3 z-20 flex flex-col gap-2 sm:left-4 sm:right-auto sm:top-4 sm:w-[400px]"
    >
      {/* Brand + Search input row */}
      <div className="flex items-center gap-2 rounded-2xl border border-white/12 bg-[#060c1a]/92 px-3 py-2 shadow-2xl">
        <button
          type="button"
          onClick={onResetWorld}
          title={t.worldView}
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-sky-500/20 px-3 text-base font-bold tracking-tight text-white transition-colors hover:bg-sky-500/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <span className="font-semibold text-sky-300">1ps</span>
        </button>

        <div className="h-5 w-px shrink-0 bg-white/12" aria-hidden="true" />

        <div className="relative flex min-w-0 flex-1 items-center gap-2">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (e.target.value.trim()) setDropdownOpen(true);
            }}
            onFocus={() => {
              if (query.trim()) setDropdownOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
            className="w-full min-w-0 bg-transparent text-sm text-white placeholder-slate-400 focus:outline-none"
          />
          {loading && (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-400" />
          )}
          {query && !loading && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                setError(null);
                setDropdownOpen(false);
                searchInputRef.current?.focus();
              }}
              aria-label={t.clearSearch}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setDrawerOpen((prev) => !prev);
            setDropdownOpen(false);
          }}
          aria-expanded={drawerOpen}
          aria-label={t.openExplorer}
          title={t.openExplorer}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
            drawerOpen
              ? 'bg-white/15 text-sky-300'
              : 'text-slate-300 hover:bg-white/10 hover:text-white'
          }`}
        >
          {drawerOpen ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Live Search Results Dropdown (Planets + Landmarks + Earth) */}
      {dropdownOpen && query.trim().length > 0 && (
        <div className="custom-scroll max-h-[360px] overflow-y-auto rounded-2xl border border-white/12 bg-[#060c1a]/96 p-1.5 shadow-2xl">
          {hasSolarMatches && (
            <div className="mb-1 border-b border-white/10 pb-1.5">
              <div className="px-3 py-1 text-[11px] font-medium text-slate-400">
                {t.solarSystemResults}
              </div>
              {solarMatches.bodies.map((b) => (
                <button
                  key={`body-${b.id}`}
                  type="button"
                  onClick={() => handleChooseBody(b)}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-start transition-colors hover:bg-sky-500/18"
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full"
                    style={{
                      background: `radial-gradient(circle at 35% 32%, #ffffffaa 0%, ${b.swatch} 55%, #0f172a 100%)`,
                    }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-white">
                      {lang === 'ur' ? b.nameUr : b.nameEn}
                    </div>
                    <div className="truncate text-xs text-slate-400">
                      {lang === 'ur' ? b.subtitleUr : b.subtitleEn}
                    </div>
                  </div>
                </button>
              ))}
              {solarMatches.landmarks.map((lm) => {
                const parent = CELESTIAL_BODIES.find((b) => b.id === lm.bodyId);
                return (
                  <button
                    key={`lm-${lm.id}`}
                    type="button"
                    onClick={() => handleChooseLandmark(lm)}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-start transition-colors hover:bg-sky-500/18"
                  >
                    <Orbit className="h-4 w-4 shrink-0 text-amber-300" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-white">
                        {lang === 'ur' ? lm.nameUr : lm.nameEn}
                      </div>
                      <div className="truncate text-xs text-slate-400">
                        {parent ? (lang === 'ur' ? parent.nameUr : parent.nameEn) : ''} ·{' '}
                        {lang === 'ur' ? lm.typeUr : lm.typeEn}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {loading && results.length === 0 && (
            <div className="flex items-center gap-2.5 px-3 py-3 text-sm text-slate-300">
              <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
              <span>{t.searching}</span>
            </div>
          )}

          {!loading && error && !hasSolarMatches && (
            <div className="px-3 py-3 text-sm text-amber-300">{error}</div>
          )}

          {!loading && !error && results.length === 0 && !hasSolarMatches && (
            <div className="px-3 py-4 text-sm text-slate-400">{t.noResults}</div>
          )}

          {results.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleChoosePlace(item)}
              className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-start text-slate-200 transition-colors hover:bg-white/8"
            >
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-white">
                  {item.name}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 truncate text-xs text-slate-400">
                  {item.shortAddress && (
                    <span className="truncate">{item.shortAddress}</span>
                  )}
                  {item.shortAddress && item.type && (
                    <span aria-hidden="true">·</span>
                  )}
                  {item.type && (
                    <span className="capitalize text-slate-500">{item.type}</span>
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Collapsible Planets / Explore / Saved / Recent Drawer */}
      {drawerOpen && !dropdownOpen && (
        <div className="flex max-h-[58vh] flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#060c1a]/95 shadow-2xl">
          <div className="flex items-center gap-1 border-b border-white/10 p-2">
            <button
              type="button"
              onClick={() => setActiveTab('planets')}
              className={`flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === 'planets'
                  ? 'bg-sky-500/22 text-sky-200'
                  : 'text-slate-400 hover:bg-white/6 hover:text-white'
              }`}
            >
              <Orbit className="h-3.5 w-3.5" />
              <span>{t.planetsTab}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('explore')}
              className={`flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === 'explore'
                  ? 'bg-sky-500/22 text-sky-200'
                  : 'text-slate-400 hover:bg-white/6 hover:text-white'
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              <span>{t.explore}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('saved')}
              className={`flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === 'saved'
                  ? 'bg-sky-500/22 text-sky-200'
                  : 'text-slate-400 hover:bg-white/6 hover:text-white'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span>{t.saved}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('recent')}
              className={`flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === 'recent'
                  ? 'bg-sky-500/22 text-sky-200'
                  : 'text-slate-400 hover:bg-white/6 hover:text-white'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>{t.recent}</span>
            </button>
          </div>

          <div className="custom-scroll flex-1 overflow-y-auto p-2">
            {activeTab === 'planets' && (
              <div className="grid grid-cols-1 gap-1">
                {CELESTIAL_BODIES.map((b) => {
                  const active = b.id === activeBody;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => handleChooseBody(b)}
                      className={`flex items-center gap-3 rounded-xl px-3 py-2 text-start transition-colors ${
                        active ? 'bg-sky-500/20 text-white' : 'hover:bg-white/8'
                      }`}
                    >
                      <span
                        className="h-5 w-5 shrink-0 rounded-full"
                        style={{
                          background: `radial-gradient(circle at 35% 32%, #ffffffbb 0%, ${b.swatch} 55%, #0f172a 100%)`,
                        }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-white">
                          {lang === 'ur' ? b.nameUr : b.nameEn}
                        </div>
                        <div className="truncate text-xs text-slate-400">
                          {lang === 'ur' ? b.subtitleUr : b.subtitleEn} ·{' '}
                          <span className="font-mono-data">
                            {b.diameterKm.toLocaleString()} km
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {activeTab === 'explore' && (
              <>
                <div className="mb-2 flex items-center gap-1 px-1">
                  {(
                    [
                      ['all', t.all],
                      ['landmark', t.landmarks],
                      ['city', t.cities],
                      ['mountain', t.mountains],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setDestFilter(key)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                        destFilter === key
                          ? 'bg-white/15 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-1">
                  {filteredDestinations.map((dest) => (
                    <button
                      key={dest.id}
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        onSelectDestination(dest);
                      }}
                      className="flex items-center gap-3 rounded-xl px-3 py-2 text-start transition-colors hover:bg-white/8"
                    >
                      {dest.category === 'mountain' ? (
                        <Mountain className="h-4 w-4 shrink-0 text-amber-300" />
                      ) : (
                        <MapPin className="h-4 w-4 shrink-0 text-sky-300" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-white">
                          {lang === 'ur' ? dest.nameUr : dest.nameEn}
                        </div>
                        <div className="truncate text-xs text-slate-400">
                          {lang === 'ur' ? dest.regionUr : dest.regionEn}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {activeTab === 'saved' && (
              <>
                {savedPlaces.length === 0 ? (
                  <div className="px-4 py-8 text-center">
                    <Bookmark className="mx-auto mb-2 h-6 w-6 text-slate-500" />
                    <div className="text-sm font-medium text-slate-200">
                      {t.noSaved}
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      {t.noSavedHint}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1">
                    {savedPlaces.map((place) => (
                      <div
                        key={place.id}
                        className="flex items-center gap-2 rounded-xl px-2 py-1.5 transition-colors hover:bg-white/8"
                      >
                        <button
                          type="button"
                          onClick={() => handleChoosePlace(place)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-start"
                        >
                          <Bookmark className="h-4 w-4 shrink-0 fill-sky-400 text-sky-400" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium text-white">
                              {place.name}
                            </div>
                            <div className="truncate text-xs text-slate-400">
                              {place.shortAddress || formatCoordsShort(place.lat, place.lng)}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveSaved(place.id)}
                          aria-label={t.close}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {activeTab === 'recent' && (
              <>
                {recentPlaces.length === 0 ? (
                  <div className="px-4 py-8 text-center text-sm text-slate-400">
                    {t.noResults}
                  </div>
                ) : (
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-end px-2 pb-1">
                      <button
                        type="button"
                        onClick={onClearRecent}
                        className="text-xs text-slate-400 transition-colors hover:text-white"
                      >
                        {t.clearRecent}
                      </button>
                    </div>
                    {recentPlaces.map((place) => (
                      <button
                        key={`${place.id}-${place.timestamp ?? 0}`}
                        type="button"
                        onClick={() => handleChoosePlace(place)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-start transition-colors hover:bg-white/8"
                      >
                        <Clock className="h-4 w-4 shrink-0 text-slate-400" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-white">
                            {place.name}
                          </div>
                          <div className="truncate text-xs text-slate-400">
                            {place.shortAddress || formatCoordsShort(place.lat, place.lng)}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
