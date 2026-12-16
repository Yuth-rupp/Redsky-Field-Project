import {
  AGRONOMIC_CONSTANTS,
  FERTILIZER_SCHEDULE_PER_1000M2,
} from '../data/farmData';
import type {
  BlockOverride,
  CashflowMonthRow,
  CashflowResult,
  CostBreakdownItem,
  DensityMode,
  FarmBlock,
  FinancialParameters,
  PaymentTerms,
  PricingMode,
  SensitivityRow,
  YieldScenario,
  ZoneMetrics,
} from '../data/farmTypes';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

export function formatMonthShort(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  return `${MONTH_NAMES[m - 1]} '${String(y).slice(-2)}`;
}

export function formatUsd(val: number, compact = false): string {
  const sign = val < 0 ? '-' : '';
  const abs = Math.abs(val);
  if (compact) {
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
    if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}k`;
  }
  return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
}

export function formatSignedUsd(val: number, compact = false): string {
  if (val > 0) return `+${formatUsd(val, compact)}`;
  return formatUsd(val, compact);
}

export function getScaleMultiplier(density: DensityMode, scenario: YieldScenario): number {
  const densMult =
    density === 'Double Row'
      ? 1.0
      : AGRONOMIC_CONSTANTS.densitySingleRow / AGRONOMIC_CONSTANTS.densityDoubleRow;
  const scenMult =
    scenario === 'Conservative'
      ? (1.5 * 0.85) / 1.55
      : scenario === 'Optimistic'
      ? (1.6 * 1.15) / 1.55
      : 1.0;
  return densMult * scenMult;
}

function addDaysToIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function toYearMonth(isoDate: string): string {
  return isoDate.slice(0, 7);
}

function getMonthSequence(startYm: string, endYm: string): string[] {
  const [sy, sm] = startYm.split('-').map(Number);
  const [ey, em] = endYm.split('-').map(Number);
  const out: string[] = [];
  let y = sy;
  let m = sm;
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

export interface CashflowEngineInput {
  blocks: FarmBlock[];
  overrides: Record<string, BlockOverride>;
  params: FinancialParameters;
  density: DensityMode;
  yieldScenario: YieldScenario;
  soilAdjusted: boolean;
  paymentTerms: PaymentTerms;
  pricingMode: PricingMode;
  simulateAllIdle: boolean;
}

export function computeFarmCashflow(input: CashflowEngineInput): CashflowResult {
  const {
    blocks,
    overrides,
    params,
    density,
    yieldScenario,
    soilAdjusted,
    paymentTerms,
    pricingMode,
    simulateAllIdle,
  } = input;

  const scale = getScaleMultiplier(density, yieldScenario);
  const haPerBlock = AGRONOMIC_CONSTANTS.haPerBlock;
  const thousandM2PerBlock = haPerBlock * 10.0;
  const plantsPerHa =
    density === 'Double Row'
      ? AGRONOMIC_CONSTANTS.densityDoubleRow
      : AGRONOMIC_CONSTANTS.densitySingleRow;

  const anyIdleSimulated =
    simulateAllIdle ||
    blocks.some((b) => b.status === 'idle' && overrides[b.id]?.simulatePlanting);

  const endPeriod =
    anyIdleSimulated || paymentTerms !== 'Spot Cash (0-Day)' ? '2027-04' : '2027-03';
  const months = getMonthSequence('2026-06', endPeriod);

  interface Bucket {
    blocksPlanted: number;
    haPlanted: number;
    spreadHa: number;
    catAKgBase: number;
    catBKgBase: number;
    idleKgBase: number;
    catAKgActual: number;
    catBKgActual: number;
    manure_m3: number;
    urea_kg: number;
    npk_kg: number;
    dap_kg: number;
    kcl_kg: number;
    lime_guide_kg: number;
    super_p_guide_kg: number;
  }

  const buckets: Record<string, Bucket> = {};
  for (const m of months) {
    buckets[m] = {
      blocksPlanted: 0,
      haPlanted: 0,
      spreadHa: 0,
      catAKgBase: 0,
      catBKgBase: 0,
      idleKgBase: 0,
      catAKgActual: 0,
      catBKgActual: 0,
      manure_m3: 0,
      urea_kg: 0,
      npk_kg: 0,
      dap_kg: 0,
      kcl_kg: 0,
      lime_guide_kg: 0,
      super_p_guide_kg: 0,
    };
  }

  let plantedBlocks = 0;
  let simulatedIdleBlocks = 0;
  let remainingIdleBlocks = 0;
  let livePlantsCount = 0;
  let actualLoggedBlocks = 0;

  let idleIdx = 0;
  for (const b of blocks) {
    const ov = overrides[b.id];
    const isPlanted = b.status === 'planted';
    const isIdleSim = b.status === 'idle' && (simulateAllIdle || Boolean(ov?.simulatePlanting));

    if (!isPlanted && !isIdleSim) {
      remainingIdleBlocks += 1;
      continue;
    }

    let pDate = b.plantingDate;
    if (isIdleSim) {
      pDate = addDaysToIso('2026-10-15', idleIdx % 14);
      idleIdx += 1;
      simulatedIdleBlocks += 1;
    } else {
      plantedBlocks += 1;
    }

    livePlantsCount += haPerBlock * plantsPerHa;

    const pm = toYearMonth(pDate);
    if (buckets[pm]) {
      buckets[pm].blocksPlanted += 1;
      buckets[pm].haPlanted += haPerBlock;
    }

    for (const f of FERTILIZER_SCHEDULE_PER_1000M2) {
      const am = toYearMonth(addDaysToIso(pDate, f.dat));
      if (buckets[am]) {
        buckets[am][f.item] += f.qty * thousandM2PerBlock;
      }
    }

    const hasActual = isPlanted && typeof ov?.actualHarvestKg === 'number' && ov.actualHarvestKg > 0;
    if (hasActual) actualLoggedBlocks += 1;

    const effectiveKg = hasActual ? ov!.actualHarvestKg! : b.harvestKgBase;

    AGRONOMIC_CONSTANTS.harvestPickDats.forEach((pdat, idx) => {
      const w = AGRONOMIC_CONSTANTS.harvestPickWeights[idx];
      const hm = toYearMonth(addDaysToIso(pDate, pdat));
      if (!buckets[hm]) return;
      if (isIdleSim) {
        buckets[hm].idleKgBase += effectiveKg * w;
      } else if (hasActual) {
        if (b.category === 'A') buckets[hm].catAKgActual += effectiveKg * w;
        else buckets[hm].catBKgActual += effectiveKg * w;
      } else if (b.category === 'A') {
        buckets[hm].catAKgBase += effectiveKg * w;
      } else {
        buckets[hm].catBKgBase += effectiveKg * w;
      }
    });
  }

  // 3-month active ha spread for crop protection and maintenance labor
  months.forEach((m, i) => {
    const ha = buckets[m].haPlanted;
    if (ha > 0) {
      for (const offset of [0, 1, 2]) {
        if (i + offset < months.length) {
          buckets[months[i + offset]].spreadHa += ha / 3.0;
        }
      }
    }
  });

  const isFlat = pricingMode === 'Flat Farm-Gate';
  const gradeAPct = isFlat ? 100.0 : params.gradeASharePct;
  const gradeBPct = isFlat ? 0.0 : params.gradeBSharePct;
  const shrinkPct = isFlat ? 0.0 : Math.max(0.0, 100.0 - gradeAPct - gradeBPct);

  const accruedRevArr: number[] = [];
  const rawMonthly: Omit<
    CashflowMonthRow,
    'cashInflowUsd' | 'accountsReceivableUsd' | 'netCashflowUsd' | 'cumulativeCashUsd' | 'operatingCumCashUsd'
  >[] = [];

  let totGradeAKg = 0;
  let totGradeBKg = 0;
  let totCullKg = 0;
  let totIdleKg = 0;
  let totDryFertActiveKg = 0;
  let totAvoidedKg = 0;

  months.forEach((m, i) => {
    const bk = buckets[m];
    const catAKg = bk.catAKgBase * scale + bk.catAKgActual;
    const catBKg = bk.catBKgBase * scale + bk.catBKgActual;
    const idleKg = bk.idleKgBase * scale;
    const grossKg = catAKg + catBKg + idleKg;

    const gradeAKg = grossKg * (gradeAPct / 100.0);
    const gradeBKg = grossKg * (gradeBPct / 100.0);
    const cullKg = grossKg * (shrinkPct / 100.0);
    const salableKg = gradeAKg + gradeBKg;

    totGradeAKg += gradeAKg;
    totGradeBKg += gradeBKg;
    totCullKg += cullKg;
    totIdleKg += idleKg;

    const accruedRev = gradeAKg * params.sellingPriceGradeA + gradeBKg * params.sellingPriceGradeB;
    accruedRevArr.push(accruedRev);

    const limeActiveKg = soilAdjusted ? 0.0 : bk.lime_guide_kg;
    const superPActiveKg = soilAdjusted ? 0.0 : bk.super_p_guide_kg;
    const baseChemKg = bk.urea_kg + bk.npk_kg + bk.dap_kg + bk.kcl_kg;
    const dryFertActiveKg = baseChemKg + limeActiveKg + superPActiveKg;
    const avoidedKg = soilAdjusted ? bk.lime_guide_kg + bk.super_p_guide_kg : 0.0;

    totDryFertActiveKg += dryFertActiveKg;
    totAvoidedKg += avoidedKg;

    const chemFertCost =
      bk.urea_kg * params.ureaCostKg +
      bk.npk_kg * params.npkCostKg +
      bk.dap_kg * params.dapCostKg +
      bk.kcl_kg * params.kclCostKg +
      limeActiveKg * params.limeCostKg +
      superPActiveKg * params.superPCostKg;
    const manureCost = bk.manure_m3 * params.manureCostM3;
    const seedNurseryCost = bk.haPlanted * params.seedNurseryHa;
    const landPrepCost = bk.haPlanted * params.landPrepMulchDripHa;
    const establishmentCost = seedNurseryCost + landPrepCost;
    const cropProtCost = bk.spreadHa * params.cropProtectionIrrigationHa;
    const maintLaborCost = bk.spreadHa * params.fieldMaintenanceLaborHa;
    const harvestLaborCost = grossKg * params.harvestPickingPackingKg;
    const fixedOverheadCost = i < 10 ? params.fixedMonthlyOverheadUsd : 0.0;

    const totalOutflow =
      chemFertCost +
      manureCost +
      establishmentCost +
      cropProtCost +
      maintLaborCost +
      harvestLaborCost +
      fixedOverheadCost;

    const soilSavingsUsd = soilAdjusted
      ? bk.lime_guide_kg * params.limeCostKg + bk.super_p_guide_kg * params.superPCostKg
      : 0.0;

    rawMonthly.push({
      month: m,
      monthLabel: formatMonthShort(m),
      blocksPlanted: bk.blocksPlanted,
      haPlanted: Number(bk.haPlanted.toFixed(4)),
      catATonnes: Number((catAKg / 1000).toFixed(2)),
      catBTonnes: Number((catBKg / 1000).toFixed(2)),
      idleTonnes: Number((idleKg / 1000).toFixed(2)),
      grossHarvestKg: Number(grossKg.toFixed(1)),
      grossHarvestTonnes: Number((grossKg / 1000).toFixed(2)),
      salableHarvestTonnes: Number((salableKg / 1000).toFixed(2)),
      accruedRevenueUsd: Number(accruedRev.toFixed(2)),
      totalOutflowUsd: Number(totalOutflow.toFixed(2)),
      soilSavingsUsd: Number(soilSavingsUsd.toFixed(2)),
      soilAvoidedTonnes: Number((avoidedKg / 1000).toFixed(2)),
      chemFertCostUsd: Number(chemFertCost.toFixed(2)),
      manureCostUsd: Number(manureCost.toFixed(2)),
      establishmentCostUsd: Number(establishmentCost.toFixed(2)),
      cropProtCostUsd: Number(cropProtCost.toFixed(2)),
      maintLaborCostUsd: Number(maintLaborCost.toFixed(2)),
      harvestLaborCostUsd: Number(harvestLaborCost.toFixed(2)),
      fixedOverheadCostUsd: Number(fixedOverheadCost.toFixed(2)),
    });
  });

  // Buyer payment terms schedule
  const cashInflowArr = new Array<number>(months.length).fill(0);
  if (paymentTerms === '15-Day Off-Taker Split') {
    for (let i = 0; i < months.length; i++) {
      cashInflowArr[i] += 0.5 * accruedRevArr[i];
      if (i + 1 < months.length) cashInflowArr[i + 1] += 0.5 * accruedRevArr[i];
      else cashInflowArr[i] += 0.5 * accruedRevArr[i];
    }
  } else if (paymentTerms === '30-Day Credit') {
    for (let i = 0; i < months.length; i++) {
      if (i + 1 < months.length) cashInflowArr[i + 1] += accruedRevArr[i];
      else cashInflowArr[i] += accruedRevArr[i];
    }
  } else {
    for (let i = 0; i < months.length; i++) {
      cashInflowArr[i] = accruedRevArr[i];
    }
  }

  let cumCash = params.openingCashUsd;
  let opCum = 0.0;
  let arBal = 0.0;
  let hasDippedNegative = false;
  let paybackMonth = 'Not Reached';

  const monthlyRows: CashflowMonthRow[] = rawMonthly.map((row, i) => {
    const inflow = cashInflowArr[i];
    arBal = Math.max(0.0, arBal + row.accruedRevenueUsd - inflow);
    const netCf = inflow - row.totalOutflowUsd;
    cumCash += netCf;
    opCum += netCf;

    if (opCum < -1.0) hasDippedNegative = true;
    if (hasDippedNegative && opCum >= 0.0 && paybackMonth === 'Not Reached') {
      paybackMonth = formatMonthLabel(row.month);
    }

    return {
      ...row,
      cashInflowUsd: Number(inflow.toFixed(2)),
      accountsReceivableUsd: Number(arBal.toFixed(2)),
      netCashflowUsd: Number(netCf.toFixed(2)),
      cumulativeCashUsd: Number(cumCash.toFixed(2)),
      operatingCumCashUsd: Number(opCum.toFixed(2)),
    };
  });

  const sumBy = (fn: (r: CashflowMonthRow) => number) =>
    monthlyRows.reduce((acc, r) => acc + fn(r), 0);

  const totGrossKg = sumBy((r) => r.grossHarvestKg);
  const totSalableKg = totGradeAKg + totGradeBKg;
  const totHa = sumBy((r) => r.haPlanted);
  const totAccruedRev = sumBy((r) => r.accruedRevenueUsd);
  const totCashInflow = sumBy((r) => r.cashInflowUsd);
  const totOutflow = sumBy((r) => r.totalOutflowUsd);
  const totNetCf = totCashInflow - totOutflow;

  const minOpRow = monthlyRows.reduce(
    (min, r) => (r.operatingCumCashUsd < min.operatingCumCashUsd ? r : min),
    monthlyRows[0]
  );
  const minTreasuryRow = monthlyRows.reduce(
    (min, r) => (r.cumulativeCashUsd < min.cumulativeCashUsd ? r : min),
    monthlyRows[0]
  );
  const peakHarvestRow = monthlyRows.reduce(
    (max, r) => (r.grossHarvestKg > max.grossHarvestKg ? r : max),
    monthlyRows[0]
  );

  const blendedGrossPrice = totGrossKg > 0 ? totAccruedRev / totGrossKg : 0;
  const blendedSalablePrice = totSalableKg > 0 ? totAccruedRev / totSalableKg : 0;
  const breakEvenPrice = totGrossKg > 0 ? totOutflow / totGrossKg : 0;
  const varCostKg = params.harvestPickingPackingKg;
  const fixedAndAreaCosts = totOutflow - totGrossKg * varCostKg;
  const netContribKg = blendedGrossPrice - varCostKg;
  const breakEvenTonnes =
    netContribKg > 0 ? fixedAndAreaCosts / netContribKg / 1000.0 : 0;
  const breakEvenYieldTHa = totHa > 0 ? breakEvenTonnes / totHa : 0;
  const yieldTHa = totHa > 0 ? totGrossKg / 1000.0 / totHa : 0;
  const yieldSafetyBuffer = breakEvenYieldTHa > 0 ? yieldTHa / breakEvenYieldTHa : 0;

  // 5x5 Sensitivity Matrix
  const deltas = [-0.2, -0.1, 0, 0.1, 0.2];
  const sensitivityMatrix: SensitivityRow[] = deltas.map((yD) => {
    const simKg = totGrossKg * (1 + yD);
    const simOutflow = fixedAndAreaCosts + simKg * varCostKg;
    const cells = deltas.map((pD) => {
      const simRev = totAccruedRev * (1 + yD) * (1 + pD);
      const simNet = simRev - simOutflow;
      const simMargin = simRev > 0 ? (simNet / simRev) * 100.0 : 0;
      return {
        yieldDeltaPct: Math.round(yD * 100),
        priceDeltaPct: Math.round(pD * 100),
        revenueUsd: Math.round(simRev),
        netCashUsd: Math.round(simNet),
        marginPct: Number(simMargin.toFixed(1)),
      };
    });
    const pct = Math.round(yD * 100);
    return {
      yieldDeltaPct: pct,
      yieldLabel: pct === 0 ? `Base Yield` : `${pct > 0 ? '+' : ''}${pct}% Yield`,
      tonnes: Number((simKg / 1000).toFixed(0)),
      cells,
    };
  });

  // Operating cost breakdown
  const harvestLaborTot = sumBy((r) => r.harvestLaborCostUsd);
  const establishmentTot = sumBy((r) => r.establishmentCostUsd);
  const fixedOverheadTot = sumBy((r) => r.fixedOverheadCostUsd);
  const chemFertTot = sumBy((r) => r.chemFertCostUsd);
  const maintLaborTot = sumBy((r) => r.maintLaborCostUsd);
  const cropProtTot = sumBy((r) => r.cropProtCostUsd);
  const manureTot = sumBy((r) => r.manureCostUsd);

  const safeShare = (v: number) => (totOutflow > 0 ? Number(((v / totOutflow) * 100).toFixed(1)) : 0);

  const costBreakdown: CostBreakdownItem[] = [
    {
      key: 'harvest',
      label: 'Picking & Packing Labor',
      amountUsd: Math.round(harvestLaborTot),
      sharePct: safeShare(harvestLaborTot),
      color: '#0F3D2E',
      plainNote: 'Variable harvest cost ($0.11/kg gross picked & sorted).',
    },
    {
      key: 'establishment',
      label: 'Seed, Mulch & Drip Setup',
      amountUsd: Math.round(establishmentTot),
      sharePct: safeShare(establishmentTot),
      color: '#0D9488',
      plainNote: 'Nursery seedlings ($320/ha) + mulch film & drip lines ($680/ha).',
    },
    {
      key: 'overhead',
      label: 'Fixed Farm Overhead',
      amountUsd: Math.round(fixedOverheadTot),
      sharePct: safeShare(fixedOverheadTot),
      color: '#334155',
      plainNote: 'Estate management, electricity, security & QA staff ($8.5k/mo).',
    },
    {
      key: 'chem_fert',
      label: 'Chemical Fertilizers',
      amountUsd: Math.round(chemFertTot),
      sharePct: safeShare(chemFertTot),
      color: '#059669',
      plainNote: soilAdjusted
        ? 'Soil-adjusted Urea, NPK, DAP & KCl (Lime & Super-P eliminated).'
        : 'Full Seed Guide program including Lime & Super-P.',
    },
    {
      key: 'maint',
      label: 'Field Maintenance Labor',
      amountUsd: Math.round(maintLaborTot),
      sharePct: safeShare(maintLaborTot),
      color: '#D97706',
      plainNote: 'Weeding, staking, pruning & canopy care ($660/ha over 3 months).',
    },
    {
      key: 'ipm',
      label: 'IPM & Irrigation Ops',
      amountUsd: Math.round(cropProtTot),
      sharePct: safeShare(cropProtTot),
      color: '#0284C7',
      plainNote: 'Pest scouting, foliar Ca(NO₃)₂ & drip fertigation ($540/ha).',
    },
    {
      key: 'manure',
      label: 'Organic Basal Manure',
      amountUsd: Math.round(manureTot),
      sharePct: safeShare(manureTot),
      color: '#C84B31',
      plainNote: 'Retained 2.5 m³/1,000 m² manure for silty-clay moisture retention.',
    },
  ].sort((a, b) => b.amountUsd - a.amountUsd);

  const idleAddedTonnes = Number((totIdleKg / 1000).toFixed(1));
  const idleAddedRevenueUsd = Math.round(totIdleKg * blendedGrossPrice);

  return {
    monthlyRows,
    sensitivityMatrix,
    costBreakdown,
    totals: {
      activeBlocks: plantedBlocks + simulatedIdleBlocks,
      plantedBlocks,
      simulatedIdleBlocks,
      remainingIdleBlocks,
      activeHa: Number(totHa.toFixed(2)),
      idleHa: Number((remainingIdleBlocks * haPerBlock).toFixed(2)),
      livePlantsCount: Math.round(livePlantsCount),
      grossHarvestTonnes: Number((totGrossKg / 1000).toFixed(1)),
      salableHarvestTonnes: Number((totSalableKg / 1000).toFixed(1)),
      gradeATonnes: Number((totGradeAKg / 1000).toFixed(1)),
      gradeBTonnes: Number((totGradeBKg / 1000).toFixed(1)),
      cullTonnes: Number((totCullKg / 1000).toFixed(1)),
      yieldTonnesPerHa: Number(yieldTHa.toFixed(2)),
      accruedRevenueUsd: Math.round(totAccruedRev),
      cashInflowUsd: Math.round(totCashInflow),
      totalOutflowUsd: Math.round(totOutflow),
      netCashflowUsd: Math.round(totNetCf),
      openingCashUsd: Math.round(params.openingCashUsd),
      endingCashUsd: Math.round(monthlyRows[monthlyRows.length - 1]?.cumulativeCashUsd ?? 0),
      minTreasuryCashUsd: Math.round(minTreasuryRow?.cumulativeCashUsd ?? 0),
      peakWorkingCapitalDeficitUsd: Math.round(Math.min(0, minOpRow?.operatingCumCashUsd ?? 0)),
      workingCapitalTroughMonth: minOpRow ? formatMonthLabel(minOpRow.month) : 'Sep 2026',
      paybackMonth,
      peakHarvestMonth: peakHarvestRow ? formatMonthLabel(peakHarvestRow.month) : 'Nov 2026',
      peakHarvestTonnes: Number(((peakHarvestRow?.grossHarvestKg ?? 0) / 1000).toFixed(1)),
      blendedGrossPriceKg: Number(blendedGrossPrice.toFixed(3)),
      blendedSalablePriceKg: Number(blendedSalablePrice.toFixed(3)),
      breakEvenPriceKg: Number(breakEvenPrice.toFixed(3)),
      breakEvenYieldTHa: Number(breakEvenYieldTHa.toFixed(2)),
      yieldSafetyBuffer: Number(yieldSafetyBuffer.toFixed(2)),
      costPerHaUsd: totHa > 0 ? Math.round(totOutflow / totHa) : 0,
      netProfitPerHaUsd: totHa > 0 ? Math.round(totNetCf / totHa) : 0,
      netMarginPct: totCashInflow > 0 ? Number(((totNetCf / totCashInflow) * 100).toFixed(1)) : 0,
      roiOnCostPct: totOutflow > 0 ? Number(((totNetCf / totOutflow) * 100).toFixed(1)) : 0,
      soilSavingsUsd: Math.round(sumBy((r) => r.soilSavingsUsd)),
      soilAvoidedTonnes: Number((totAvoidedKg / 1000).toFixed(1)),
      soilAvoidedPct: Number(
        ((100.0 * totAvoidedKg) / Math.max(totDryFertActiveKg + totAvoidedKg, 1.0)).toFixed(1)
      ),
      idleAddedTonnes,
      idleAddedRevenueUsd,
      actualLoggedBlocks,
    },
  };
}

export function computeZoneMetrics(
  blocks: FarmBlock[],
  overrides: Record<string, BlockOverride>,
  density: DensityMode,
  yieldScenario: YieldScenario,
  blendedGrossPriceKg: number,
  simulateAllIdle: boolean
): ZoneMetrics[] {
  const scale = getScaleMultiplier(density, yieldScenario);
  const zones = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  return zones.map((zone) => {
    const zBlocks = blocks.filter((b) => b.zone === zone);
    const planted = zBlocks.filter((b) => b.status === 'planted');
    const idle = zBlocks.filter((b) => b.status === 'idle');
    const simIdle = idle.filter((b) => simulateAllIdle || overrides[b.id]?.simulatePlanting);
    const remIdle = idle.filter((b) => !(simulateAllIdle || overrides[b.id]?.simulatePlanting));

    const activeHarvestKg =
      planted.reduce((s, b) => {
        const ov = overrides[b.id];
        if (typeof ov?.actualHarvestKg === 'number' && ov.actualHarvestKg > 0) {
          return s + ov.actualHarvestKg;
        }
        return s + b.harvestKgBase * scale;
      }, 0) +
      simIdle.reduce((s, b) => s + b.harvestKgBase * scale, 0);

    const idlePotentialKg = remIdle.reduce((s, b) => s + b.harvestKgBase * scale, 0);

    const avgSurvival =
      planted.length > 0
        ? planted.reduce((s, b) => s + b.survivalPct, 0) / planted.length
        : 90.0;
    const avgMktFruits =
      planted.length > 0
        ? planted.reduce((s, b) => s + b.mktFruits, 0) / planted.length
        : 0;
    const avgSfv =
      planted.length > 0
        ? planted.reduce((s, b) => s + b.sfvCm3, 0) / planted.length
        : 1.5;
    const avgYri =
      planted.length > 0
        ? planted.reduce((s, b) => s + b.yriPct, 0) / planted.length
        : 0;

    let status: ZoneMetrics['status'] = 'healthy';
    let statusLabel = 'On Track';
    let plainSummary = 'Consistent canopy vigor, survival, and projected fruit set.';

    if (zone === 9 || zone === 7) {
      status = 'benchmark';
      statusLabel = 'Top Benchmark';
      plainSummary =
        zone === 9
          ? 'Highest-yielding zone on the estate (27.2 mkt fruits/plant). Replicate irrigation & bed prep.'
          : 'Second highest producer (21.9 mkt fruits/plant). Together with Zone 9 delivers 34.2% of total harvest.';
    } else if (zone === 1) {
      status = 'action';
      statusLabel = 'Survival Alert';
      plainSummary =
        'Lowest 7-DAT transplant survival (77.9%) plus 4 unplanted blocks. Audit nursery hardening & drip pressure.';
    } else if (zone === 8 || zone === 10) {
      status = 'watch';
      statusLabel = 'Flower Drop Watch';
      plainSummary =
        'High survival (~91%) but severe fruit-set drop (7.5 mkt fruits/plant). Inspect pollination heat stress & boron/calcium.';
    } else if (remIdle.length > 0) {
      status = 'healthy';
      statusLabel = `${remIdle.length} Idle Reserve`;
      plainSummary = `Healthy planted blocks with ${remIdle.length} idle reserve blocks ready for catch-up expansion.`;
    }

    return {
      zone,
      category: zone % 2 === 1 ? 'A' : 'B',
      plantedBlocks: planted.length,
      idleBlocks: remIdle.length,
      simulatedIdleBlocks: simIdle.length,
      activeAreaHa: Number(((planted.length + simIdle.length) * AGRONOMIC_CONSTANTS.haPerBlock).toFixed(2)),
      idleAreaHa: Number((remIdle.length * AGRONOMIC_CONSTANTS.haPerBlock).toFixed(2)),
      avgSurvivalPct: Number(avgSurvival.toFixed(1)),
      avgMktFruits: Number(avgMktFruits.toFixed(1)),
      avgSfvCm3: Number(avgSfv.toFixed(2)),
      avgYriPct: Number(avgYri.toFixed(1)),
      activeHarvestTonnes: Number((activeHarvestKg / 1000).toFixed(1)),
      idlePotentialTonnes: Number((idlePotentialKg / 1000).toFixed(1)),
      grossRevenueUsd: Math.round(activeHarvestKg * blendedGrossPriceKg),
      status,
      statusLabel,
      plainSummary,
    };
  });
}

export interface WhatIfInputs {
  category: 'A' | 'B';
  areaHa: number;
  survivalPct: number;
  youngFruitsPerPlant: number;
  trueToTypePct: number;
  fruitLengthMm: number;
  fruitDiameterMm: number;
  density: DensityMode;
  blendedGrossPriceKg: number;
}

export interface WhatIfOutputs {
  mktFruitsPerPlant: number;
  singleFruitVolCm3: number;
  mktYieldVolCm3: number;
  yriPct: number;
  kgPerPlant: number;
  livePlants: number;
  predictedHarvestTonnes: number;
  estimatedRevenueUsd: number;
  estimatedOpexUsd: number;
  estimatedNetProfitUsd: number;
  marginPct: number;
  topLeverTip: string;
}

export function simulateWhatIfYield(inp: WhatIfInputs): WhatIfOutputs {
  const {
    category,
    areaHa,
    survivalPct,
    youngFruitsPerPlant,
    trueToTypePct,
    fruitLengthMm,
    fruitDiameterMm,
    density,
    blendedGrossPriceKg,
  } = inp;

  // Convert mm to cm for exact cone-approximation fruit volume formula: V = (pi/12) * D^2 * L
  const lengthCm = fruitLengthMm / 10.0;
  const diamCm = fruitDiameterMm / 10.0;
  const singleFruitVolCm3 = (Math.PI / 12.0) * diamCm * diamCm * lengthCm;

  // Category slight calibration factor mirroring empirical Cat A vs Cat B maturity sizing
  const catRetention = category === 'A' ? 1.0 : 1.02;
  const mktFruitsPerPlant = youngFruitsPerPlant * (trueToTypePct / 100.0) * catRetention;
  const mktYieldVolCm3 = mktFruitsPerPlant * singleFruitVolCm3;

  const yriRatio = mktYieldVolCm3 / AGRONOMIC_CONSTANTS.idealRefVolCm3;
  const yriPct = yriRatio * 100.0;
  const kgPerPlant = AGRONOMIC_CONSTANTS.guideYieldKgPerPlantBase * yriRatio;

  const plantsPerHa =
    density === 'Double Row'
      ? AGRONOMIC_CONSTANTS.densityDoubleRow
      : AGRONOMIC_CONSTANTS.densitySingleRow;
  const livePlants = Math.round(areaHa * plantsPerHa * (survivalPct / 100.0));
  const predictedHarvestKg = livePlants * kgPerPlant;
  const predictedHarvestTonnes = predictedHarvestKg / 1000.0;

  const priceKg = blendedGrossPriceKg > 0 ? blendedGrossPriceKg : 0.782;
  const estimatedRevenueUsd = predictedHarvestKg * priceKg;
  // Area-proportional OPEX (~$4,418/ha fixed+field soil-adjusted) + $0.11/kg picking
  const estimatedOpexUsd = areaHa * 4418 + predictedHarvestKg * 0.11;
  const estimatedNetProfitUsd = estimatedRevenueUsd - estimatedOpexUsd;
  const marginPct =
    estimatedRevenueUsd > 0 ? (estimatedNetProfitUsd / estimatedRevenueUsd) * 100.0 : 0;

  // Determine the single highest-impact agronomic recommendation
  let topLeverTip = '';
  if (survivalPct < 85) {
    const gainT = (predictedHarvestTonnes * (92 / Math.max(survivalPct, 1) - 1)).toFixed(1);
    topLeverTip = `Biggest Lever: Transplant Survival (${survivalPct}%). Raising 7-DAT survival to 92% via shade-net hardening & drip checks adds +${gainT} t immediately.`;
  } else if (youngFruitsPerPlant < 16) {
    const gainT = (predictedHarvestTonnes * (22 / Math.max(youngFruitsPerPlant, 1) - 1)).toFixed(1);
    topLeverTip = `Biggest Lever: Fruit Set (${youngFruitsPerPlant} fruits/plant). Reducing flower abortion to 22 fruits/plant with foliar Boron + Ca(NO₃)₂ boosts harvest by +${gainT} t.`;
  } else if (fruitDiameterMm < 10.0) {
    topLeverTip = `Biggest Lever: Fruit Diameter (${fruitDiameterMm.toFixed(1)} mm). Because volume scales with Diameter² (D²), adding just +1.5 mm via potassium (KCl) fertigation increases pod weight by +${(((Math.pow(fruitDiameterMm + 1.5, 2) / Math.pow(fruitDiameterMm, 2)) - 1) * 100).toFixed(0)}%.`;
  } else if (trueToTypePct < 85) {
    topLeverTip = `Biggest Lever: True-to-Type Quality (${trueToTypePct}%). Tightening thrips/mite IPM control lifts marketable fruit share and Grade-A packout.`;
  } else {
    topLeverTip = `Strong Agronomic Profile! At ${yriPct.toFixed(1)}% YRI (${(predictedHarvestTonnes / Math.max(areaHa, 0.1)).toFixed(1)} t/ha), focus on timely 5-pick harvesting and foliar Ca(NO₃)₂ to keep Grade-A share ≥ 88%.`;
  }

  return {
    mktFruitsPerPlant: Number(mktFruitsPerPlant.toFixed(2)),
    singleFruitVolCm3: Number(singleFruitVolCm3.toFixed(2)),
    mktYieldVolCm3: Number(mktYieldVolCm3.toFixed(2)),
    yriPct: Number(yriPct.toFixed(1)),
    kgPerPlant: Number(kgPerPlant.toFixed(3)),
    livePlants,
    predictedHarvestTonnes: Number(predictedHarvestTonnes.toFixed(2)),
    estimatedRevenueUsd: Math.round(estimatedRevenueUsd),
    estimatedOpexUsd: Math.round(estimatedOpexUsd),
    estimatedNetProfitUsd: Math.round(estimatedNetProfitUsd),
    marginPct: Number(marginPct.toFixed(1)),
    topLeverTip,
  };
}

export function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (v: string | number) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
