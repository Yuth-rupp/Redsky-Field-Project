import { useCallback, useEffect, useState } from 'react';
import { AGRONOMIC_CONSTANTS } from '../data/farmData';
import type { WeatherDayForecast, WeatherFeedState } from '../data/farmTypes';

function computeRisk(tempMax: number, humidity: number, precip: number): {
  score: number;
  level: 'Low' | 'Moderate' | 'High';
  reason: string;
} {
  let score = 18;
  const reasons: string[] = [];

  if (humidity >= 82) {
    score += 32;
    reasons.push('High humidity (>82%) favors anthracnose');
  } else if (humidity >= 72) {
    score += 16;
    reasons.push('Elevated canopy humidity');
  }

  if (precip >= 15) {
    score += 32;
    reasons.push(`Heavy rain (${precip.toFixed(1)}mm) delays picking`);
  } else if (precip >= 5) {
    score += 18;
    reasons.push(`Moderate rainfall (${precip.toFixed(1)}mm)`);
  }

  if (tempMax >= 35.5) {
    score += 22;
    reasons.push(`Heat stress (${tempMax.toFixed(1)}°C) risks flower drop`);
  } else if (tempMax >= 33) {
    score += 10;
    reasons.push('Warm midday peak');
  }

  const clamped = Math.min(98, Math.max(8, Math.round(score)));
  const level: 'Low' | 'Moderate' | 'High' =
    clamped >= 62 ? 'High' : clamped >= 38 ? 'Moderate' : 'Low';
  const reason =
    reasons.length > 0
      ? reasons[0]
      : 'Dry morning canopy · optimal picking window';

  return { score: clamped, level, reason };
}

function buildFallbackWeather(): WeatherFeedState {
  const baseDate = new Date();
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const fallbackPattern = [
    { max: 32.4, min: 23.8, precip: 4.2, rh: 74, et0: 4.6, wind: 11.4 },
    { max: 33.1, min: 24.1, precip: 11.8, rh: 81, et0: 4.2, wind: 13.8 },
    { max: 31.2, min: 23.5, precip: 18.4, rh: 85, et0: 3.7, wind: 15.2 },
    { max: 32.8, min: 23.9, precip: 2.1, rh: 70, et0: 4.9, wind: 10.6 },
    { max: 34.2, min: 24.6, precip: 0.4, rh: 66, et0: 5.3, wind: 9.8 },
    { max: 34.9, min: 24.9, precip: 0.0, rh: 63, et0: 5.5, wind: 10.2 },
    { max: 33.5, min: 24.2, precip: 6.5, rh: 76, et0: 4.5, wind: 12.1 },
  ];

  const daily: WeatherDayForecast[] = fallbackPattern.map((p, idx) => {
    const dt = new Date(baseDate.getTime() + idx * 86400000);
    const iso = dt.toISOString().slice(0, 10);
    const risk = computeRisk(p.max, p.rh, p.precip);
    return {
      date: iso,
      dayLabel: idx === 0 ? 'Today' : dayNames[dt.getDay()],
      tempMaxC: p.max,
      tempMinC: p.min,
      precipMm: p.precip,
      humidityPct: p.rh,
      et0Mm: p.et0,
      windKmh: p.wind,
      riskScore: risk.score,
      riskLevel: risk.level,
      riskReason: risk.reason,
    };
  });

  const today = daily[0];
  return {
    locationName: AGRONOMIC_CONSTANTS.siteCoordinates.name,
    latitude: AGRONOMIC_CONSTANTS.siteCoordinates.lat,
    longitude: AGRONOMIC_CONSTANTS.siteCoordinates.lng,
    source: 'seasonal-fallback',
    loading: false,
    lastFetched: new Date().toISOString(),
    current: {
      tempC: 31.6,
      humidityPct: today.humidityPct,
      precipMm: today.precipMm,
      windKmh: today.windKmh,
      et0Mm: today.et0Mm,
      harvestRiskScore: today.riskScore,
      harvestRiskLevel: today.riskLevel,
      fungalAlert:
        today.riskLevel === 'High'
          ? 'High anthracnose & Cercospora risk — deploy preventative copper/azoxystrobin spray.'
          : today.riskLevel === 'Moderate'
          ? 'Moderate humidity watch — prioritize morning picking (06:00–10:30) and clear furrows.'
          : 'Low fungal pressure — ideal conditions for Grade-A harvest & foliar Ca(NO₃)₂.',
      harvestWindowStatus:
        today.precipMm >= 10
          ? 'Caution: Wet canopy delays afternoon harvest'
          : 'Open: Dry harvest window across Zones 1–10',
    },
    daily,
  };
}

export function useWeatherFeed() {
  const [weather, setWeather] = useState<WeatherFeedState>(() => ({
    ...buildFallbackWeather(),
    loading: true,
  }));

  const fetchLiveWeather = useCallback(async () => {
    const { lat, lng } = AGRONOMIC_CONSTANTS.siteCoordinates;
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
      `&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,relative_humidity_2m_mean,et0_fao_evapotranspiration,wind_speed_10m_max` +
      `&timezone=Asia%2FPhnom_Penh&forecast_days=7`;

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);

    try {
      const res = await fetch(url, { signal: controller.signal });
      window.clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();

      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const dates: string[] = json.daily?.time ?? [];
      const daily: WeatherDayForecast[] = dates.map((d: string, idx: number) => {
        const dt = new Date(`${d}T00:00:00`);
        const maxC = Number(json.daily.temperature_2m_max?.[idx] ?? 32);
        const minC = Number(json.daily.temperature_2m_min?.[idx] ?? 24);
        const precip = Number(json.daily.precipitation_sum?.[idx] ?? 0);
        const rh = Number(json.daily.relative_humidity_2m_mean?.[idx] ?? 72);
        const et0 = Number(json.daily.et0_fao_evapotranspiration?.[idx] ?? 4.5);
        const wind = Number(json.daily.wind_speed_10m_max?.[idx] ?? 10);
        const risk = computeRisk(maxC, rh, precip);
        return {
          date: d,
          dayLabel: idx === 0 ? 'Today' : dayNames[dt.getDay()],
          tempMaxC: Number(maxC.toFixed(1)),
          tempMinC: Number(minC.toFixed(1)),
          precipMm: Number(precip.toFixed(1)),
          humidityPct: Math.round(rh),
          et0Mm: Number(et0.toFixed(1)),
          windKmh: Number(wind.toFixed(1)),
          riskScore: risk.score,
          riskLevel: risk.level,
          riskReason: risk.reason,
        };
      });

      if (daily.length === 0) throw new Error('Empty daily forecast');

      const curTemp = Number(json.current?.temperature_2m ?? daily[0].tempMaxC);
      const curRh = Math.round(Number(json.current?.relative_humidity_2m ?? daily[0].humidityPct));
      const curPrecip = Number(json.current?.precipitation ?? daily[0].precipMm);
      const curWind = Number(json.current?.wind_speed_10m ?? daily[0].windKmh);
      const curEt0 = daily[0].et0Mm;
      const curRisk = computeRisk(Math.max(curTemp, daily[0].tempMaxC), curRh, curPrecip + daily[0].precipMm * 0.5);

      setWeather({
        locationName: AGRONOMIC_CONSTANTS.siteCoordinates.name,
        latitude: lat,
        longitude: lng,
        source: 'open-meteo',
        loading: false,
        lastFetched: new Date().toISOString(),
        current: {
          tempC: Number(curTemp.toFixed(1)),
          humidityPct: curRh,
          precipMm: Number(curPrecip.toFixed(1)),
          windKmh: Number(curWind.toFixed(1)),
          et0Mm: curEt0,
          harvestRiskScore: curRisk.score,
          harvestRiskLevel: curRisk.level,
          fungalAlert:
            curRisk.level === 'High'
              ? `High anthracnose & fungal risk (${curRh}% RH · ${daily[0].precipMm}mm rain). Deploy preventative spray after picking.`
              : curRisk.level === 'Moderate'
              ? `Moderate moisture/heat watch (${curRisk.reason}). Prioritize Zones 7 & 9 morning picking.`
              : 'Low fungal pressure — optimal dry conditions for Grade-A packout & drip fertigation.',
          harvestWindowStatus:
            daily[0].precipMm >= 10
              ? 'Caution: Rain expected — shift harvest crews to 06:00–10:30'
              : 'Open: Favorable field harvest conditions across Zones 1–10',
        },
        daily,
      });
    } catch {
      window.clearTimeout(timer);
      setWeather(buildFallbackWeather());
    }
  }, []);

  useEffect(() => {
    fetchLiveWeather();
    const id = window.setInterval(fetchLiveWeather, 15 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [fetchLiveWeather]);

  return { weather, refreshWeather: fetchLiveWeather };
}
