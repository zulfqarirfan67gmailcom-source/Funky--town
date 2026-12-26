import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { Map as MapLibreMap, Marker, type GeoJSONSource } from 'maplibre-gl';
import { Globe2, RotateCcw } from 'lucide-react';
import {
  BaseLayerId,
  Language,
  MapCameraState,
  MeasurePoint,
  PlaceResult,
  ViewMode,
} from '../types/map';
import {
  createRasterStyle,
  GLOBE_SKY_CONFIG,
  OPEN_FREE_MAP_LIBERTY,
  TERRARIUM_DEM_TILES,
} from '../lib/mapStyles';
import { getTranslations } from '../data/i18n';
import { WORLD_CITIES } from '../data/worldCities';

interface ProjectedCity {
  id: string;
  name: string;
  lat: number;
  lng: number;
  x: number;
  y: number;
  tier: 1 | 2;
}

function sphericalAngleDeg(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = Math.PI / 180;
  const dLat = (lat2 - lat1) * r;
  const dLng = (lng2 - lng1) * r;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * Math.asin(Math.min(1, Math.sqrt(a))) * (180 / Math.PI);
}

export interface GlobeMapHandle {
  flyTo: (opts: {
    lat: number;
    lng: number;
    zoom?: number;
    pitch?: number;
    bearing?: number;
    bbox?: [number, number, number, number];
  }) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetNorth: () => void;
  toggleTilt: () => void;
  resetWorldView: () => void;
}

interface GlobeMapProps {
  viewMode: ViewMode;
  baseLayer: BaseLayerId;
  showLabels: boolean;
  lang: Language;
  autoSpin: boolean;
  terrainEnabled: boolean;
  measureMode: boolean;
  measurePoints: MeasurePoint[];
  selectedPlace: PlaceResult | null;
  userLocation: { lat: number; lng: number } | null;
  initialCamera: MapCameraState;
  onMapClick: (lat: number, lng: number) => void;
  onCameraChange: (cam: MapCameraState) => void;
  onCursorMove: (coords: { lat: number; lng: number } | null) => void;
  onUserInteract: () => void;
}

const MEASURE_SOURCE_ID = 'oneps-measure-source';
const MEASURE_LINE_LAYER_ID = 'oneps-measure-line';
const MEASURE_POINT_LAYER_ID = 'oneps-measure-points';

function buildMeasureGeoJSON(points: MeasurePoint[]) {
  const features: any[] = [];
  if (points.length >= 2) {
    features.push({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: points.map((p) => [p.lng, p.lat]),
      },
      properties: { kind: 'line' },
    });
  }
  points.forEach((p, idx) => {
    features.push({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [p.lng, p.lat],
      },
      properties: { kind: 'point', index: idx + 1 },
    });
  });
  return {
    type: 'FeatureCollection' as const,
    features,
  };
}

function createPinElement(variant: 'selected' | 'user'): HTMLDivElement {
  const wrapper = document.createElement('div');
  wrapper.className = 'relative flex items-center justify-center pointer-events-none';
  if (variant === 'selected') {
    wrapper.style.width = '28px';
    wrapper.style.height = '28px';

    const ripple = document.createElement('span');
    ripple.className = 'pin-ripple absolute left-1/2 top-1/2 w-7 h-7 rounded-full border-2 border-sky-400/80 bg-sky-400/20';

    const dot = document.createElement('span');
    dot.className = 'relative z-10 w-3.5 h-3.5 rounded-full bg-sky-400 border-2 border-white shadow-[0_0_16px_rgba(56,189,248,0.85)]';

    wrapper.appendChild(ripple);
    wrapper.appendChild(dot);
  } else {
    wrapper.style.width = '22px';
    wrapper.style.height = '22px';

    const halo = document.createElement('span');
    halo.className = 'absolute inset-0 rounded-full bg-emerald-400/25 border border-emerald-300/40';

    const core = document.createElement('span');
    core.className = 'relative z-10 w-3 h-3 rounded-full bg-emerald-400 border-2 border-white shadow-[0_0_12px_rgba(52,211,153,0.9)]';

    wrapper.appendChild(halo);
    wrapper.appendChild(core);
  }
  return wrapper;
}

export const GlobeMap = forwardRef<GlobeMapHandle, GlobeMapProps>(function GlobeMap(
  {
    viewMode,
    baseLayer,
    showLabels,
    lang,
    autoSpin,
    terrainEnabled,
    measureMode,
    measurePoints,
    selectedPlace,
    userLocation,
    initialCamera,
    onMapClick,
    onCameraChange,
    onCursorMove,
    onUserInteract,
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const selectedMarkerRef = useRef<Marker | null>(null);
  const userMarkerRef = useRef<Marker | null>(null);
  const [webglError, setWebglError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [cityLabels, setCityLabels] = useState<ProjectedCity[]>([]);

  const propsRef = useRef({
    viewMode,
    baseLayer,
    showLabels,
    lang,
    autoSpin,
    terrainEnabled,
    measureMode,
    measurePoints,
    onMapClick,
    onCameraChange,
    onCursorMove,
    onUserInteract,
  });

  useEffect(() => {
    propsRef.current = {
      viewMode,
      baseLayer,
      showLabels,
      lang,
      autoSpin,
      terrainEnabled,
      measureMode,
      measurePoints,
      onMapClick,
      onCameraChange,
      onCursorMove,
      onUserInteract,
    };
  }, [
    viewMode,
    baseLayer,
    showLabels,
    lang,
    autoSpin,
    terrainEnabled,
    measureMode,
    measurePoints,
    onMapClick,
    onCameraChange,
    onCursorMove,
    onUserInteract,
  ]);

  const applyEnvironmentToMap = useCallback((map: MapLibreMap) => {
    const { viewMode: mode, showLabels: labels, terrainEnabled: terrain, measurePoints: mPts } =
      propsRef.current;

    try {
      map.setProjection({ type: mode === '3d' ? 'globe' : 'mercator' });
    } catch {
      // Ignore if style is still transitioning
    }

    try {
      if (mode === '3d') {
        map.setSky(GLOBE_SKY_CONFIG);
      } else {
        map.setSky({ 'atmosphere-blend': 0 } as any);
      }
    } catch {
      // Older or incompatible sky property guard
    }

    try {
      if (!map.getSource('terrain-dem')) {
        map.addSource('terrain-dem', {
          type: 'raster-dem',
          tiles: TERRARIUM_DEM_TILES,
          tileSize: 256,
          encoding: 'terrarium',
          maxzoom: 15,
        });
      }
      if (mode === '3d' && terrain) {
        map.setTerrain({ source: 'terrain-dem', exaggeration: 1.45 });
      } else {
        map.setTerrain(null);
      }
    } catch {
      // Guard against transient style load error
    }

    if (map.getLayer('satellite-labels-layer')) {
      try {
        map.setLayoutProperty(
          'satellite-labels-layer',
          'visibility',
          labels ? 'visible' : 'none'
        );
      } catch {
        // Ignore
      }
    }

    // Re-sync measurement overlay
    try {
      const geojson = buildMeasureGeoJSON(mPts);
      const existingSource = map.getSource(MEASURE_SOURCE_ID) as
        | GeoJSONSource
        | undefined;
      if (existingSource) {
        existingSource.setData(geojson as any);
      } else {
        map.addSource(MEASURE_SOURCE_ID, {
          type: 'geojson',
          data: geojson as any,
        });
        map.addLayer({
          id: MEASURE_LINE_LAYER_ID,
          type: 'line',
          source: MEASURE_SOURCE_ID,
          filter: ['==', ['get', 'kind'], 'line'],
          paint: {
            'line-color': '#38bdf8',
            'line-width': 3,
            'line-dasharray': [2, 1.5],
          },
        });
        map.addLayer({
          id: MEASURE_POINT_LAYER_ID,
          type: 'circle',
          source: MEASURE_SOURCE_ID,
          filter: ['==', ['get', 'kind'], 'point'],
          paint: {
            'circle-radius': 6,
            'circle-color': '#0ea5e9',
            'circle-stroke-width': 2,
            'circle-stroke-color': '#ffffff',
          },
        });
      }
    } catch {
      // Ignore while style resets
    }
  }, []);

  const syncCityLabels = useCallback((map: MapLibreMap) => {
    const { showLabels: labelsVisible, lang: currentLang, viewMode: mode } = propsRef.current;
    if (!labelsVisible) {
      setCityLabels((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    const zoom = map.getZoom();
    // Hide custom overlay at very deep street zoom so street/neighborhood labels breathe
    if (zoom > 11.5) {
      setCityLabels((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    const center = map.getCenter();
    const w = map.getContainer().clientWidth;
    const h = map.getContainer().clientHeight;
    const showTier2 = zoom >= 3.4;

    const next: ProjectedCity[] = [];
    const placed: { x: number; y: number }[] = [];

    for (const city of WORLD_CITIES) {
      if (city.tier === 2 && !showTier2) continue;
      // Cull far-side cities when viewing the round 3D globe
      if (mode === '3d' && zoom < 5.5) {
        const ang = sphericalAngleDeg(center.lat, center.lng, city.lat, city.lng);
        if (ang > 78) continue;
      }

      const pt = map.project([city.lng, city.lat]);
      if (pt.x < 10 || pt.x > w - 10 || pt.y < 10 || pt.y > h - 10) continue;

      // Simple screen-space de-overlapping so city names never pile on top of each other
      const overlaps = placed.some(
        (p) => Math.abs(p.x - pt.x) < 62 && Math.abs(p.y - pt.y) < 20
      );
      if (overlaps) continue;

      placed.push({ x: pt.x, y: pt.y });
      next.push({
        id: city.id,
        name: currentLang === 'ur' ? city.nameUr : city.nameEn,
        lat: city.lat,
        lng: city.lng,
        x: pt.x,
        y: pt.y,
        tier: city.tier,
      });
    }
    setCityLabels(next);
  }, []);

  // Initialize MapLibre instance
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    setWebglError(false);

    let map: MapLibreMap;
    try {
      const initialStyle =
        baseLayer === 'street'
          ? OPEN_FREE_MAP_LIBERTY
          : createRasterStyle(baseLayer, viewMode, showLabels);

      map = new MapLibreMap({
        container,
        style: initialStyle,
        center: [initialCamera.lng, initialCamera.lat],
        zoom: initialCamera.zoom,
        pitch: initialCamera.pitch,
        bearing: initialCamera.bearing,
        maxPitch: 75,
        attributionControl: { compact: true },
        canvasContextAttributes: { antialias: true },
      });
    } catch {
      setWebglError(true);
      return;
    }

    mapRef.current = map;

    const canvas = map.getCanvas();
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const handleContextRestored = () => {
      setWebglError(false);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    map.on('style.load', () => {
      applyEnvironmentToMap(map);
      syncCityLabels(map);
    });

    map.on('load', () => {
      applyEnvironmentToMap(map);
      syncCityLabels(map);
    });

    map.on('move', () => {
      syncCityLabels(map);
    });

    map.on('resize', () => {
      syncCityLabels(map);
    });

    map.on('click', (e) => {
      propsRef.current.onMapClick(e.lngLat.lat, e.lngLat.lng);
    });

    map.on('mousemove', (e) => {
      propsRef.current.onCursorMove({ lat: e.lngLat.lat, lng: e.lngLat.lng });
    });

    map.on('mouseout', () => {
      propsRef.current.onCursorMove(null);
    });

    map.on('moveend', () => {
      const center = map.getCenter();
      propsRef.current.onCameraChange({
        lat: center.lat,
        lng: center.lng,
        zoom: map.getZoom(),
        pitch: map.getPitch(),
        bearing: map.getBearing(),
      });
    });

    const stopSpinOnInteract = () => {
      propsRef.current.onUserInteract();
    };
    map.on('dragstart', stopSpinOnInteract);
    map.on('wheel', stopSpinOnInteract);
    map.on('touchstart', stopSpinOnInteract);

    return () => {
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      selectedMarkerRef.current?.remove();
      selectedMarkerRef.current = null;
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryCount]);

  // Swap base layer style when changed
  const prevLayerRef = useRef<BaseLayerId>(baseLayer);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || prevLayerRef.current === baseLayer) return;
    prevLayerRef.current = baseLayer;

    const nextStyle =
      baseLayer === 'street'
        ? OPEN_FREE_MAP_LIBERTY
        : createRasterStyle(baseLayer, viewMode, showLabels);

    map.setStyle(nextStyle, { diff: false });
  }, [baseLayer, viewMode, showLabels]);

  // Sync 3D / 2D projection, sky, and terrain changes without resetting map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    applyEnvironmentToMap(map);
    syncCityLabels(map);

    if (viewMode === '2d') {
      map.easeTo({ pitch: 0, bearing: 0, duration: 650 });
    } else if (map.getZoom() >= 10 && map.getPitch() < 25) {
      map.easeTo({ pitch: 52, duration: 750 });
    }
  }, [viewMode, terrainEnabled, showLabels, lang, applyEnvironmentToMap, syncCityLabels]);

  // Update measure points GeoJSON
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const source = map.getSource(MEASURE_SOURCE_ID) as
      | GeoJSONSource
      | undefined;
    if (source) {
      source.setData(buildMeasureGeoJSON(measurePoints) as any);
    }
  }, [measurePoints]);

  // Update cursor style during measure mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = measureMode ? 'crosshair' : '';
  }, [measureMode]);

  // Selected place pulsing marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!selectedPlace) {
      selectedMarkerRef.current?.remove();
      selectedMarkerRef.current = null;
      return;
    }

    if (!selectedMarkerRef.current) {
      selectedMarkerRef.current = new Marker({
        element: createPinElement('selected'),
        anchor: 'center',
      })
        .setLngLat([selectedPlace.lng, selectedPlace.lat])
        .addTo(map);
    } else {
      selectedMarkerRef.current.setLngLat([selectedPlace.lng, selectedPlace.lat]);
    }
  }, [selectedPlace]);

  // User location beacon marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!userLocation) {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      return;
    }

    if (!userMarkerRef.current) {
      userMarkerRef.current = new Marker({
        element: createPinElement('user'),
        anchor: 'center',
      })
        .setLngLat([userLocation.lng, userLocation.lat])
        .addTo(map);
    } else {
      userMarkerRef.current.setLngLat([userLocation.lng, userLocation.lat]);
    }
  }, [userLocation]);

  // Smooth auto-spin globe loop in 3D view
  useEffect(() => {
    if (!autoSpin || viewMode !== '3d') return;
    const map = mapRef.current;
    if (!map) return;

    let rafId = 0;
    let lastTime = performance.now();

    const spin = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      if (propsRef.current.autoSpin && propsRef.current.viewMode === '3d') {
        const z = map.getZoom();
        if (z < 5.5 && !map.isMoving()) {
          const center = map.getCenter();
          const speed = Math.max(2.2, 6.5 - z * 0.8); // degrees/sec
          map.setCenter([center.lng + speed * dt, center.lat]);
        }
      }
      rafId = requestAnimationFrame(spin);
    };

    rafId = requestAnimationFrame(spin);
    return () => cancelAnimationFrame(rafId);
  }, [autoSpin, viewMode]);

  useImperativeHandle(ref, () => ({
    flyTo({ lat, lng, zoom, pitch, bearing, bbox }) {
      const map = mapRef.current;
      if (!map) return;
      const mode = propsRef.current.viewMode;

      if (bbox && zoom === undefined) {
        const [west, south, east, north] = bbox;
        const span = Math.max(Math.abs(east - west), Math.abs(north - south));
        if (span > 0.002 && span < 120) {
          map.fitBounds(
            [
              [west, south],
              [east, north],
            ],
            {
              padding: { top: 90, bottom: 130, left: 60, right: 60 },
              maxZoom: 15.8,
              pitch: mode === '3d' ? 45 : 0,
              duration: 1900,
              essential: true,
            }
          );
          return;
        }
      }

      map.flyTo({
        center: [lng, lat],
        zoom: zoom ?? (mode === '3d' ? 14.5 : 13.5),
        pitch: mode === '3d' ? (pitch ?? 54) : 0,
        bearing: mode === '3d' ? (bearing ?? 0) : 0,
        speed: 1.35,
        curve: 1.45,
        essential: true,
      });
    },
    zoomIn() {
      mapRef.current?.zoomIn({ duration: 280 });
    },
    zoomOut() {
      mapRef.current?.zoomOut({ duration: 280 });
    },
    resetNorth() {
      mapRef.current?.easeTo({ bearing: 0, pitch: 0, duration: 500 });
    },
    toggleTilt() {
      const map = mapRef.current;
      if (!map) return;
      const isTilted = map.getPitch() > 15;
      map.easeTo({
        pitch: isTilted ? 0 : 58,
        duration: 550,
      });
    },
    resetWorldView() {
      const map = mapRef.current;
      if (!map) return;
      map.flyTo({
        center: [69.3451, 26.5],
        zoom: propsRef.current.viewMode === '3d' ? 2.1 : 1.85,
        pitch: 0,
        bearing: 0,
        speed: 1.2,
        essential: true,
      });
    },
  }));

  const t = getTranslations(lang);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="1ps Interactive World Map"
      />

      {/* Crisp Urdu & English city names overlay */}
      {showLabels && cityLabels.length > 0 && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {cityLabels.map((city) => (
            <button
              key={city.id}
              type="button"
              onClick={() => {
                propsRef.current.onUserInteract();
                propsRef.current.onMapClick(city.lat, city.lng);
                mapRef.current?.flyTo({
                  center: [city.lng, city.lat],
                  zoom: 11.2,
                  pitch: propsRef.current.viewMode === '3d' ? 45 : 0,
                  speed: 1.3,
                  essential: true,
                });
              }}
              style={{
                transform: `translate(${city.x}px, ${city.y}px) translate(-50%, -100%)`,
                textShadow: '0 1px 4px rgba(0,0,0,0.95), 0 0 8px rgba(0,0,0,0.8)',
              }}
              className={`pointer-events-auto absolute left-0 top-0 flex items-center gap-1 whitespace-nowrap rounded px-1 py-0.5 transition-colors hover:bg-slate-950/60 hover:text-sky-200 ${
                city.tier === 1
                  ? 'text-[11.5px] font-semibold text-white'
                  : 'text-[10.5px] font-medium text-slate-200/95'
              }`}
            >
              <span
                className={`inline-block shrink-0 rounded-full ${
                  city.tier === 1 ? 'h-1.5 w-1.5 bg-sky-300' : 'h-1 w-1 bg-slate-300'
                }`}
                aria-hidden="true"
              />
              <span dir={lang === 'ur' ? 'rtl' : 'ltr'}>{city.name}</span>
            </button>
          ))}
        </div>
      )}

      {webglError && (
        <div
          dir={lang === 'ur' ? 'rtl' : 'ltr'}
          className="absolute inset-0 z-30 flex items-center justify-center bg-[#030712]/90 p-6 backdrop-blur-md"
        >
          <div className="w-full max-w-sm rounded-2xl border border-white/12 bg-slate-950/90 p-6 text-center shadow-2xl">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <Globe2 className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-semibold text-white">
              {t.webglErrorTitle}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              {t.webglErrorBody}
            </p>
            <button
              type="button"
              onClick={() => setRetryCount((c) => c + 1)}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{t.webglRetry}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
