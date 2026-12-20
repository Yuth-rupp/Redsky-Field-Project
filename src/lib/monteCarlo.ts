export interface MonteCarloInput {
  /** Number of seeded simulations (default 10,000). */
  runs: number;
  /** Deterministic PRNG seed. */
  seed: number;
  /** Active planted area in hectares. */
  areaHa: number;
  /** Baseline expected gross yield (tonnes) before shocks. */
  baseGrossTonnes: number;
  /** Baseline blended farm-gate price ($/kg). */
  basePriceUsdKg: number;
  /** Baseline cull/spoilage fraction in [0, 0.5]. */
  baseCullFrac: number;
  /** Baseline total season operating cost (USD). */
  baseTotalCostUsd: number;
  /** Share of total cost linked to labor in [0, 1]. */
  laborCostShare: number;
  /** Share of total cost linked to inputs/fertilizer/fuel in [0, 1]. */
  inputCostShare: number;
  /** Yield lognormal/normal relative sigma (e.g., 0.28 for ±28% P10-P90 uncertainty). */
  yieldSigma: number;
  /** Price relative sigma (e.g., 0.16 for ±16% market price swing). */
  priceSigma: number;
  /** Yield-price correlation (typically negative -0.25 from market oversupply). */
  yieldPriceCorr: number;
  /** Optional yield-cull correlation (e.g., -0.15; stress hits both yield and quality). */
  yieldCullCorr?: number;
  /** Optional cost-FX correlation (e.g., 0.20). */
  inputFxCorr?: number;
  /** Cost inflation sigma (e.g., 0.08). */
  costSigma: number;
  /** Cull/pest extra loss absolute sigma (e.g., 0.04). */
  cullSigma: number;
  /** USD -> KHR reference FX rate. */
  fxKhrPerUsd: number;
  /** Opening treasury cash reserve for monthly drawdown tracking (defaults to $250k). */
  openingCashUsd?: number;
  /** Optional floor-price hedge coverage (0..1) and floor price ($/kg). */
  hedgeCoveragePct?: number;
  hedgeFloorUsdKg?: number;
}

export const DEFAULT_MONTE_CARLO_FX_KHR = 4080;

// Normalized 10-month seasonal timing profile (sums to 1.0) matching Red Sky 86 staggered planting/harvest cycle
const MONTHLY_REV_SHARES = [0, 0, 0.03, 0.08, 0.15, 0.22, 0.22, 0.16, 0.10, 0.04];
const MONTHLY_COST_SHARES = [0.14, 0.14, 0.13, 0.12, 0.11, 0.10, 0.09, 0.07, 0.06, 0.04];

export interface HistogramBin {
  binStartUsd: number;
  binEndUsd: number;
  midpointUsd: number;
  label: string;
  count: number;
  isLoss: boolean;
}

export interface TornadoBar {
  driver: string;
  lowLabel: string;
  highLabel: string;
  lowDeltaUsd: number;
  highDeltaUsd: number;
  swingUsd: number;
}

export interface BreakEvenCell {
  priceUsdKg: number;
  yieldTHa: number;
  netProfitUsd: number;
  roiPct: number;
  profitable: boolean;
}

export interface MonteCarloResult {
  runs: number;
  seed: number;
  fxKhrPerUsd: number;
  elapsedMs: number;
  meanNetUsd: number;
  stdNetUsd: number;
  p5Usd: number;
  p10Usd: number;
  p25Usd: number;
  p50Usd: number;
  p75Usd: number;
  p90Usd: number;
  p95Usd: number;
  p10Khr: number;
  p50Khr: number;
  p90Khr: number;
  cvar10Usd: number;
  probLossPct: number;
  probNegativeCashAnyMonthPct: number;
  p5CashLowPointUsd: number;
  requiredWorkingCapitalBufferUsd: number;
  probRoiAbove25Pct: number;
  breakEvenPriceUsdKg: number;
  breakEvenYieldTHa: number;
  hedgedProbLossPct: number | null;
  hedgedCvar10Usd: number | null;
  topVarianceDrivers: string[];
  histogram: HistogramBin[];
  tornado: TornadoBar[];
  breakEvenSurface: BreakEvenCell[];
  surfacePrices: number[];
  surfaceYieldsTHa: number[];
}

export interface AssumptionRecord {
  id: string;
  category: 'Agronomy' | 'Market' | 'Cost & Labor' | 'FX & Capital' | 'Risk Model';
  parameter: string;
  value: string;
  status: 'Verified Local' | 'DSSA Lab' | 'Market Ref' | 'Provisional';
  source: string;
  date: string;
  owner: string;
  confidence: 'High' | 'Medium' | 'Low';
  needsSource: boolean;
  sourceNote: string;
}

export interface DecisionModuleCard {
  id: 'working_capital' | 'idle_expansion' | 'price_hedge' | 'soil_remediation';
  title: string;
  verdict: 'Go' | 'Conditional' | 'Hold' | 'Recommended';
  headlineMetric: string;
  summary: string;
  detailLine: string;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussianPair(rng: () => number): [number, number] {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const mag = Math.sqrt(-2 * Math.log(u1));
  return [mag * Math.cos(2 * Math.PI * u2), mag * Math.sin(2 * Math.PI * u2)];
}

function percentile(sorted: Float64Array, p: number): number {
  const idx = Math.max(0, Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1))));
  return sorted[idx];
}

function formatK(v: number): string {
  const abs = Math.abs(v);
  const s = v < 0 ? '-' : '';
  return abs >= 1000 ? `${s}$${Math.round(abs / 1000)}k` : `${s}$${Math.round(abs)}`;
}

export function runMonteCarloSimulation(input: MonteCarloInput): MonteCarloResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const n = Math.max(200, Math.min(50000, Math.round(input.runs || 10000)));
  const rng = mulberry32(input.seed || 862026);
  const corr = Math.max(-0.85, Math.min(0.85, input.yieldPriceCorr));
  const corrComp = Math.sqrt(1 - corr * corr);
  const corrCull = Math.max(-0.85, Math.min(0.85, input.yieldCullCorr ?? -0.15));
  const corrCullComp = Math.sqrt(1 - corrCull * corrCull);
  const corrFx = Math.max(-0.85, Math.min(0.85, input.inputFxCorr ?? 0.2));
  const corrFxComp = Math.sqrt(1 - corrFx * corrFx);
  const openingCash = input.openingCashUsd ?? 250000;

  const salableBaseKg = Math.max(1, input.baseGrossTonnes * 1000 * (1 - input.baseCullFrac));
  const baseRevUsd = salableBaseKg * input.basePriceUsdKg;
  const baseNetUsd = baseRevUsd - input.baseTotalCostUsd;

  const netResults = new Float64Array(n);
  const hedgedResults = new Float64Array(n);
  const minCashResults = new Float64Array(n);
  const useHedge =
    typeof input.hedgeCoveragePct === 'number' &&
    input.hedgeCoveragePct > 0 &&
    typeof input.hedgeFloorUsdKg === 'number' &&
    input.hedgeFloorUsdKg > 0;
  const hedgeCov = Math.min(1, Math.max(0, input.hedgeCoveragePct ?? 0));
  const hedgeFloor = input.hedgeFloorUsdKg ?? 0;

  let sum = 0;
  let lossCount = 0;
  let negMonthCount = 0;
  let roi25Count = 0;
  let hedgedLossCount = 0;

  for (let i = 0; i < n; i++) {
    const [z1, z2] = gaussianPair(rng);
    const [z3, z4] = gaussianPair(rng);
    const [z5] = gaussianPair(rng);

    const zYield = z1;
    const zPrice = corr * z1 + corrComp * z2;
    const zCull = corrCull * z1 + corrCullComp * z4;
    const zCost = corrFx * z5 + corrFxComp * z3;

    const yieldMult = Math.max(0.25, Math.min(2.1, 1 + input.yieldSigma * zYield));
    const priceMult = Math.max(0.4, Math.min(1.9, 1 + input.priceSigma * zPrice));
    const costMult = Math.max(0.75, Math.min(1.5, 1 + input.costSigma * zCost));
    const cullFrac = Math.max(0.02, Math.min(0.45, input.baseCullFrac + input.cullSigma * zCull));

    const salableKg = input.baseGrossTonnes * 1000 * yieldMult * (1 - cullFrac);
    const priceKg = input.basePriceUsdKg * priceMult;
    const revUsd = salableKg * priceKg;
    const costUsd = input.baseTotalCostUsd * costMult;
    const netUsd = revUsd - costUsd;

    netResults[i] = netUsd;
    sum += netUsd;
    if (netUsd < 0) lossCount += 1;
    if (netUsd / Math.max(1, costUsd) >= 0.25) roi25Count += 1;

    // 10-month liquidity path tracking for negative cash & working-capital trough
    let cash = openingCash;
    let minCash = openingCash;
    let wentNegative = false;
    for (let m = 0; m < 10; m++) {
      cash += revUsd * MONTHLY_REV_SHARES[m] - costUsd * MONTHLY_COST_SHARES[m];
      if (cash < minCash) minCash = cash;
      if (cash < 0) wentNegative = true;
    }
    minCashResults[i] = minCash;
    if (wentNegative) negMonthCount += 1;

    if (useHedge) {
      const effectivePrice = hedgeCov * Math.max(priceKg, hedgeFloor) + (1 - hedgeCov) * priceKg;
      const hedgedNet = salableKg * effectivePrice - costUsd;
      hedgedResults[i] = hedgedNet;
      if (hedgedNet < 0) hedgedLossCount += 1;
    }
  }

  const meanNetUsd = sum / n;
  let varSum = 0;
  for (let i = 0; i < n; i++) {
    const d = netResults[i] - meanNetUsd;
    varSum += d * d;
  }
  const stdNetUsd = Math.sqrt(varSum / n);

  const sorted = Float64Array.from(netResults).sort();
  const sortedMinCash = Float64Array.from(minCashResults).sort();
  const p5CashLowPointUsd = Math.round(percentile(sortedMinCash, 0.05));
  const requiredWorkingCapitalBufferUsd = Math.max(0, Math.ceil(-p5CashLowPointUsd / 5000) * 5000);

  const cvarCutoff = Math.max(1, Math.floor(n * 0.1));
  let tailSum = 0;
  for (let i = 0; i < cvarCutoff; i++) tailSum += sorted[i];
  const cvar10Usd = Math.round(tailSum / cvarCutoff);

  let hedgedCvar10Usd: number | null = null;
  if (useHedge) {
    const sortedH = Float64Array.from(hedgedResults).sort();
    let hTail = 0;
    for (let i = 0; i < cvarCutoff; i++) hTail += sortedH[i];
    hedgedCvar10Usd = Math.round(hTail / cvarCutoff);
  }

  // 24 histogram bins clamped smoothly between P0.5 and P99.5
  const hMin = sorted[Math.floor(n * 0.005)];
  const hMax = sorted[Math.floor(n * 0.995)];
  const binCount = 24;
  const binWidth = Math.max(1, (hMax - hMin) / binCount);
  const counts = new Array<number>(binCount).fill(0);
  for (let i = 0; i < n; i++) {
    const idx = Math.max(0, Math.min(binCount - 1, Math.floor((netResults[i] - hMin) / binWidth)));
    counts[idx] += 1;
  }
  const histogram: HistogramBin[] = counts.map((count, i) => {
    const binStartUsd = hMin + i * binWidth;
    const binEndUsd = binStartUsd + binWidth;
    const midpointUsd = (binStartUsd + binEndUsd) / 2;
    return {
      binStartUsd: Math.round(binStartUsd),
      binEndUsd: Math.round(binEndUsd),
      midpointUsd: Math.round(midpointUsd),
      label: formatK(midpointUsd),
      count,
      isLoss: midpointUsd < 0,
    };
  });

  // One-at-a-time ±20% Tornado sensitivity (Phase 4 requirement)
  const evalNet = (yMult: number, pMult: number, cull: number, costUsd: number) =>
    input.baseGrossTonnes * 1000 * yMult * (1 - cull) * (input.basePriceUsdKg * pMult) - costUsd;

  const rawTornado: TornadoBar[] = [
    {
      driver: 'Harvest Yield (±20%)',
      lowLabel: '-20%',
      highLabel: '+20%',
      lowDeltaUsd: Math.round(evalNet(0.8, 1, input.baseCullFrac, input.baseTotalCostUsd) - baseNetUsd),
      highDeltaUsd: Math.round(evalNet(1.2, 1, input.baseCullFrac, input.baseTotalCostUsd) - baseNetUsd),
      swingUsd: 0,
    },
    {
      driver: 'Farm-Gate Price (±20%)',
      lowLabel: `$${(input.basePriceUsdKg * 0.8).toFixed(2)}`,
      highLabel: `$${(input.basePriceUsdKg * 1.2).toFixed(2)}`,
      lowDeltaUsd: Math.round(evalNet(1, 0.8, input.baseCullFrac, input.baseTotalCostUsd) - baseNetUsd),
      highDeltaUsd: Math.round(evalNet(1, 1.2, input.baseCullFrac, input.baseTotalCostUsd) - baseNetUsd),
      swingUsd: 0,
    },
    {
      driver: 'Total OPEX (±20%)',
      lowLabel: '+20%',
      highLabel: '-20%',
      lowDeltaUsd: Math.round(evalNet(1, 1, input.baseCullFrac, input.baseTotalCostUsd * 1.2) - baseNetUsd),
      highDeltaUsd: Math.round(evalNet(1, 1, input.baseCullFrac, input.baseTotalCostUsd * 0.8) - baseNetUsd),
      swingUsd: 0,
    },
    {
      driver: 'Input & Fuel (±20% share)',
      lowLabel: '+20%',
      highLabel: '-20%',
      lowDeltaUsd: Math.round(evalNet(1, 1, input.baseCullFrac, input.baseTotalCostUsd * (1 + input.inputCostShare * 0.2)) - baseNetUsd),
      highDeltaUsd: Math.round(evalNet(1, 1, input.baseCullFrac, input.baseTotalCostUsd * (1 - input.inputCostShare * 0.2)) - baseNetUsd),
      swingUsd: 0,
    },
    {
      driver: 'Labor Wages (±20% share)',
      lowLabel: '+20%',
      highLabel: '-20%',
      lowDeltaUsd: Math.round(evalNet(1, 1, input.baseCullFrac, input.baseTotalCostUsd * (1 + input.laborCostShare * 0.2)) - baseNetUsd),
      highDeltaUsd: Math.round(evalNet(1, 1, input.baseCullFrac, input.baseTotalCostUsd * (1 - input.laborCostShare * 0.2)) - baseNetUsd),
      swingUsd: 0,
    },
    {
      driver: 'Cull / Spoilage (±20% rel)',
      lowLabel: `${Math.round(Math.min(0.45, input.baseCullFrac * 1.2) * 100)}%`,
      highLabel: `${Math.round(Math.max(0.02, input.baseCullFrac * 0.8) * 100)}%`,
      lowDeltaUsd: Math.round(evalNet(1, 1, Math.min(0.45, input.baseCullFrac * 1.2), input.baseTotalCostUsd) - baseNetUsd),
      highDeltaUsd: Math.round(evalNet(1, 1, Math.max(0.02, input.baseCullFrac * 0.8), input.baseTotalCostUsd) - baseNetUsd),
      swingUsd: 0,
    },
  ];
  const tornado = rawTornado
    .map((b) => ({ ...b, swingUsd: Math.abs(b.highDeltaUsd - b.lowDeltaUsd) }))
    .sort((a, b) => b.swingUsd - a.swingUsd);

  const topVarianceDrivers = tornado.slice(0, 3).map((b) => b.driver);

  // Break-even Price × Yield 2D Surface
  const surfacePrices = [0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.15];
  const surfaceYieldsTHa = [3.0, 4.0, 5.0, 6.0, 7.0, 8.5, 10.0];
  const breakEvenSurface: BreakEvenCell[] = [];
  for (const price of surfacePrices) {
    for (const yTHa of surfaceYieldsTHa) {
      const salableKg = yTHa * input.areaHa * 1000 * (1 - input.baseCullFrac);
      const net = Math.round(salableKg * price - input.baseTotalCostUsd);
      const roi = Number(((net / Math.max(1, input.baseTotalCostUsd)) * 100).toFixed(1));
      breakEvenSurface.push({
        priceUsdKg: price,
        yieldTHa: yTHa,
        netProfitUsd: net,
        roiPct: roi,
        profitable: net >= 0,
      });
    }
  }

  const p10Usd = Math.round(percentile(sorted, 0.1));
  const p50Usd = Math.round(percentile(sorted, 0.5));
  const p90Usd = Math.round(percentile(sorted, 0.9));

  const breakEvenPriceUsdKg = Number((input.baseTotalCostUsd / salableBaseKg).toFixed(2));
  const breakEvenYieldTHa = Number(
    (
      input.baseTotalCostUsd /
      Math.max(1, input.areaHa * 1000 * (1 - input.baseCullFrac) * input.basePriceUsdKg)
    ).toFixed(2)
  );

  const elapsedMs = Number(
    ((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0).toFixed(1)
  );

  return {
    runs: n,
    seed: input.seed,
    fxKhrPerUsd: input.fxKhrPerUsd,
    elapsedMs,
    meanNetUsd: Math.round(meanNetUsd),
    stdNetUsd: Math.round(stdNetUsd),
    p5Usd: Math.round(percentile(sorted, 0.05)),
    p10Usd,
    p25Usd: Math.round(percentile(sorted, 0.25)),
    p50Usd,
    p75Usd: Math.round(percentile(sorted, 0.75)),
    p90Usd,
    p95Usd: Math.round(percentile(sorted, 0.95)),
    p10Khr: Math.round(p10Usd * input.fxKhrPerUsd),
    p50Khr: Math.round(p50Usd * input.fxKhrPerUsd),
    p90Khr: Math.round(p90Usd * input.fxKhrPerUsd),
    cvar10Usd,
    probLossPct: Number(((lossCount / n) * 100).toFixed(1)),
    probNegativeCashAnyMonthPct: Number(((negMonthCount / n) * 100).toFixed(1)),
    p5CashLowPointUsd,
    requiredWorkingCapitalBufferUsd,
    probRoiAbove25Pct: Number(((roi25Count / n) * 100).toFixed(1)),
    breakEvenPriceUsdKg,
    breakEvenYieldTHa,
    hedgedProbLossPct: useHedge ? Number(((hedgedLossCount / n) * 100).toFixed(1)) : null,
    hedgedCvar10Usd,
    topVarianceDrivers,
    histogram,
    tornado,
    breakEvenSurface,
    surfacePrices,
    surfaceYieldsTHa,
  };
}

export function buildAssumptionRegister(args: {
  plantedAreaHa: number;
  basePriceUsdKg: number;
  costPerHaUsd: number;
  cullRatePct: number;
  fxKhrPerUsd: number;
  soilSavingsUsd: number;
  yieldSigma: number;
  priceSigma: number;
}): AssumptionRecord[] {
  return [
    {
      id: 'A-01',
      category: 'Agronomy',
      parameter: 'Planted Estate Area',
      value: `${args.plantedAreaHa.toFixed(2)} ha (98 / 113 blocks)`,
      status: 'Verified Local',
      source: 'data/raw/field_qaqc/QA_QC-Management_DNTY-UKMAC.xlsx',
      date: '2026-10-18',
      owner: 'GIS / Agronomy Lead',
      confidence: 'High',
      needsSource: false,
      sourceNote: 'Reconciled Phase 1 truth.json block inventory (15 idle blocks = 13.27 ha).',
    },
    {
      id: 'A-02',
      category: 'Agronomy',
      parameter: 'Yield Uncertainty Band (σ)',
      value: `±${Math.round(args.yieldSigma * 100)}% relative SD`,
      status: 'Provisional',
      source: '',
      date: '2026-10-18',
      owner: 'ML / Data Science',
      confidence: 'Low',
      needsSource: true,
      sourceNote: 'Reflects cross-zone transfer spread before Stage 8 local packhouse weigh-ins.',
    },
    {
      id: 'A-03',
      category: 'Market',
      parameter: 'Blended Farm-Gate Price',
      value: `$${args.basePriceUsdKg.toFixed(2)} / kg`,
      status: 'Market Ref',
      source: '',
      date: '2026-10-01',
      owner: 'Commercial Lead',
      confidence: 'Low',
      needsSource: true,
      sourceNote: 'Weighted Grade A / Grade B fresh chili quote — primary buyer contract pending.',
    },
    {
      id: 'A-04',
      category: 'Market',
      parameter: 'Market Price Volatility (σ)',
      value: `±${Math.round(args.priceSigma * 100)}% (correlated vs yield)`,
      status: 'Provisional',
      source: '',
      date: '2026-10-01',
      owner: 'Finance Lead',
      confidence: 'Low',
      needsSource: true,
      sourceNote: 'Negative correlation models regional supply gluts during peak harvest.',
    },
    {
      id: 'A-05',
      category: 'Market',
      parameter: 'Post-Harvest Cull / Spoilage',
      value: `${args.cullRatePct.toFixed(1)}%`,
      status: 'Provisional',
      source: '',
      date: '2026-10-01',
      owner: 'Packhouse Lead',
      confidence: 'Low',
      needsSource: true,
      sourceNote: 'Replace with actual packhouse reject % once Stage 8 sorting begins.',
    },
    {
      id: 'A-06',
      category: 'Cost & Labor',
      parameter: 'Total Season OPEX / ha',
      value: `$${Math.round(args.costPerHaUsd).toLocaleString()} / ha`,
      status: 'Market Ref',
      source: '',
      date: '2026-10-01',
      owner: 'Operations Lead',
      confidence: 'Low',
      needsSource: true,
      sourceNote: 'Includes drip/mulch, fertilizer, crop protection, labor, and harvest logistics.',
    },
    {
      id: 'A-07',
      category: 'Cost & Labor',
      parameter: 'Soil-Lab Input Savings',
      value: `$${Math.round(args.soilSavingsUsd).toLocaleString()}`,
      status: 'DSSA Lab',
      source: 'data/raw/references/DSSA_Soil_Lab_Report.pdf',
      date: '2026-09-01',
      owner: 'Agronomy Lead',
      confidence: 'Medium',
      needsSource: false,
      sourceNote: 'RUPP Fields A1/A2 pH 7.11–7.16 & Bray-II P 155–173 ppm; verify outer zones.',
    },
    {
      id: 'A-08',
      category: 'FX & Capital',
      parameter: 'USD / KHR Exchange Rate',
      value: `${args.fxKhrPerUsd.toLocaleString()} KHR / USD`,
      status: 'Market Ref',
      source: '',
      date: '2026-10-01',
      owner: 'Treasury',
      confidence: 'Medium',
      needsSource: true,
      sourceNote: 'Reference mid-market rate; attach NBC daily fixing for board filings.',
    },
    {
      id: 'A-09',
      category: 'Risk Model',
      parameter: 'Monte Carlo Simulation',
      value: '10,000 seeded runs (monthly liquidity + CVaR @ 10%)',
      status: 'Verified Local',
      source: 'src/lib/monteCarlo.ts (Mulberry32 deterministic PRNG)',
      date: '2026-12-20',
      owner: 'Platform Engineering',
      confidence: 'High',
      needsSource: false,
      sourceNote: 'Executed off-main-thread in a Web Worker with ±20% Tornado sensitivity.',
    },
  ];
}

export function buildDecisionModules(args: {
  mc: MonteCarloResult;
  idleBlocks: number;
  idleAreaHa: number;
  expectedYieldTHa: number;
  costPerHaUsd: number;
  basePriceUsdKg: number;
  minTreasuryCashUsd: number;
  workingCapitalTroughMonth: string;
  soilSavingsUsd: number;
  hedgeFloorUsdKg: number;
  hedgeCoveragePct: number;
}): DecisionModuleCard[] {
  const { mc } = args;
  const recommendedCreditLine = Math.max(
    mc.requiredWorkingCapitalBufferUsd,
    Math.ceil((Math.abs(Math.min(0, args.minTreasuryCashUsd)) + Math.abs(Math.min(0, mc.cvar10Usd - mc.p50Usd)) * 0.25) / 5000) * 5000
  );

  const idleCapexUsd = Math.round(args.idleAreaHa * args.costPerHaUsd);
  const idleExpectedRevUsd = Math.round(args.idleAreaHa * args.expectedYieldTHa * 1000 * 0.9 * args.basePriceUsdKg);
  const idleNetUsd = idleExpectedRevUsd - idleCapexUsd;
  const idleRoiPct = Math.round((idleNetUsd / Math.max(1, idleCapexUsd)) * 100);

  const hedgedDeltaProb =
    mc.hedgedProbLossPct !== null
      ? Number((mc.probLossPct - mc.hedgedProbLossPct).toFixed(1))
      : 0;
  const hedgedCvarImprovement =
    mc.hedgedCvar10Usd !== null ? mc.hedgedCvar10Usd - mc.cvar10Usd : 0;

  const targetRemediationHa = 22;
  const remediationCostUsd = targetRemediationHa * 280;
  const upliftTonnes = targetRemediationHa * 0.65;
  const remediationGainUsd = Math.round(upliftTonnes * 1000 * args.basePriceUsdKg - remediationCostUsd);

  return [
    {
      id: 'working_capital',
      title: '1. Working Capital & Credit Line Sizing',
      verdict: mc.probNegativeCashAnyMonthPct > 35 ? 'Conditional' : 'Recommended',
      headlineMetric: formatK(recommendedCreditLine),
      summary: `Buffer covers ${args.workingCapitalTroughMonth} trough and 5th-percentile monthly cash low (${formatK(mc.p5CashLowPointUsd)}).`,
      detailLine: `Neg-cash month prob: ${mc.probNegativeCashAnyMonthPct}% · CVaR (worst 10%): ${formatK(mc.cvar10Usd)}`,
    },
    {
      id: 'idle_expansion',
      title: `2. Idle-Block Expansion (${args.idleBlocks} blocks · ${args.idleAreaHa.toFixed(2)} ha)`,
      verdict: idleRoiPct >= 25 && mc.probLossPct < 30 ? 'Go' : idleRoiPct > 0 ? 'Conditional' : 'Hold',
      headlineMetric: `${idleNetUsd >= 0 ? '+' : ''}${formatK(idleNetUsd)}`,
      summary:
        idleRoiPct >= 25
          ? `Marginal expansion clears +${idleRoiPct}% ROI hurdle once Stage 8 confirms local yields.`
          : `Wait for Stage 8 packhouse proof before deploying ${formatK(idleCapexUsd)} into reserve blocks.`,
      detailLine: `CAPEX: ${formatK(idleCapexUsd)} · Est. Revenue: ${formatK(idleExpectedRevUsd)} (${idleRoiPct}% ROI)`,
    },
    {
      id: 'price_hedge',
      title: `3. Off-Taker Floor Hedge (${Math.round(args.hedgeCoveragePct * 100)}% @ $${args.hedgeFloorUsdKg.toFixed(2)}/kg)`,
      verdict: hedgedDeltaProb >= 2 ? 'Recommended' : 'Conditional',
      headlineMetric: `${hedgedDeltaProb >= 0 ? '-' : ''}${Math.abs(hedgedDeltaProb)} pp loss risk`,
      summary: `Locking harvest share at a $${args.hedgeFloorUsdKg.toFixed(2)}/kg floor protects downside during peak-pick gluts.`,
      detailLine: `Loss prob: ${mc.probLossPct}% → ${mc.hedgedProbLossPct ?? mc.probLossPct}% · Tail CVaR +${formatK(hedgedCvarImprovement)}`,
    },
    {
      id: 'soil_remediation',
      title: '4. Acid-Soil Lime & Drainage Remediation',
      verdict: remediationGainUsd > 0 ? 'Go' : 'Hold',
      headlineMetric: `${remediationGainUsd >= 0 ? '+' : ''}${formatK(remediationGainUsd)}`,
      summary: 'Target dolomite lime & raised-bed drainage clearing on SoilGrids pH 5.7 / 34% clay outer zones (Z01, Z05, Z08).',
      detailLine: `Cost: ${formatK(remediationCostUsd)} (${targetRemediationHa} ha) · Soil lab savings kept: +${formatK(args.soilSavingsUsd)}`,
    },
  ];
}
