import { Language } from '../types/map';

export interface Translations {
  searchPlaceholder: string;
  clearSearch: string;
  searching: string;
  noResults: string;
  searchError: string;
  mode3d: string;
  mode2d: string;
  satellite: string;
  street: string;
  terrain: string;
  dark: string;
  labels: string;
  explore: string;
  saved: string;
  recent: string;
  noSaved: string;
  noSavedHint: string;
  clearRecent: string;
  zoomIn: string;
  zoomOut: string;
  tiltView: string;
  flatView: string;
  resetNorth: string;
  myLocation: string;
  autoSpin: string;
  measure: string;
  measureActiveHint: string;
  measureClear: string;
  measureUndo: string;
  measurePoints: string;
  totalDistance: string;
  coordinates: string;
  copyCoords: string;
  copied: string;
  savePlace: string;
  savedPlace: string;
  zoomCloser: string;
  viewIn3d: string;
  viewIn2d: string;
  measureFromHere: string;
  distanceFromYou: string;
  close: string;
  loadingPoint: string;
  selectedPoint: string;
  km: string;
  meters: string;
  miles: string;
  locating: string;
  locationError: string;
  webglErrorTitle: string;
  webglErrorBody: string;
  webglRetry: string;
  openExplorer: string;
  worldView: string;
  terrainElevation: string;
  all: string;
  landmarks: string;
  cities: string;
  mountains: string;
  planetsTab: string;
  showWorlds: string;
  hideWorlds: string;
  diameter: string;
  dayLength: string;
  temperature: string;
  moons: string;
  distance: string;
  surfacePoint: string;
  resetView: string;
  graticuleGrid: string;
  planetLandmarks: string;
  switchToBody: string;
  solarSystemResults: string;
}

const en: Translations = {
  searchPlaceholder: 'Search city, country, Moon, Mars, planets...',
  clearSearch: 'Clear search',
  searching: 'Searching worldwide...',
  noResults: 'No matching places found',
  searchError: 'Search service is busy. Try again shortly.',
  mode3d: '3D Globe',
  mode2d: '2D Map',
  satellite: 'Satellite',
  street: 'Streets',
  terrain: 'Terrain',
  dark: 'Night',
  labels: 'City Names',
  explore: 'Explore',
  saved: 'Saved',
  recent: 'Recent',
  noSaved: 'No saved places yet',
  noSavedHint: 'Search or click any location on Earth and tap Save.',
  clearRecent: 'Clear',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  tiltView: 'Tilt 3D angle',
  flatView: 'Top-down angle',
  resetNorth: 'Reset north',
  myLocation: 'My location',
  autoSpin: 'Spin globe',
  measure: 'Measure distance',
  measureActiveHint: 'Click points on the map to measure distance',
  measureClear: 'Clear',
  measureUndo: 'Undo',
  measurePoints: 'points',
  totalDistance: 'Total distance',
  coordinates: 'Coordinates',
  copyCoords: 'Copy',
  copied: 'Copied',
  savePlace: 'Save',
  savedPlace: 'Saved',
  zoomCloser: 'Zoom in',
  viewIn3d: 'View 3D',
  viewIn2d: 'View 2D',
  measureFromHere: 'Measure',
  distanceFromYou: 'from you',
  close: 'Close',
  loadingPoint: 'Finding place details...',
  selectedPoint: 'Selected Location',
  km: 'km',
  meters: 'm',
  miles: 'mi',
  locating: 'Finding your location...',
  locationError: 'Could not access location permission',
  webglErrorTitle: '3D View Unavailable',
  webglErrorBody: 'Your browser could not start 3D graphics for the globe.',
  webglRetry: 'Retry',
  openExplorer: 'Explore & Saved',
  worldView: 'Full Earth',
  terrainElevation: '3D Terrain',
  all: 'All',
  landmarks: 'Landmarks',
  cities: 'Cities',
  mountains: 'Mountains',
  planetsTab: 'Planets',
  showWorlds: 'Planets & Moon',
  hideWorlds: 'Hide Planets',
  diameter: 'Diameter',
  dayLength: 'Day',
  temperature: 'Temp',
  moons: 'Moons',
  distance: 'Orbit',
  surfacePoint: 'Surface Point',
  resetView: 'Reset view',
  graticuleGrid: 'Grid',
  planetLandmarks: 'Names',
  switchToBody: 'Open',
  solarSystemResults: 'Solar System',
};

const ur: Translations = {
  searchPlaceholder: 'شہر، ملک، چاند، مریخ، زحل یا کوئی بھی جگہ تلاش کریں...',
  clearSearch: 'تلاش صاف کریں',
  searching: 'تلاش جاری ہے...',
  noResults: 'اس نام سے کوئی جگہ نہیں ملی',
  searchError: 'تلاش کی سروس فی الحال مصروف ہے، دوبارہ کوشش کریں۔',
  mode3d: '3D گلوب',
  mode2d: '2D نقشہ',
  satellite: 'سیٹلائٹ',
  street: 'سڑکیں',
  terrain: 'پہاڑی',
  dark: 'رات',
  labels: 'شہر کے نام',
  explore: 'مشہور',
  saved: 'محفوظ',
  recent: 'حالیہ',
  noSaved: 'ابھی کوئی جگہ محفوظ نہیں',
  noSavedHint: 'کسی بھی جگہ کو تلاش یا نقشے پر کلک کر کے محفوظ کریں۔',
  clearRecent: 'صاف کریں',
  zoomIn: 'قریب کریں',
  zoomOut: 'دور کریں',
  tiltView: '3D زاویہ',
  flatView: 'سیدھا زاویہ',
  resetNorth: 'شمال سیدھا کریں',
  myLocation: 'میری لوکیشن',
  autoSpin: 'گلوب گھمائیں',
  measure: 'فاصلہ ناپیں',
  measureActiveHint: 'فاصلہ ناپنے کے لیے نقشے پر مقامات پر کلک کریں',
  measureClear: 'ختم کریں',
  measureUndo: 'واپس',
  measurePoints: 'نقاط',
  totalDistance: 'کل فاصلہ',
  coordinates: 'نقاط',
  copyCoords: 'کاپی',
  copied: 'کاپی ہوگیا',
  savePlace: 'محفوظ',
  savedPlace: 'محفوظ ہے',
  zoomCloser: 'قریب دیکھیں',
  viewIn3d: '3D میں دیکھیں',
  viewIn2d: '2D میں دیکھیں',
  measureFromHere: 'فاصلہ ناپیں',
  distanceFromYou: 'آپ سے فاصلہ',
  close: 'بند کریں',
  loadingPoint: 'مقام کی تفصیلات لوڈ ہو رہی ہیں...',
  selectedPoint: 'منتخب کردہ مقام',
  km: 'کلومیٹر',
  meters: 'میٹر',
  miles: 'میل',
  locating: 'آپ کی لوکیشن تلاش کی جا رہی ہے...',
  locationError: 'لوکیشن کی اجازت نہیں ملی یا دستیاب نہیں',
  webglErrorTitle: '3D ویو دستیاب نہیں',
  webglErrorBody: 'آپ کا براؤزر اس وقت 3D گرافکس شروع نہیں کر سکا۔',
  webglRetry: 'دوبارہ کوشش',
  openExplorer: 'مقامات اور سیارے',
  worldView: 'پوری دنیا',
  terrainElevation: '3D پہاڑ',
  all: 'سب',
  landmarks: 'مقامات',
  cities: 'شہر',
  mountains: 'پہاڑ',
  planetsTab: 'سیارے',
  showWorlds: 'چاند اور سیارے',
  hideWorlds: 'سیارے چھپائیں',
  diameter: 'قطر',
  dayLength: 'دن',
  temperature: 'درجہ حرارت',
  moons: 'چاند',
  distance: 'مدار',
  surfacePoint: 'سطح کا مقام',
  resetView: 'واپس سیدھا کریں',
  graticuleGrid: 'لکیریں',
  planetLandmarks: 'نام',
  switchToBody: 'کھولیں',
  solarSystemResults: 'نظامِ شمسی',
};

export function getTranslations(lang: Language): Translations {
  return lang === 'ur' ? ur : en;
}
