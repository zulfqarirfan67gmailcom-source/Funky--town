export type ViewMode = '3d' | '2d';

export type BaseLayerId = 'satellite' | 'street' | 'terrain' | 'dark';

export type Language = 'ur' | 'en';

export type CelestialBodyId =
  | 'earth'
  | 'moon'
  | 'mercury'
  | 'venus'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune'
  | 'pluto';

export interface PlanetLandmark {
  id: string;
  bodyId: Exclude<CelestialBodyId, 'earth'>;
  nameEn: string;
  nameUr: string;
  typeEn: string;
  typeUr: string;
  factEn: string;
  factUr: string;
  lat: number;
  lng: number;
}

export interface CelestialBody {
  id: CelestialBodyId;
  nameEn: string;
  nameUr: string;
  subtitleEn: string;
  subtitleUr: string;
  swatch: string;
  accentColor: string;
  hasRings?: boolean;
  ringInner?: number;
  ringOuter?: number;
  axialTiltDeg: number;
  diameterKm: number;
  distanceFromSunTextEn: string;
  distanceFromSunTextUr: string;
  dayLengthEn: string;
  dayLengthUr: string;
  temperatureEn: string;
  temperatureUr: string;
  moonsCount: number;
  atmosphereColor?: string;
  atmosphereOpacity?: number;
  landmarks: PlanetLandmark[];
}

export interface PlaceResult {
  id: string;
  name: string;
  displayName: string;
  shortAddress: string;
  lat: number;
  lng: number;
  category?: string;
  type?: string;
  country?: string;
  countryCode?: string;
  bbox?: [number, number, number, number];
  timestamp?: number;
  bodyId?: CelestialBodyId;
  fact?: string;
}

export interface SavedPlace extends PlaceResult {
  savedAt: number;
}

export interface MeasurePoint {
  id: string;
  lat: number;
  lng: number;
}

export interface ExploreDestination {
  id: string;
  nameEn: string;
  nameUr: string;
  regionEn: string;
  regionUr: string;
  category: 'landmark' | 'city' | 'mountain';
  lat: number;
  lng: number;
  zoom: number;
  pitch: number;
  bearing: number;
}

export interface MapCameraState {
  lat: number;
  lng: number;
  zoom: number;
  pitch: number;
  bearing: number;
}

export interface WorldCityLabel {
  id: string;
  nameEn: string;
  nameUr: string;
  lat: number;
  lng: number;
  tier: 1 | 2; // 1 = always visible at globe zoom, 2 = visible when zoomed closer
}
