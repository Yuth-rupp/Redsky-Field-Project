import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Layers, Map as MapIcon, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { AGRONOMIC_CONSTANTS, ZONE_GEO_POLYGONS } from '../data/farmData';
import type { EnrichedBlock, ZoneMetrics } from '../data/farmTypes';
import { useFarmState } from '../hooks/useFarmState';
import { useTruth } from '../lib/useTruth';

type MapDisplayMode = 'grid' | 'satellite' | 'dark';
type ColorOverlay = 'yield' | 'pest' | 'dat';

function getZoneHex(zone: ZoneMetrics, overlay: ColorOverlay): string {
  if (overlay === 'yield') {
    if (zone.yieldPerHaTonnes >= 24) return '#059669';
    if (zone.yieldPerHaTonnes >= 18) return '#3085D2';
    if (zone.yieldPerHaTonnes >= 14) return '#D97706';
    return '#E11D48';
  }
  if (overlay === 'pest') {
    if (zone.avgPestRisk >= 45) return '#E11D48';
    if (zone.avgPestRisk >= 30) return '#D97706';
    return '#059669';
  }
  if (zone.avgDat >= 75) return '#059669';
  if (zone.avgDat >= 55) return '#D97706';
  return '#3085D2';
}

function getBlockTileClass(b: EnrichedBlock, overlay: ColorOverlay): string {
  if (b.effectiveStatus === 'idle') {
    return 'border-dashed border-slate-300 bg-slate-100/70 text-slate-500 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400';
  }
  if (b.effectiveStatus === 'simulated') {
    return 'border-emerald-400/70 bg-emerald-500/15 text-emerald-700 dark:border-emerald-500/60 dark:text-emerald-300';
  }
  if (overlay === 'yield') {
    if (b.yieldGapPct >= -5)
      return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300';
    if (b.yieldGapPct >= -25)
      return 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300';
    return 'border-rose-500/40 bg-rose-500/15 text-rose-800 dark:text-rose-300';
  }
  if (overlay === 'pest') {
    if (b.pestRiskLevel === 'High')
      return 'border-rose-500/50 bg-rose-500/15 text-rose-800 dark:text-rose-300';
    if (b.pestRiskLevel === 'Moderate')
      return 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300';
    return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300';
  }
  if (b.estimatedDat >= 75)
    return 'border-emerald-500/50 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300';
  if (b.estimatedDat >= 55)
    return 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300';
  return 'border-sky-500/40 bg-sky-500/15 text-[#256DB0] dark:text-sky-300';
}

export const FarmSpatialMap: React.FC = () => {
  const { truth } = useTruth();
  const {
    zones,
    enrichedBlocks,
    selectedBlockDrawerId,
    setSelectedZoneNum,
    setSelectedBlockDrawerId,
    setEditingBlockId,
  } = useFarmState();
  const [displayMode, setDisplayMode] = useState<MapDisplayMode>('grid');
  const [overlay, setOverlay] = useState<ColorOverlay>('yield');
  const [hoveredBlock, setHoveredBlock] = useState<EnrichedBlock | null>(null);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const rectLayerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (displayMode === 'grid') {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        tileLayerRef.current = null;
        rectLayerRef.current = null;
      }
      return;
    }

    const container = mapContainerRef.current;
    if (!container) return;

    if (!mapInstanceRef.current) {
      const map = L.map(container, {
        center: [AGRONOMIC_CONSTANTS.siteCoordinates.lat, AGRONOMIC_CONSTANTS.siteCoordinates.lng],
        zoom: 15,
        zoomControl: true,
        attributionControl: false,
      });
      mapInstanceRef.current = map;
      rectLayerRef.current = L.layerGroup().addTo(map);
    }

    const map = mapInstanceRef.current;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const tileUrl =
      displayMode === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';

    tileLayerRef.current = L.tileLayer(tileUrl, { maxZoom: 18 }).addTo(map);

    const group = rectLayerRef.current;
    if (group) {
      group.clearLayers();
      ZONE_GEO_POLYGONS.forEach((poly) => {
        const z = zones.find((item) => item.zone === poly.zone);
        if (!z) return;
        const fill = getZoneHex(z, overlay);
        const rect = L.rectangle(poly.bounds, {
          color: fill,
          weight: 2,
          fillColor: fill,
          fillOpacity: 0.35,
        });
        rect.bindTooltip(
          `<strong>Zone ${z.zone} (Cat ${z.category})</strong><br/>${z.activeHarvestTonnes} t (${z.yieldPerHaTonnes} t/ha) · Surv ${z.avgSurvivalPct}% · Pest ${z.avgPestRisk}/100`,
          { sticky: true }
        );
        rect.on('click', () => setSelectedZoneNum(z.zone));
        rect.addTo(group);

        const labelIcon = L.divIcon({
          className: 'rs86-zone-marker',
          html: `<div style="background:rgba(15,23,42,0.88);color:#fff;padding:2px 6px;border-radius:6px;font-family:JetBrains Mono,monospace;font-size:10px;font-weight:700;border:1px solid ${fill};white-space:nowrap;">Z${z.zone} · ${z.yieldPerHaTonnes}t/ha</div>`,
          iconSize: [74, 20],
          iconAnchor: [37, 10],
        });
        L.marker(poly.center, { icon: labelIcon })
          .on('click', () => setSelectedZoneNum(z.zone))
          .addTo(group);
      });
    }

    window.setTimeout(() => map.invalidateSize(), 60);
  }, [displayMode, overlay, setSelectedZoneNum, zones]);

  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  const handleResetView = () => {
    mapInstanceRef.current?.setView(
      [AGRONOMIC_CONSTANTS.siteCoordinates.lat, AGRONOMIC_CONSTANTS.siteCoordinates.lng],
      15
    );
  };

  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {truth.farm.zones_count}-Zone · {truth.farm.mapped_blocks}-Block Spatial Farm Yield Map
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Hover any tile for live yield &amp; risk telemetry. Click to open Inspector Drawer, or Shift-click to edit block overrides.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Metric Color Overlay */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-800 dark:bg-slate-900">
            {(
              [
                { id: 'yield', label: 'Yield Health' },
                { id: 'pest', label: 'Pest Pressure' },
                { id: 'dat', label: 'Harvest DAT' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setOverlay(opt.id)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  overlay === opt.id
                    ? 'bg-white text-[#256DB0] shadow-xs dark:bg-slate-800 dark:text-sky-300'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Grid vs Leaflet Satellite / Dark Toggle */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setDisplayMode('grid')}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                displayMode === 'grid'
                  ? 'bg-[#3085D2] text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Layers className="h-3 w-3" />
              Block Grid
            </button>
            <button
              type="button"
              onClick={() => setDisplayMode('satellite')}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                displayMode === 'satellite'
                  ? 'bg-[#3085D2] text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <MapIcon className="h-3 w-3" />
              Esri Satellite
            </button>
            <button
              type="button"
              onClick={() => setDisplayMode('dark')}
              className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                displayMode === 'dark'
                  ? 'bg-[#3085D2] text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Dark Map
            </button>
          </div>

          {displayMode !== 'grid' && (
            <button
              type="button"
              onClick={handleResetView}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3 w-3" />
              Reset View
            </button>
          )}
        </div>
      </div>

      {/* Visual Color-Scale Legend Bar + Live Hover Preview Strip */}
      <div className="mt-3.5 flex flex-col gap-3 rounded-xl border border-slate-100 bg-slate-50/75 px-3.5 py-2.5 dark:border-slate-800/80 dark:bg-slate-900/50 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700 dark:text-slate-200">Scale:</span>
            <div
              className={`h-2 w-24 rounded-full ${
                overlay === 'dat'
                  ? 'bg-gradient-to-r from-[#3085D2] via-amber-400 to-emerald-500'
                  : overlay === 'pest'
                  ? 'bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500'
                  : 'bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-500'
              }`}
            />
          </div>
          {overlay === 'yield' && (
            <>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Target (&ge;95%)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                Gap (75–94%)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                Low (&lt;75%)
              </span>
            </>
          )}
          {overlay === 'pest' && (
            <>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Low (&lt;32)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                Moderate (32–54)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                High Alert (&ge;55)
              </span>
            </>
          )}
          {overlay === 'dat' && (
            <>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#3085D2]" />
                Veg/Flower (&lt;55d)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                Fruit Set (55–74d)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Harvest Ready (&ge;75d)
              </span>
            </>
          )}
          <span className="inline-flex items-center gap-1 text-slate-400">
            <span className="h-2 w-2 rounded-xs border border-dashed border-slate-400" />
            Idle (15)
          </span>
        </div>

        {/* Live Floating Hover Preview Card */}
        {displayMode === 'grid' && (
          <div className="flex min-h-[28px] flex-wrap items-center gap-2 text-[11px]">
            {hoveredBlock ? (
              <div className="inline-flex flex-wrap items-center gap-2.5 rounded-lg border border-[#3085D2]/30 bg-white px-3 py-1 shadow-xs dark:border-sky-500/35 dark:bg-slate-900">
                <span className="font-mono font-bold text-[#256DB0] dark:text-sky-300">
                  {hoveredBlock.id}
                </span>
                <span className="text-slate-400">Z{hoveredBlock.zone}</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {(hoveredBlock.yieldKgPerHa / 1000).toFixed(1)} t/ha ({(hoveredBlock.effectiveHarvestKg / 1000).toFixed(1)} t)
                </span>
                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  Surv {hoveredBlock.effectiveSurvivalPct}%
                </span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    hoveredBlock.pestRiskLevel === 'High'
                      ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                      : hoveredBlock.pestRiskLevel === 'Moderate'
                      ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                      : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                  }`}
                >
                  {hoveredBlock.pestRiskLevel} Risk
                </span>
                <button
                  type="button"
                  onClick={() => setEditingBlockId(hoveredBlock.id)}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#3085D2] hover:underline dark:text-sky-400"
                >
                  <SlidersHorizontal className="h-2.5 w-2.5" />
                  Edit
                </button>
              </div>
            ) : (
              <span className="text-slate-400 dark:text-slate-500">
                Hover a block tile for instant yield, survival &amp; risk preview
              </span>
            )}
          </div>
        )}
      </div>

      {/* Content: Either Spatial Matrix Grid OR Leaflet Map */}
      {displayMode === 'grid' ? (
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          {zones.map((z) => {
            const zBlocks = enrichedBlocks.filter((b) => b.zone === z.zone);
            return (
              <div
                key={z.zone}
                className="flex flex-col rounded-xl border border-slate-200/90 bg-slate-50/55 p-3 transition-colors hover:border-sky-200 dark:border-slate-800 dark:bg-slate-900/45 dark:hover:border-sky-500/30"
              >
                <button
                  type="button"
                  onClick={() => setSelectedZoneNum(z.zone)}
                  className="group mb-2.5 flex w-full items-center justify-between text-left"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900 transition-colors group-hover:text-[#3085D2] dark:text-white dark:group-hover:text-sky-400">
                      Zone {z.zone} · Cat {z.category}
                    </div>
                    <div className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                      {z.activeHarvestTonnes}t · {z.yieldPerHaTonnes}t/ha · {z.avgSurvivalPct}%
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                      z.status === 'benchmark'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : z.status === 'action'
                        ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                        : z.status === 'watch'
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {z.statusLabel}
                  </span>
                </button>

                <div className="grid grid-cols-4 gap-1.5">
                  {zBlocks.map((b) => {
                    const isSelected = selectedBlockDrawerId === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onMouseEnter={() => setHoveredBlock(b)}
                        onFocus={() => setHoveredBlock(b)}
                        onClick={(e) => {
                          if (e.shiftKey) {
                            setEditingBlockId(b.id);
                          } else {
                            setSelectedBlockDrawerId(b.id);
                          }
                        }}
                        title={`${b.id} · ${b.growthStage} (${b.estimatedDat} DAT) · ${(b.effectiveHarvestKg / 1000).toFixed(1)}t · Pest ${b.pestRiskLevel}`}
                        className={`relative rounded-md border px-1 py-1.5 text-center font-mono text-[10px] font-semibold tabular-nums transition-all hover:scale-105 hover:ring-2 hover:ring-[#3085D2]/40 ${getBlockTileClass(
                          b,
                          overlay
                        )} ${
                          isSelected
                            ? 'ring-2 ring-[#3085D2] ring-offset-1 dark:ring-sky-400 dark:ring-offset-slate-900'
                            : ''
                        }`}
                      >
                        {b.id}
                        {b.hasOverride && (
                          <span
                            className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-[#3085D2] ring-1 ring-white dark:bg-[#D0F24B] dark:ring-slate-900"
                            title="Live override active"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="relative mt-4 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
          <div ref={mapContainerRef} className="h-[400px] w-full" />
          <div className="pointer-events-none absolute bottom-3 left-3 z-[400] rounded-lg bg-slate-950/85 px-3 py-1.5 font-mono text-[10px] text-slate-200 backdrop-blur-xs">
            DNTY-UKMAC · 12.185°N, 104.342°E · Click any zone polygon to inspect
          </div>
        </div>
      )}
    </section>
  );
};
