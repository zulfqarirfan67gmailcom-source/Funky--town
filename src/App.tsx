import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BaseLayerId,
  CelestialBodyId,
  ExploreDestination,
  Language,
  MapCameraState,
  MeasurePoint,
  PlaceResult,
  PlanetLandmark,
  SavedPlace,
  ViewMode,
} from './types/map';
import { getTranslations } from './data/i18n';
import { getCelestialBody } from './data/celestialBodies';
import {
  formatCoordsShort,
  haversineDistanceKm,
  reverseGeocode,
} from './lib/geocoding';
import { Starfield } from './components/Starfield';
import { GlobeMap, GlobeMapHandle } from './components/GlobeMap';
import { PlanetViewer, PlanetViewerHandle } from './components/PlanetViewer';
import { PlanetBar } from './components/PlanetBar';
import { SearchPanel } from './components/SearchPanel';
import { MapControls } from './components/MapControls';
import { PlaceCard } from './components/PlaceCard';

const STORAGE_SAVED = 'oneps_saved_places_v1';
const STORAGE_RECENT = 'oneps_recent_places_v1';
const STORAGE_LANG = 'oneps_lang_v1';

const DEFAULT_CAMERA: MapCameraState = {
  lat: 26.5,
  lng: 62.0,
  zoom: 2.05,
  pitch: 0,
  bearing: 0,
};

function readInitialHash(): { camera: MapCameraState; mode: ViewMode } | null {
  try {
    const raw = window.location.hash.replace(/^#/, '');
    if (!raw) return null;
    const parts = raw.split(',');
    if (parts.length < 3) return null;
    const lat = parseFloat(parts[0]);
    const lng = parseFloat(parts[1]);
    const zoom = parseFloat(parts[2]);
    const mode: ViewMode = parts[3] === '2d' ? '2d' : '3d';
    if (![lat, lng, zoom].every(Number.isFinite)) return null;
    return {
      camera: {
        lat: Math.max(-85, Math.min(85, lat)),
        lng: Math.max(-180, Math.min(180, lng)),
        zoom: Math.max(1, Math.min(19, zoom)),
        pitch: 0,
        bearing: 0,
      },
      mode,
    };
  } catch {
    return null;
  }
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const initialHash = useMemo(() => readInitialHash(), []);

  const [activeBodyId, setActiveBodyId] = useState<CelestialBodyId>('earth');
  const [viewMode, setViewMode] = useState<ViewMode>(initialHash?.mode ?? '3d');
  const [baseLayer, setBaseLayer] = useState<BaseLayerId>('satellite');
  const [showLabels, setShowLabels] = useState(true);
  const [showGrid, setShowGrid] = useState(false);
  const [terrainEnabled, setTerrainEnabled] = useState(true);
  const [lang, setLang] = useState<Language>(() => {
    const stored = loadJson<string>(STORAGE_LANG, 'ur');
    return stored === 'en' ? 'en' : 'ur';
  });

  const [autoSpin, setAutoSpin] = useState<boolean>(() => !initialHash);
  const [camera, setCamera] = useState<MapCameraState>(
    initialHash?.camera ?? DEFAULT_CAMERA
  );
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );

  const [selectedPlace, setSelectedPlace] = useState<PlaceResult | null>(null);
  const [loadingPlace, setLoadingPlace] = useState(false);

  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>(() =>
    loadJson<SavedPlace[]>(STORAGE_SAVED, [])
  );
  const [recentPlaces, setRecentPlaces] = useState<PlaceResult[]>(() =>
    loadJson<PlaceResult[]>(STORAGE_RECENT, [])
  );

  const [measureMode, setMeasureMode] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<MeasurePoint[]>([]);

  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [locating, setLocating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const mapRef = useRef<GlobeMapHandle | null>(null);
  const planetRef = useRef<PlanetViewerHandle | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const reverseAbortRef = useRef<AbortController | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const activeBody = useMemo(() => getCelestialBody(activeBodyId), [activeBodyId]);
  const isEarth = activeBodyId === 'earth';
  const t = getTranslations(lang);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SAVED, JSON.stringify(savedPlaces));
    } catch {
      // Ignore storage limits
    }
  }, [savedPlaces]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_RECENT, JSON.stringify(recentPlaces));
    } catch {
      // Ignore storage limits
    }
  }, [recentPlaces]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LANG, JSON.stringify(lang));
      document.documentElement.lang = lang;
    } catch {
      // Ignore
    }
  }, [lang]);

  useEffect(() => {
    if (!isEarth) return;
    const hash = `#${camera.lat.toFixed(4)},${camera.lng.toFixed(
      4
    )},${camera.zoom.toFixed(2)},${viewMode}`;
    if (window.location.hash !== hash) {
      window.history.replaceState(null, '', hash);
    }
  }, [isEarth, camera.lat, camera.lng, camera.zoom, viewMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (e.key === '/' && !inInput) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape' && !inInput) {
        if (measureMode) {
          setMeasureMode(false);
          setMeasurePoints([]);
        } else if (selectedPlace) {
          setSelectedPlace(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [measureMode, selectedPlace]);

  const addRecent = useCallback((place: PlaceResult) => {
    setRecentPlaces((prev) => {
      const filtered = prev.filter((p) => p.id !== place.id);
      return [{ ...place, timestamp: Date.now() }, ...filtered].slice(0, 12);
    });
  }, []);

  const handleSelectBody = useCallback((id: CelestialBodyId) => {
    setActiveBodyId(id);
    setSelectedPlace(null);
    setMeasureMode(false);
    setMeasurePoints([]);
    setCursorCoords(null);
    setAutoSpin(id !== 'earth');
  }, []);

  const handleSelectLandmark = useCallback(
    (lm: PlanetLandmark) => {
      const parent = getCelestialBody(lm.bodyId);
      setActiveBodyId(lm.bodyId);
      setAutoSpin(false);
      setMeasureMode(false);
      setLoadingPlace(false);

      const place: PlaceResult = {
        id: lm.id,
        bodyId: lm.bodyId,
        name: lang === 'ur' ? lm.nameUr : lm.nameEn,
        displayName: `${lang === 'ur' ? lm.nameUr : lm.nameEn} · ${
          lang === 'ur' ? parent.nameUr : parent.nameEn
        }`,
        shortAddress: `${lang === 'ur' ? parent.nameUr : parent.nameEn} · ${
          lang === 'ur' ? lm.typeUr : lm.typeEn
        }`,
        type: lang === 'ur' ? lm.typeUr : lm.typeEn,
        fact: lang === 'ur' ? lm.factUr : lm.factEn,
        lat: lm.lat,
        lng: lm.lng,
        timestamp: Date.now(),
      };

      setSelectedPlace(place);
      addRecent(place);

      window.setTimeout(() => {
        planetRef.current?.focusLatLng(lm.lat, lm.lng);
      }, 60);
    },
    [addRecent, lang]
  );

  const handlePlanetPickPoint = useCallback(
    (lat: number, lng: number) => {
      setAutoSpin(false);
      setLoadingPlace(false);
      const place: PlaceResult = {
        id: `${activeBodyId}-${lat.toFixed(2)}-${lng.toFixed(2)}`,
        bodyId: activeBodyId,
        name: t.surfacePoint,
        displayName: `${lang === 'ur' ? activeBody.nameUr : activeBody.nameEn} · ${formatCoordsShort(lat, lng)}`,
        shortAddress: lang === 'ur' ? activeBody.nameUr : activeBody.nameEn,
        lat,
        lng,
        timestamp: Date.now(),
      };
      setSelectedPlace(place);
    },
    [activeBody, activeBodyId, lang, t.surfacePoint]
  );

  const handleSelectPlace = useCallback(
    (place: PlaceResult) => {
      setAutoSpin(false);
      setMeasureMode(false);
      setLoadingPlace(false);

      if (place.bodyId && place.bodyId !== 'earth') {
        setActiveBodyId(place.bodyId);
        setSelectedPlace(place);
        addRecent(place);
        window.setTimeout(() => {
          planetRef.current?.focusLatLng(place.lat, place.lng);
        }, 60);
        return;
      }

      setActiveBodyId('earth');
      setSelectedPlace(place);
      addRecent(place);

      window.setTimeout(() => {
        mapRef.current?.flyTo({
          lat: place.lat,
          lng: place.lng,
          bbox: place.bbox,
          zoom: place.bbox ? undefined : viewMode === '3d' ? 14.5 : 13.5,
        });
      }, 60);
    },
    [addRecent, viewMode]
  );

  const handleSelectDestination = useCallback(
    (dest: ExploreDestination) => {
      setActiveBodyId('earth');
      setAutoSpin(false);
      setMeasureMode(false);

      const place: PlaceResult = {
        id: `dest-${dest.id}`,
        bodyId: 'earth',
        name: lang === 'ur' ? dest.nameUr : dest.nameEn,
        displayName:
          lang === 'ur'
            ? `${dest.nameUr}, ${dest.regionUr}`
            : `${dest.nameEn}, ${dest.regionEn}`,
        shortAddress: lang === 'ur' ? dest.regionUr : dest.regionEn,
        lat: dest.lat,
        lng: dest.lng,
        category: dest.category,
        type: dest.category,
        timestamp: Date.now(),
      };

      setSelectedPlace(place);
      setLoadingPlace(false);
      addRecent(place);

      window.setTimeout(() => {
        mapRef.current?.flyTo({
          lat: dest.lat,
          lng: dest.lng,
          zoom: dest.zoom,
          pitch: viewMode === '3d' ? dest.pitch : 0,
          bearing: viewMode === '3d' ? dest.bearing : 0,
        });
      }, 60);
    },
    [addRecent, lang, viewMode]
  );

  const handleMapClick = useCallback(
    async (lat: number, lng: number) => {
      setAutoSpin(false);

      if (measureMode) {
        setMeasurePoints((prev) => [
          ...prev,
          { id: `mp-${Date.now()}-${Math.random()}`, lat, lng },
        ]);
        return;
      }

      reverseAbortRef.current?.abort();
      const controller = new AbortController();
      reverseAbortRef.current = controller;

      const tempPlace: PlaceResult = {
        id: `click-${lat.toFixed(5)}-${lng.toFixed(5)}`,
        bodyId: 'earth',
        name: formatCoordsShort(lat, lng),
        displayName: formatCoordsShort(lat, lng),
        shortAddress: '',
        lat,
        lng,
        timestamp: Date.now(),
      };

      setSelectedPlace(tempPlace);
      setLoadingPlace(true);

      try {
        const resolved = await reverseGeocode(lat, lng, lang, controller.signal);
        if (!controller.signal.aborted) {
          setSelectedPlace({ ...resolved, bodyId: 'earth' });
        }
      } catch {
        // Keep coordinate fallback card
      } finally {
        if (!controller.signal.aborted) {
          setLoadingPlace(false);
        }
      }
    },
    [measureMode, lang]
  );

  const handleToggleSave = useCallback((place: PlaceResult) => {
    setSavedPlaces((prev) => {
      const exists = prev.some((p) => p.id === place.id);
      if (exists) {
        return prev.filter((p) => p.id !== place.id);
      }
      return [{ ...place, savedAt: Date.now() }, ...prev];
    });
  }, []);

  const handleLocateUser = useCallback(() => {
    if (!navigator.geolocation) {
      showToast(t.locationError);
      return;
    }
    setActiveBodyId('earth');
    setLocating(true);
    setAutoSpin(false);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserLocation(coords);
        setLocating(false);
        mapRef.current?.flyTo({
          lat: coords.lat,
          lng: coords.lng,
          zoom: 15,
          pitch: viewMode === '3d' ? 50 : 0,
        });
      },
      () => {
        setLocating(false);
        showToast(t.locationError);
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }, [showToast, t.locationError, viewMode]);

  const measureTotalKm = useMemo(() => {
    let total = 0;
    for (let i = 1; i < measurePoints.length; i++) {
      const a = measurePoints[i - 1];
      const b = measurePoints[i];
      total += haversineDistanceKm(a.lat, a.lng, b.lat, b.lng);
    }
    return total;
  }, [measurePoints]);

  const isSelectedSaved = selectedPlace
    ? savedPlaces.some((p) => p.id === selectedPlace.id)
    : false;

  const readoutCoords = cursorCoords ?? (isEarth ? { lat: camera.lat, lng: camera.lng } : { lat: 0, lng: 0 });

  return (
    <main
      data-lang={lang}
      className="space-backdrop relative h-screen w-screen overflow-hidden select-none"
    >
      {/* Twinkling starfield visible behind Earth globe and all planets/Moon */}
      <Starfield visible={viewMode === '3d' && (!isEarth || camera.zoom < 6.5)} />

      {/* Active World Viewport: Earth (MapLibre) OR Moon/Planets (Three.js 3D + Canvas 2D) */}
      <div className="relative z-10 h-full w-full">
        {isEarth ? (
          <GlobeMap
            ref={mapRef}
            viewMode={viewMode}
            baseLayer={baseLayer}
            showLabels={showLabels}
            lang={lang}
            autoSpin={autoSpin}
            terrainEnabled={terrainEnabled}
            measureMode={measureMode}
            measurePoints={measurePoints}
            selectedPlace={selectedPlace}
            userLocation={userLocation}
            initialCamera={camera}
            onMapClick={handleMapClick}
            onCameraChange={setCamera}
            onCursorMove={setCursorCoords}
            onUserInteract={() => setAutoSpin(false)}
          />
        ) : (
          <PlanetViewer
            ref={planetRef}
            body={activeBody}
            viewMode={viewMode}
            lang={lang}
            autoSpin={autoSpin}
            showLabels={showLabels}
            showGrid={showGrid}
            selectedPlace={selectedPlace}
            onSelectLandmark={handleSelectLandmark}
            onPickPoint={handlePlanetPickPoint}
            onUserInteract={() => setAutoSpin(false)}
            onCursorMove={setCursorCoords}
          />
        )}
      </div>

      {/* Floating 1ps Brand + Cross-Solar-System Search + Drawer */}
      <SearchPanel
        lang={lang}
        activeBody={activeBodyId}
        savedPlaces={savedPlaces}
        recentPlaces={recentPlaces}
        onSelectPlace={handleSelectPlace}
        onSelectDestination={handleSelectDestination}
        onSelectBody={handleSelectBody}
        onSelectLandmark={handleSelectLandmark}
        onRemoveSaved={(id) =>
          setSavedPlaces((prev) => prev.filter((p) => p.id !== id))
        }
        onClearRecent={() => setRecentPlaces([])}
        onResetWorld={() => {
          setAutoSpin(false);
          if (isEarth) {
            mapRef.current?.resetWorldView();
          } else {
            planetRef.current?.resetView();
          }
        }}
        searchInputRef={searchInputRef}
      />

      {/* Mode Switch, Layers, City/Landmark Names, Grid, Controls */}
      <MapControls
        activeBody={activeBody}
        viewMode={viewMode}
        baseLayer={baseLayer}
        showLabels={showLabels}
        showGrid={showGrid}
        terrainEnabled={terrainEnabled}
        autoSpin={autoSpin}
        measureMode={measureMode}
        measurePoints={measurePoints}
        measureTotalKm={measureTotalKm}
        lang={lang}
        locating={locating}
        readoutCoords={readoutCoords}
        zoomLevel={camera.zoom}
        pitchLevel={camera.pitch}
        onChangeViewMode={(mode) => {
          setViewMode(mode);
          if (mode === '2d') setAutoSpin(false);
        }}
        onChangeLayer={(layer) => setBaseLayer(layer)}
        onToggleLabels={() => setShowLabels((prev) => !prev)}
        onToggleGrid={() => setShowGrid((prev) => !prev)}
        onToggleTerrain={() => setTerrainEnabled((prev) => !prev)}
        onToggleSpin={() => setAutoSpin((prev) => !prev)}
        onToggleMeasure={() => {
          setMeasureMode((prev) => {
            const next = !prev;
            if (!next) setMeasurePoints([]);
            return next;
          });
        }}
        onUndoMeasure={() => setMeasurePoints((prev) => prev.slice(0, -1))}
        onClearMeasure={() => setMeasurePoints([])}
        onToggleLang={() => setLang((prev) => (prev === 'ur' ? 'en' : 'ur'))}
        onZoomIn={() => {
          if (isEarth) mapRef.current?.zoomIn();
          else planetRef.current?.zoomIn();
        }}
        onZoomOut={() => {
          if (isEarth) mapRef.current?.zoomOut();
          else planetRef.current?.zoomOut();
        }}
        onToggleTilt={() => mapRef.current?.toggleTilt()}
        onResetNorth={() => {
          if (isEarth) mapRef.current?.resetNorth();
          else planetRef.current?.resetView();
        }}
        onLocateUser={handleLocateUser}
      />

      {/* Bottom Center Collapsible Solar System Switcher */}
      <PlanetBar
        activeBody={activeBodyId}
        lang={lang}
        onSelectBody={handleSelectBody}
      />

      {/* Selected Place or Planet Landmark Detail Card */}
      {selectedPlace && !measureMode && (
        <PlaceCard
          place={selectedPlace}
          loading={loadingPlace}
          isSaved={isSelectedSaved}
          lang={lang}
          viewMode={viewMode}
          userLocation={userLocation}
          onToggleSave={handleToggleSave}
          onZoomCloser={(place) => {
            setAutoSpin(false);
            if (!place.bodyId || place.bodyId === 'earth') {
              mapRef.current?.flyTo({
                lat: place.lat,
                lng: place.lng,
                zoom: 16.5,
                pitch: viewMode === '3d' ? 60 : 0,
              });
            } else {
              planetRef.current?.focusLatLng(place.lat, place.lng);
              planetRef.current?.zoomIn();
            }
          }}
          onMeasureFrom={(place) => {
            setMeasureMode(true);
            setMeasurePoints([
              { id: `mp-start-${Date.now()}`, lat: place.lat, lng: place.lng },
            ]);
          }}
          onClose={() => setSelectedPlace(null)}
        />
      )}

      {/* Subtle Toast Notification */}
      {toast && (
        <div
          dir={lang === 'ur' ? 'rtl' : 'ltr'}
          className="fixed bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-xl border border-white/15 bg-[#060c1a]/95 px-4 py-2 text-xs font-medium text-slate-100 shadow-xl"
        >
          {toast}
        </div>
      )}
    </main>
  );
}
