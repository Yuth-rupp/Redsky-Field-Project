import type { EnrichedBlock, WeatherFeedState, ZoneMetrics } from '../data/farmTypes';

export interface OperationalDecisionModule {
  id: 'soil_amendment' | 'irrigation_fertigation' | 'pest_disease' | 'harvest_capacity';
  title: string;
  inputs: string;
  rule: string;
  output: string;
  why: string;
  verdict: 'Action Required' | 'Verified Savings' | 'On Track' | 'Watch';
  flags: string[];
}

export interface HarvestCapacityConfig {
  workersAvailable: number;
  kgPerWorkerPerDay: number;
  truckCount: number;
  tonnesPerTruck: number;
  packhouseLimitTonnesDay: number;
}

export const DEFAULT_CAPACITY_CONFIG: HarvestCapacityConfig = {
  workersAvailable: 45,
  kgPerWorkerPerDay: 95,
  truckCount: 2,
  tonnesPerTruck: 3.5,
  packhouseLimitTonnesDay: 6.0,
};

/**
 * 1. Soil Amendment Advisor (DSSA Lab vs SoilGrids-only coverage clearly flagged)
 */
export function buildSoilAmendmentAdvice(
  zones: ZoneMetrics[],
  soilSavingsUsd: number
): OperationalDecisionModule {
  const labVerifiedZones = zones.filter((z) => z.zone === 1); // Fields A1/A2 proxy in Zone 1
  const soilGridsOnlyZones = zones.filter((z) => z.zone !== 1);
  return {
    id: 'soil_amendment',
    title: 'Soil Amendment Advisor',
    inputs: `DSSA RUPP lab samples (Fields A1/A2: pH 7.11–7.16, Bray-II P 155–173 ppm) + SoilGrids 250m grid for ${soilGridsOnlyZones.length} outer zones.`,
    rule: 'Skip basal Lime when pH ≥ 6.5 and skip basal Super-P when Bray-II P ≥ 50 ppm; hold blanket lime where SoilGrids flags pH < 5.8 pending lab test.',
    output: `Eliminate excess Lime & Super-P on lab-verified fields ($${Math.round(soilSavingsUsd).toLocaleString()} avoided OPEX). Hold outer zones (${soilGridsOnlyZones.map((z) => `Z${String(z.zone).padStart(2, '0')}`).join(', ')}) for confirmatory composite sampling.`,
    why: 'Applying lime on neutral-alkaline soil (pH 7.1) locks out Zn/Fe micronutrients; relying solely on SoilGrids without lab checks risks mis-dosing.',
    verdict: 'Verified Savings',
    flags: [
      `Lab verified: ${labVerifiedZones.length} zone proxy (Fields A1/A2)`,
      'SoilGrids estimate only — lab confirmation needed for outer zones',
    ],
  };
}

/**
 * 2. Irrigation & Fertigation Planner (Open-Meteo 7d + 0–150 DAT growth schedule)
 */
export function buildIrrigationFertigationPlan(
  weather: WeatherFeedState,
  zones: ZoneMetrics[]
): OperationalDecisionModule {
  const rain7d = Number(weather.daily.reduce((s, d) => s + d.precipMm, 0).toFixed(1));
  const avgEt0 = weather.current.et0Mm || 4.1;
  const fertZones = zones
    .filter((z) => z.avgDat >= 10 && z.avgDat <= 95)
    .map((z) => `Z${String(z.zone).padStart(2, '0')} (${Math.round(z.avgDat)} DAT)`);
  const irrigateDaily = rain7d < 20;
  return {
    id: 'irrigation_fertigation',
    title: '7-Day Irrigation & Fertigation Plan',
    inputs: `Open-Meteo 7d rain ${rain7d} mm · ET₀ ${avgEt0.toFixed(1)} mm/day · ${weather.current.tempC}°C / ${weather.current.humidityPct}% RH.`,
    rule: 'Skip drip irrigation on days with ≥ 8 mm rain; apply Urea/NPK/KCl side-dress for zones in 10–95 DAT per 0–150 DAT growth standard.',
    output: irrigateDaily
      ? `Run morning drip cycles (~${Math.max(15, Math.round(avgEt0 * 10))} min/day) across active beds. Side-dress scheduled for ${fertZones.slice(0, 5).join(', ') || 'all active blocks'}.`
      : `Pause baseline drip during heavy rain (${rain7d} mm / 7d); flush furrows before resuming fertigation.`,
    why: 'Red Sky 86 flower/fruit set drops rapidly under root-zone waterlogging or midday deficit stress during 40–90 DAT.',
    verdict: irrigateDaily ? 'On Track' : 'Watch',
    flags: rain7d >= 25 ? ['Heavy rain forecast — drainage & leaching watch'] : ['Standard ET₀ drip schedule'],
  };
}

/**
 * 3. Pest & Disease Risk Advisor (block pest risk + weather thresholds)
 */
export function buildPestDiseaseRiskAdvice(
  blocks: EnrichedBlock[],
  weather: WeatherFeedState
): OperationalDecisionModule {
  const planted = blocks.filter((b) => b.effectiveStatus === 'planted');
  const highRisk = planted
    .filter((b) => b.pestRiskLevel === 'High' || b.pestRiskScore >= 55)
    .sort((a, b) => b.pestRiskScore - a.pestRiskScore);
  const fungalTrigger = weather.current.humidityPct >= 78 || weather.current.precipMm >= 5;
  const topIds = highRisk.slice(0, 6).map((b) => `${b.id}(${b.pestRiskScore})`);
  return {
    id: 'pest_disease',
    title: 'Pest & Disease Scouting Priority',
    inputs: `${planted.length} planted blocks · RH ${weather.current.humidityPct}% · Precip ${weather.current.precipMm} mm · Risk ${weather.current.harvestRiskLevel}.`,
    rule: 'Escalate scouting when block pest score ≥ 55, OR when RH ≥ 78% / rain ≥ 5 mm increases anthracnose/bacterial wilt pressure.',
    output:
      highRisk.length > 0
        ? `${highRisk.length} block(s) flagged high priority: ${topIds.join(', ')}. Inspect undersides for thrips/mites and remove symptomatic fruit.`
        : `0 blocks above severe threshold; maintain routine weekly scouting.`,
    why: fungalTrigger
      ? 'Elevated humidity & wet canopy accelerate anthracnose (Colletotrichum) and soft-rot spread prior to picking.'
      : 'Moderate microclimate; proactive trap counts prevent vector-borne virus outbreaks.',
    verdict: highRisk.length > 0 || fungalTrigger ? 'Action Required' : 'On Track',
    flags: fungalTrigger ? ['Fungal weather threshold active (RH ≥ 78% or rain ≥ 5 mm)'] : ['Dry pick window favorable'],
  };
}

/**
 * 4. Harvest & Packhouse Capacity Planner
 */
export function buildHarvestCapacityPlan(
  zones: ZoneMetrics[],
  cfg: HarvestCapacityConfig = DEFAULT_CAPACITY_CONFIG
): OperationalDecisionModule {
  const activeHarvestTonnes = zones.reduce((s, z) => s + z.activeHarvestTonnes, 0);
  // Spread across typical 60-day peak picking window
  const avgDailyTonnes = Number((activeHarvestTonnes / 60).toFixed(2));
  const peakDailyTonnes = Number((avgDailyTonnes * 1.45).toFixed(2));
  const laborCapTonnes = Number(((cfg.workersAvailable * cfg.kgPerWorkerPerDay) / 1000).toFixed(2));
  const truckCapTonnes = Number((cfg.truckCount * cfg.tonnesPerTruck).toFixed(2));
  const bottleneck = Math.min(laborCapTonnes, truckCapTonnes, cfg.packhouseLimitTonnesDay);
  const overloaded = peakDailyTonnes > bottleneck;

  const flags: string[] = [];
  if (peakDailyTonnes > laborCapTonnes) flags.push(`Labor short at peak (${peakDailyTonnes} > ${laborCapTonnes} t/d)`);
  if (peakDailyTonnes > truckCapTonnes) flags.push(`Trucks short at peak (${peakDailyTonnes} > ${truckCapTonnes} t/d)`);
  if (peakDailyTonnes > cfg.packhouseLimitTonnesDay) {
    flags.push(`Packhouse over limit (${peakDailyTonnes} > ${cfg.packhouseLimitTonnesDay} t/d)`);
  }
  if (flags.length === 0) flags.push('All labor, truck & packhouse limits clear peak load');

  return {
    id: 'harvest_capacity',
    title: 'Harvest & Packhouse Capacity Planner',
    inputs: `Avg ${avgDailyTonnes} t/d · Peak ${peakDailyTonnes} t/d · ${cfg.workersAvailable} pickers (${laborCapTonnes} t/d) · ${cfg.truckCount} trucks (${truckCapTonnes} t/d) · Packhouse ${cfg.packhouseLimitTonnesDay} t/d.`,
    rule: 'Flag over-capacity whenever peak daily volume (1.45× mean over 60 pick days) exceeds min(labor, truck, packhouse).',
    output: overloaded
      ? `Peak bottleneck at ${bottleneck} t/d (deficit ${(peakDailyTonnes - bottleneck).toFixed(2)} t/d). Stagger Zone 7/9 picks or add temporary sorting shift.`
      : `Peak daily demand (${peakDailyTonnes} t/d) fits within ${bottleneck} t/d capacity.`,
    why: 'Unpicked ripe chilies over-soften in Pursat heat (>31°C), increasing Grade B/cull shrink directly.',
    verdict: overloaded ? 'Watch' : 'On Track',
    flags,
  };
}

export function buildAllOperationalDecisionModules(args: {
  zones: ZoneMetrics[];
  blocks: EnrichedBlock[];
  weather: WeatherFeedState;
  soilSavingsUsd: number;
  capacityConfig?: HarvestCapacityConfig;
}): OperationalDecisionModule[] {
  return [
    buildSoilAmendmentAdvice(args.zones, args.soilSavingsUsd),
    buildIrrigationFertigationPlan(args.weather, args.zones),
    buildPestDiseaseRiskAdvice(args.blocks, args.weather),
    buildHarvestCapacityPlan(args.zones, args.capacityConfig),
  ];
}
