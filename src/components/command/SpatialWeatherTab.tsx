import React from 'react';
import {
  CloudRain,
  Droplets,
  Gauge,
  Radio,
  RefreshCw,
  Thermometer,
  Wind,
} from 'lucide-react';
import { FarmSpatialMap } from '../FarmSpatialMap';
import { useFarmState } from '../../hooks/useFarmState';

export const SpatialWeatherTab: React.FC = () => {
  const { weather, refreshWeather, telemetry, liveEvents } = useFarmState();

  return (
    <div className="space-y-6">
      <FarmSpatialMap />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* 7-Day Open-Meteo Forecast */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                7-Day Agronomic Weather &amp; Fungal Risk (Open-Meteo DNTY)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {weather.locationName} · {weather.current.fungalAlert}
              </p>
            </div>
            <button
              type="button"
              onClick={() => refreshWeather()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${weather.loading ? 'animate-spin' : ''}`} />
              Refresh Forecast
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
            {weather.daily.map((d) => (
              <div
                key={d.date}
                className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/60"
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {d.dayLabel}
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                  {d.date.slice(5)}
                </div>
                <div className="mt-2.5 text-base font-bold tabular-nums text-slate-900 dark:text-white">
                  {d.tempMaxC}°{' '}
                  <span className="text-xs font-normal text-slate-400">/ {d.tempMinC}°</span>
                </div>
                <div className="mt-1.5 flex items-center gap-1 text-[11px] tabular-nums text-sky-600 dark:text-sky-400">
                  <CloudRain className="h-3 w-3" />
                  {d.precipMm} mm
                </div>
                <div className="mt-0.5 text-[10px] tabular-nums text-slate-500">
                  RH {d.humidityPct}% · ET0 {d.et0Mm}
                </div>
                <span
                  className={`mt-2 inline-block rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                    d.riskLevel === 'High'
                      ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                      : d.riskLevel === 'Moderate'
                      ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                      : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                  }`}
                >
                  {d.riskLevel} Risk
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Real Meteorological Conditions & Verified Audit Log */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] xl:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              DNTY Site Conditions
            </h2>
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                weather.source === 'open-meteo'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
              }`}
            >
              <Radio className="h-3 w-3" />
              {weather.source === 'open-meteo' ? 'Open-Meteo Live' : 'Verified Baseline'}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/60">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <Thermometer className="h-3.5 w-3.5 text-amber-500" />
                Ambient Temp
              </div>
              <div className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                {weather.current.tempC}°C
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/60">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <Droplets className="h-3.5 w-3.5 text-sky-500" />
                Humidity (RH)
              </div>
              <div className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                {weather.current.humidityPct}%
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/60">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <Wind className="h-3.5 w-3.5 text-emerald-500" />
                Computed VPD
              </div>
              <div className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                {telemetry.vpdKpa} kPa
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/60">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <Gauge className="h-3.5 w-3.5 text-rose-500" />
                Harvest Risk
              </div>
              <div className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                {weather.current.harvestRiskScore}/100
              </div>
            </div>
          </div>

          <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Verified Audit &amp; Session Log
            </div>
            <div className="mt-2 max-h-40 space-y-2 overflow-y-auto">
              {liveEvents.slice(0, 4).map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] dark:bg-slate-900/60"
                >
                  <div className="text-slate-700 dark:text-slate-200">{ev.message}</div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                    {new Date(ev.timestamp).toLocaleTimeString('en-GB')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
