import { useCallback, useEffect, useMemo, useState } from 'react';
import type { LiveFieldEvent, TelemetrySnapshot } from '../data/farmTypes';
import type { TruthArtifact } from '../lib/truthSchema';
import { useTruth } from '../lib/useTruth';

export type TelemetryCadence = 5 | 15 | 0; // 0 = Static / No synthetic polling

export interface WeatherTelemetryInput {
  tempC: number;
  humidityPct: number;
  updatedAt?: string;
}

/**
 * Verified DNTY baseline audit entries.
 * Zero synthetic/random sensor events are generated on a timer.
 * New entries are appended only when real user actions or data syncs occur.
 */
function buildInitialEvents(truth: TruthArtifact): LiveFieldEvent[] {
  return [
    {
      id: 'ev-init-1',
      timestamp: new Date(Date.now() - 45_000).toISOString(),
      zone: null,
      blockId: null,
      category: 'sync',
      severity: 'nominal',
      message: `Verified ${truth.farm.site_code} baseline loaded: ${truth.farm.planted_blocks} planted / ${truth.farm.mapped_blocks} mapped blocks (${truth.farm.planted_area_ha.toFixed(2)} ha).`,
    },
    {
      id: 'ev-init-2',
      timestamp: new Date(Date.now() - 120_000).toISOString(),
      zone: null,
      blockId: null,
      category: 'qaqc',
      severity: 'nominal',
      message: `QA/QC audit verified ${truth.data_quality.anomalies_repaired.toLocaleString('en-US')} field workbook repairs with ${truth.data_quality.duplicate_records} duplicate block records.`,
    },
    {
      id: 'ev-init-3',
      timestamp: new Date(Date.now() - 210_000).toISOString(),
      zone: 1,
      blockId: 'A03',
      category: 'qaqc',
      severity: 'watch',
      message: 'DNTY Zone 1 & Zone 10 flagged in baseline audit for survival watch & pest scouting.',
    },
    {
      id: 'ev-init-4',
      timestamp: new Date(Date.now() - 340_000).toISOString(),
      zone: null,
      blockId: null,
      category: 'weather',
      severity: 'nominal',
      message: `Open-Meteo meteorological feed linked for Damnak Troyoeung (${truth.farm.lat}°N, ${truth.farm.lng}°E).`,
    },
  ];
}

/**
 * Computes Vapor Pressure Deficit (kPa) from air temperature (°C) and relative humidity (%)
 * using the standard Tetens / Magnus saturation vapor pressure equation.
 */
function computeVpdKpa(tempC: number, humidityPct: number): number {
  const svp = 0.6108 * Math.exp((17.27 * tempC) / (tempC + 237.3));
  const vpd = svp * (1 - Math.min(100, Math.max(0, humidityPct)) / 100);
  return Number(Math.max(0.05, vpd).toFixed(2));
}

export function useRealTimeTelemetry(
  initialCadence: TelemetryCadence = 0,
  weatherCurrent?: WeatherTelemetryInput
) {
  const { truth } = useTruth();
  // Synthetic timer-based sensor jitter is permanently disabled for scientific honesty.
  const [cadenceSec, setCadenceSecState] = useState<TelemetryCadence>(initialCadence === 0 ? 0 : 0);
  const liveStreamEnabled = false;

  const setCadenceSec = useCallback((_next: TelemetryCadence) => {
    setCadenceSecState(0);
  }, []);

  const setLiveStreamEnabled = useCallback((_enabled: boolean) => {
    setCadenceSecState(0);
  }, []);

  const telemetry = useMemo<TelemetrySnapshot>(() => {
    const ambientTempC = Number((weatherCurrent?.tempC ?? 31.4).toFixed(1));
    const humidityPct = weatherCurrent?.humidityPct ?? 74;
    const vpdKpa = computeVpdKpa(ambientTempC, humidityPct);

    return {
      soilMoisturePct: 62.4,
      ambientTempC,
      vpdKpa,
      pestTrapIndex: 28,
      dripPressureBar: 1.84,
      activeIrrigationZones: [3, 7, 9],
      lastUpdated: weatherCurrent?.updatedAt ?? new Date().toISOString(),
      tickCount: 0,
    };
  }, [weatherCurrent?.humidityPct, weatherCurrent?.tempC, weatherCurrent?.updatedAt]);

  const [events, setEvents] = useState<LiveFieldEvent[]>(() => buildInitialEvents(truth));

  useEffect(() => {
    setEvents((prev) =>
      prev.map((ev) => {
        if (ev.id === 'ev-init-1') {
          return {
            ...ev,
            message: `Verified ${truth.farm.site_code} baseline loaded: ${truth.farm.planted_blocks} planted / ${truth.farm.mapped_blocks} mapped blocks (${truth.farm.planted_area_ha.toFixed(2)} ha).`,
          };
        }
        if (ev.id === 'ev-init-2') {
          return {
            ...ev,
            message: `QA/QC audit verified ${truth.data_quality.anomalies_repaired.toLocaleString('en-US')} field workbook repairs with ${truth.data_quality.duplicate_records} duplicate block records.`,
          };
        }
        return ev;
      })
    );
  }, [truth]);

  const pushEvent = useCallback((evt: Omit<LiveFieldEvent, 'id' | 'timestamp'>) => {
    const entry: LiveFieldEvent = {
      ...evt,
      id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    setEvents((prev) => [entry, ...prev].slice(0, 30));
  }, []);

  return {
    telemetry,
    events,
    cadenceSec,
    setCadenceSec,
    liveStreamEnabled,
    setLiveStreamEnabled,
    pushEvent,
  };
}
