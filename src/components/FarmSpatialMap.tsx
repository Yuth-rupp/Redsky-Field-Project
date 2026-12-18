import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Layers, Map as MapIcon, RotateCcw } from 'lucide-react';
import { AGRONOMIC_CONSTANTS, ZONE_GEO_POLYGONS } from '../data/farmData';
import type { EnrichedBlock, ZoneMetrics } from '../data/farmTypes';
import { useFarmState } from '../hooks/useFarmState';

type MapDisplayMode = 'grid' | 'satellite' | 'dark';
type ColorOverlay = 'yield' | 'pest' | 'dat';

function getZoneHex(zone: ZoneMetrics, overlay: ColorOverlay): string {
  if (overlay === 'yield') {
    if (zone.yieldPerHaTonnes >= 24) return '#10B981';
    if (zone.yieldPerHaTonnes >= 18) return '#0D9488';
    if (zone.yieldPerHaTonnes >= 14) return '#F59E0B';
    return '#E11D48';
  }
  if (overlay === 'pest') {
    if (zone.avgPestRisk >= 45) return '#E11D48';
    if (zone.avgPestRisk >= 30) return '#F59E0B';
    return '#10B981';
  }
  // DAT harvest readiness
  if (zone.avgDat >= 75) return '#10B981';
  if (zone.avgDat >= 55) return '#F59E0B';
  return '#3B82F6';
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
  // DAT readiness
  if (b.estimatedDat >= 75)
    return 'border-emerald-500/50 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300';
  if (b.estimatedDat >= 55)
    return 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300';
  return 'border-sky-500/40 bg-sky-500/15 text-sky-800 dark:text-sky-300';
}

export const FarmSpatialMap: React.FC = () => {
  const { zones, enrichedBlocks, setSelectedZoneNum, setEditingBlockId } = useFarmState();
  const [displayMode, setDisplayMode] = useState<MapDisplayMode>('grid');
  const [overlay, setOverlay] = useState<ColorOverlay>('yield');

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const rectLayerRef = useRef<L.LayerGroup | null>(null);

  // Initialize / update Leaflet map when satellite or dark map mode is active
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
          html: `<div style="background:rgba(15,23,42,0.85);color:#fff;padding:2px 6px;border-radius:6px;font-family:JetBrains Mono,monospace;font-size:10px;font-weight:700;border:1px solid ${fill};white-space:nowrap;">Z${z.zone} · ${z.yieldPerHaTonnes}t/ha</div>`,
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
    <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0F172A]">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            10-Zone · 113-Block Spatial Farm Yield Map
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Click any zone header for agronomic curves &amp; soil lab profile, or click any block tile for live QA/QC overrides.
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
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  overlay === opt.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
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
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                displayMode === 'grid'
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Layers className="h-3 w-3" />
              Block Grid
            </button>
            <button
              type="button"
              onClick={() => setDisplayMode('satellite')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                displayMode === 'satellite'
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <MapIcon className="h-3 w-3" />
              Esri Satellite
            </button>
            <button
              type="button"
              onClick={() => setDisplayMode('dark')}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                displayMode === 'dark'
                  ? 'bg-rose-600 text-white'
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
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <RotateCcw className="h-3 w-3" />
              Reset View
            </button>
          )}
        </div>
      </div>

      {/* Legend Bar */}
      <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
        {overlay === 'yield' && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
              On/Above Target (&ge;95%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
              Moderate Gap (75–94%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" />
              Underperforming (&lt;75%)
            </span>
          </>
        )}
        {overlay === 'pest' && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
              Low Pest Load (&lt;32)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
              Moderate Watch (32–54)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" />
              High IPM Alert (&ge;55)
            </span>
          </>
        )}
        {overlay === 'dat' && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
              Harvest-Ready (&ge;75 DAT)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
              Fruit Set (55–74 DAT)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-sky-500" />
              Vegetative / Flowering (&lt;55 DAT)
            </span>
          </>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs border border-dashed border-slate-400" />
          Idle Reserve (15 blocks)
        </span>
      </div>

      {/* Content: Either Spatial Matrix Grid OR Leaflet Map */}
      {displayMode === 'grid' ? (
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          {zones.map((z) => {
            const zBlocks = enrichedBlocks.filter((b) => b.zone === z.zone);
            return (
              <div
                key={z.zone}
                className="flex flex-col rounded-lg border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-900/40"
              >
                <button
                  type="button"
                  onClick={() => setSelectedZoneNum(z.zone)}
                  className="mb-2.5 flex w-full items-center justify-between text-left group"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900 group-hover:text-rose-600 dark:text-white dark:group-hover:text-rose-400">
                      Zone {z.zone} · Cat {z.category}
                    </div>
                    <div className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                      {z.activeHarvestTonnes}t · {z.yieldPerHaTonnes}t/ha · {z.avgSurvivalPct}%
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-semibold ${
                      z.status === 'benchmark'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : z.status === 'action'
                        ? 'text-rose-600 dark:text-rose-400'
                        : z.status === 'watch'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {z.statusLabel}
                  </span>
                </button>

                <div className="grid grid-cols-4 gap-1.5">
                  {zBlocks.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setEditingBlockId(b.id)}
                      title={`${b.id} · ${b.growthStage} (${b.estimatedDat} DAT) · ${(b.effectiveHarvestKg / 1000).toFixed(1)}t · Pest ${b.pestRiskLevel}`}
                      className={`relative rounded border px-1 py-1.5 text-center font-mono text-[10px] font-semibold tabular-nums transition-transform hover:scale-105 ${getBlockTileClass(
                        b,
                        overlay
                      )}`}
                    >
                      {b.id}
                      {b.hasOverride && (
                        <span
                          className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-rose-500"
                          title="Live override active"
                        />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="relative mt-4 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
          <div ref={mapContainerRef} className="h-[400px] w-full" />
          <div className="pointer-events-none absolute bottom-3 left-3 z-[400] rounded-lg bg-slate-950/80 px-3 py-1.5 font-mono text-[10px] text-slate-200 backdrop-blur-xs">
            DNTY-UKMAC · 12.185°N, 104.342°E · Click any zone polygon to inspect
          </div>
        </div>
      )}
    </section>
  );
};
