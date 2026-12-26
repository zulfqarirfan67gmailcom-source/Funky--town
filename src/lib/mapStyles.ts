import type { StyleSpecification } from 'maplibre-gl';
import { BaseLayerId, ViewMode } from '../types/map';

export const OPEN_FREE_MAP_LIBERTY = 'https://tiles.openfreemap.org/styles/liberty';

export const TERRARIUM_DEM_TILES = [
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
];

export const GLOBE_SKY_CONFIG = {
  'sky-color': '#0b1933',
  'sky-horizon-blend': 0.45,
  'horizon-color': '#4da3e8',
  'horizon-fog-blend': 0.65,
  'fog-color': '#0f2342',
  'fog-ground-blend': 0.55,
  'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 0.9, 8, 0.35, 11, 0] as any,
};

export function createRasterStyle(
  layerId: Exclude<BaseLayerId, 'street'>,
  mode: ViewMode,
  showLabels: boolean
): StyleSpecification {
  const baseTiles: Record<Exclude<BaseLayerId, 'street'>, { tiles: string[]; attribution: string; maxzoom: number; bg: string }> = {
    satellite: {
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      attribution: 'Tiles © Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
      maxzoom: 19,
      bg: '#050c1a',
    },
    terrain: {
      tiles: [
        'https://a.tile.opentopomap.org/{z}/{x}/{y}.png',
        'https://b.tile.opentopomap.org/{z}/{x}/{y}.png',
        'https://c.tile.opentopomap.org/{z}/{x}/{y}.png',
      ],
      attribution: '© OpenStreetMap contributors, SRTM | © OpenTopoMap',
      maxzoom: 17,
      bg: '#1c2b22',
    },
    dark: {
      tiles: [
        'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
        'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
        'https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
      ],
      attribution: '© OpenStreetMap contributors © CARTO',
      maxzoom: 19,
      bg: '#050810',
    },
  };

  const selected = baseTiles[layerId];

  const sources: StyleSpecification['sources'] = {
    'base-raster': {
      type: 'raster',
      tiles: selected.tiles,
      tileSize: 256,
      maxzoom: selected.maxzoom,
      attribution: selected.attribution,
    },
    'terrain-dem': {
      type: 'raster-dem',
      tiles: TERRARIUM_DEM_TILES,
      tileSize: 256,
      encoding: 'terrarium',
      maxzoom: 15,
    },
  };

  const layers: StyleSpecification['layers'] = [
    {
      id: 'background',
      type: 'background',
      paint: {
        'background-color': selected.bg,
      },
    },
    {
      id: 'base-raster-layer',
      type: 'raster',
      source: 'base-raster',
      paint: {
        'raster-fade-duration': 200,
      },
    },
  ];

  if (layerId === 'satellite') {
    sources['satellite-labels'] = {
      type: 'raster',
      tiles: [
        'https://a.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}@2x.png',
        'https://b.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}@2x.png',
        'https://c.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}@2x.png',
      ],
      tileSize: 256,
      maxzoom: 19,
      attribution: '© CARTO © OpenStreetMap',
    };

    layers.push({
      id: 'satellite-labels-layer',
      type: 'raster',
      source: 'satellite-labels',
      layout: {
        visibility: showLabels ? 'visible' : 'none',
      },
      paint: {
        'raster-opacity': 0.94,
        'raster-fade-duration': 150,
      },
    });
  }

  return {
    version: 8,
    projection: {
      type: mode === '3d' ? 'globe' : 'mercator',
    },
    sky: mode === '3d' ? GLOBE_SKY_CONFIG : undefined,
    sources,
    layers,
    terrain: mode === '3d' ? { source: 'terrain-dem', exaggeration: 1.45 } : undefined,
  };
}
