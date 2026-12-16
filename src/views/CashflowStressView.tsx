import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Database,
  HardDrive,
  PlusCircle,
  ShieldAlert,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { HelpPopover } from '../components/HelpPopover';
import { KpiCard } from '../components/KpiCard';
import { FINANCIAL_PRESETS } from '../data/farmData';
import type {
  CashflowResult,
  CashLedgerEntry,
  FinancialParameters,
  PaymentTerms,
  PresetKey,
  SensitivityCell,
  ViewMode,
} from '../data/farmTypes';
import { formatSignedUsd, formatUsd } from '../utils/calculations';

interface CashflowStressViewProps {
  cashflow: CashflowResult;
  activePreset: PresetKey;
  onSelectPreset: (preset: PresetKey) => void;
  params: FinancialParameters;
  onUpdateParams: (patch: Partial<FinancialParameters>) => void;
  paymentTerms: PaymentTerms;
  onChangePaymentTerms: (terms: PaymentTerms) => void;
  soilAdjusted: boolean;
  onToggleSoilAdjusted: () => void;
  cashLedger: CashLedgerEntry[];
  onAddLedgerEntry: (
    entry: Omit<CashLedgerEntry, 'id' | 'source' | 'createdAt'>
  ) => Promise<'postgresql' | 'local'>;
  isLiveConnected: boolean;
  viewMode: ViewMode;
  darkMode: boolean;
}

const LEDGER_CATEGORIES = [
  'Chili Sales (Grade A/B)',
  'Fertilizers & Soil Inputs',
  'Picking & Packing Labor',
  'Field Maintenance Labor',
  'Irrigation & IPM',
  'Fixed Overhead & Admin',
  'Working Capital Drawdown',
];

export const CashflowStressView: React.FC<CashflowStressViewProps> = ({
  cashflow,
  activePreset,
  onSelectPreset,
  params,
  onUpdateParams,
  paymentTerms,
  onChangePaymentTerms,
  soilAdjusted,
  onToggleSoilAdjusted,
  cashLedger,
  onAddLedgerEntry,
  isLiveConnected,
  viewMode,
  darkMode,
}) => {
  const [focusedCell, setFocusedCell] = useState<SensitivityCell | null>(null);
  const [ledgerDate, setLedgerDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [ledgerType, setLedgerType] = useState<'INFLOW' | 'OUTFLOW'>('INFLOW');
  const [ledgerCategory, setLedgerCategory] = useState(LEDGER_CATEGORIES[0]);
  const [ledgerDescription, setLedgerDescription] = useState('');
  const [ledgerAmount, setLedgerAmount] = useState('');
  const [submittingLedger, setSubmittingLedger] = useState(false);

  const t = cashflow.totals;

  const actualInflows = cashLedger
    .filter((e) => e.type === 'INFLOW')
    .reduce((sum, e) => sum + e.amountUsd, 0);
  const actualOutflows = cashLedger
    .filter((e) => e.type === 'OUTFLOW')
    .reduce((sum, e) => sum + e.amountUsd, 0);
  const actualNet = actualInflows - actualOutflows;

  const handleLedgerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(ledgerAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return;
    setSubmittingLedger(true);
    await onAddLedgerEntry({
      date: ledgerDate || new Date().toISOString().slice(0, 10),
      type: ledgerType,
      category: ledgerCategory,
      description: ledgerDescription.trim() || `${ledgerCategory} entry`,
      amountUsd: parsedAmount,
    });
    setLedgerDescription('');
    setLedgerAmount('');
    setSubmittingLedger(false);
  };

  const monthlyChartData = cashflow.monthlyRows.map((r) => ({
    month: r.monthLabel,
    inflow: Math.round(r.cashInflowUsd / 1000),
    outflow: Math.round(-r.totalOutflowUsd / 1000),
    treasury: Math.round(r.cumulativeCashUsd / 1000),
    operatingCum: Math.round(r.operatingCumCashUsd / 1000),
  }));

  const gridStroke = darkMode ? '#1e293b' : '#e2e8f0';
  const tickColor = darkMode ? '#94a3b8' : '#64748b';

  const priceDeltas = [-20, -10, 0, 10, 20];

  const getHeatmapTone = (netUsd: number, marginPct: number, isBase: boolean) => {
    if (netUsd < 0) {
      return 'bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-800';
    }
    if (isBase) {
      return 'bg-[#0F3D2E] text-white border-[#0F3D2E] dark:bg-emerald-600 dark:border-emerald-500';
    }
    if (marginPct >= 60) {
      return 'bg-emerald-100 text-emerald-950 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-800';
    }
    if (marginPct >= 45) {
      return 'bg-teal-50 text-teal-950 border-teal-200 dark:bg-teal-950/60 dark:text-teal-200 dark:border-teal-800';
    }
    return 'bg-amber-50 text-amber-950 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800';
  };

  return (
    <div className="space-y-6">
      {/* 1-Click Market Presets & Interactive Treasury Controls */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              1-Click Commercial Market Presets &amp; Treasury Controls
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Switch buyer pricing scenarios, payment lag terms, working capital reserve, and soil-lab fertilizer savings live
            </p>
          </div>
          <HelpPopover
            viewMode={viewMode}
            guide={{
              title: 'Market Presets & Treasury Controls',
              what: 'Lets you stress-test the entire 10-month farm P&L and bank balance against realistic Cambodian, Stress, Export, or Custom buyer contracts.',
              why: 'Commercial chili farming is sensitive to buyer payment delays (15–30 days) and wet-season price drops. Testing these prevents cash crunches.',
              action: 'Click "Conservative Stress ($0.64)" or move the Working Capital Reserve slider to verify your lowest cash balance stays safely positive.',
            }}
          />
        </div>

        {/* 4 Preset Buttons */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {(['benchmark', 'conservative', 'export', 'custom'] as PresetKey[]).map((key) => {
            const p = FINANCIAL_PRESETS[key];
            const active = activePreset === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectPreset(key)}
                className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all ${
                  active
                    ? 'border-[#0F3D2E] bg-emerald-50/50 ring-2 ring-[#0F3D2E]/15 dark:border-emerald-500 dark:bg-emerald-950/35'
                    : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {p.shortLabel}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[#0D9488] dark:text-teal-400">
                      {p.badgeText}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {p.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Interactive Controls Row */}
        <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 md:grid-cols-2 xl:grid-cols-4 dark:border-slate-800">
          {/* Buyer Credit Terms */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Buyer Credit Terms
            </label>
            <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              {(
                [
                  { id: 'Spot Cash (0-Day)', short: 'Spot 0d' },
                  { id: '15-Day Off-Taker Split', short: '15-Day' },
                  { id: '30-Day Credit', short: '30-Day' },
                ] as { id: PaymentTerms; short: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangePaymentTerms(opt.id)}
                  className={`rounded-md py-1.5 text-[11px] font-semibold transition-colors ${
                    paymentTerms === opt.id
                      ? 'bg-white text-[#0F3D2E] shadow-xs dark:bg-slate-900 dark:text-emerald-300'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {opt.short}
                </button>
              ))}
            </div>
          </div>

          {/* Opening Working-Capital Reserve Slider */}
          <div>
            <div className="flex items-center justify-between text-xs">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Starting Cash Reserve
              </label>
              <span className="font-mono font-bold text-[#0F3D2E] tabular-nums dark:text-emerald-400">
                {formatUsd(params.openingCashUsd)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={500000}
              step={10000}
              value={params.openingCashUsd}
              onChange={(e) => onUpdateParams({ openingCashUsd: Number(e.target.value) })}
              className="ag-slider mt-2.5 w-full"
            />
            <div className="mt-1 flex justify-between text-[10px] text-slate-500 tabular-nums">
              <span>$0</span>
              <span>Min bank: {formatUsd(t.minTreasuryCashUsd)}</span>
              <span>$500k</span>
            </div>
          </div>

          {/* Editable Grade A & B Price Inputs */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Grade A ($/kg)
              </label>
              <input
                type="number"
                min={0}
                max={5}
                step={0.02}
                value={params.sellingPriceGradeA}
                onChange={(e) =>
                  onUpdateParams({ sellingPriceGradeA: Math.max(0, parseFloat(e.target.value) || 0) })
                }
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 focus:border-[#0F3D2E] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Grade B ($/kg)
              </label>
              <input
                type="number"
                min={0}
                max={5}
                step={0.02}
                value={params.sellingPriceGradeB}
                onChange={(e) =>
                  onUpdateParams({ sellingPriceGradeB: Math.max(0, parseFloat(e.target.value) || 0) })
                }
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 focus:border-[#0F3D2E] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          {/* Soil-Lab Optimization Toggle */}
          <div className="flex flex-col justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Soil-Lab Fertilizer Program
            </span>
            <button
              type="button"
              onClick={onToggleSoilAdjusted}
              className={`mt-1.5 flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                soilAdjusted
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
              }`}
            >
              <span>{soilAdjusted ? 'Soil-Lab ON (-$26.5k)' : 'Soil-Lab OFF (Full Guide)'}</span>
              <CheckCircle2 className={`h-4 w-4 ${soilAdjusted ? 'text-emerald-600' : 'text-amber-500'}`} />
            </button>
          </div>
        </div>
      </section>

      {/* Top 4 Verified Financial KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Graded Cash Inflow"
          value={formatUsd(t.cashInflowUsd)}
          sublabel={`${t.salableHarvestTonnes.toLocaleString('en-US', { minimumFractionDigits: 1 })} t salable @ $${t.blendedSalablePriceKg.toFixed(3)}/kg`}
          statusText={`$${t.blendedGrossPriceKg.toFixed(3)}/kg gross`}
          statusTone="teal"
          secondaryLine={`${t.gradeATonnes}t A · ${t.gradeBTonnes}t B`}
          viewMode={viewMode}
          guide={{
            title: 'Graded Cash Inflow',
            what: 'Total cash collected after sorting fresh chilies into Grade A (88%), Grade B (8%), and 4% packhouse cull.',
            why: 'Reflects real commercial packhouse revenue rather than assuming 100% of gross picked weight sells at top grade.',
            action: 'Adjust Grade A/B prices above or switch to Export Contract to compare packhouse margins.',
          }}
        />

        <KpiCard
          title="Total Cycle OPEX"
          value={formatUsd(t.totalOutflowUsd)}
          sublabel={`${formatUsd(t.costPerHaUsd)}/ha · ${t.activeHa} ha active`}
          statusText={soilAdjusted ? `Saved ${formatUsd(t.soilSavingsUsd)}` : 'Soil Savings Off'}
          statusTone={soilAdjusted ? 'emerald' : 'amber'}
          secondaryLine={`Pick $${params.harvestPickingPackingKg.toFixed(2)}/kg`}
          viewMode={viewMode}
          guide={{
            title: 'Total Operating Expenditure (OPEX)',
            what: 'Sum of all 7 operating cost lines across Jun 2026 – Mar 2027: picking, establishment, overhead, fertilizers, field labor, IPM, and manure.',
            why: 'Allows strict per-hectare ($6.7k/ha) cost control against regional commercial chili benchmarks.',
            action: 'Toggle Soil-Lab Optimization off/on to verify the immediate $26,538 OPEX impact.',
          }}
        />

        <KpiCard
          title="Net Operating Cash & Ending Treasury"
          value={formatSignedUsd(t.netCashflowUsd)}
          sublabel={`Ending Cash w/ Reserve: ${formatUsd(t.endingCashUsd)}`}
          statusText={`Trough ${formatUsd(t.peakWorkingCapitalDeficitUsd)}`}
          statusTone={t.minTreasuryCashUsd >= 0 ? 'emerald' : 'rose'}
          secondaryLine={t.workingCapitalTroughMonth}
          viewMode={viewMode}
          guide={{
            title: 'Net Operating Cash & Treasury Trough',
            what: 'Net profit generated by the crop plus your ending bank balance after adding your starting reserve.',
            why: 'Even highly profitable farms fail if cash runs dry in September before harvest begins. Watch the peak drawdown figure closely.',
            action: 'Ensure Starting Cash Reserve exceeds the peak drawdown by at least $50k.',
          }}
        />

        <KpiCard
          title="Break-Even & Safety Buffer"
          value={`$${t.breakEvenPriceKg.toFixed(3)}/kg`}
          sublabel={`Break-Even Yield: ${t.breakEvenYieldTHa.toFixed(2)} t/ha`}
          statusText={`${t.yieldSafetyBuffer.toFixed(2)}× Safety Buffer`}
          statusTone={t.yieldSafetyBuffer >= 2 ? 'emerald' : 'amber'}
          secondaryLine={`vs ${t.yieldTonnesPerHa.toFixed(2)} t/ha`}
          viewMode={viewMode}
          technicalNote={`Margin ${t.netMarginPct.toFixed(1)}% · ROI ${t.roiOnCostPct.toFixed(1)}% · Payback ${t.paybackMonth}`}
          guide={{
            title: 'Break-Even Price & Yield Safety Buffer',
            what: 'The lowest selling price ($0.322/kg) or lowest yield (6.58 t/ha) at which the farm covers 100% of operating costs.',
            why: 'A 3.16× yield safety buffer means the farm could lose over two-thirds of its yield and still avoid an operating loss.',
            action: 'Share this ratio with lenders or investors to prove downside resilience.',
          }}
        />
      </section>

      {/* 10-Month Cashflow Chart + Operating Cost Breakdown */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* 10-Month Cashflow & Treasury Curve */}
        <div className="xl:col-span-7 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Monthly Cash Inflow, Outflow &amp; Cumulative Treasury ($k USD)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Payment Terms: <span className="font-semibold">{paymentTerms}</span> · Lowest Bank Balance:{' '}
                <span className={`font-mono font-bold tabular-nums ${t.minTreasuryCashUsd < 0 ? 'text-rose-600' : 'text-emerald-700 dark:text-emerald-400'}`}>
                  {formatUsd(t.minTreasuryCashUsd)}
                </span>
              </p>
            </div>
            <HelpPopover
              viewMode={viewMode}
              guide={{
                title: 'Monthly Cashflow & Cumulative Treasury',
                what: 'Visualizes monthly cash collections (teal bars), OPEX disbursements (terracotta bars), and your running bank balance (dark green line).',
                why: 'Switching from Spot Cash to 30-Day Credit shifts inflow bars right by one month, deepening working-capital needs.',
                action: 'Check the September–October trough whenever negotiating off-taker invoice terms.',
              }}
            />
          </div>

          <div className="mt-4 h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthlyChartData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="month" tick={{ fill: tickColor, fontSize: 11 }} axisLine={{ stroke: gridStroke }} tickLine={false} />
                <YAxis tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v}k`} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                    borderColor: darkMode ? '#334155' : '#e2e8f0',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                  formatter={(v: number, name: string) => [
                    `$${v.toLocaleString()}k`,
                    name === 'inflow'
                      ? 'Cash Inflow'
                      : name === 'outflow'
                      ? 'OPEX Outflow'
                      : 'Cumulative Treasury',
                  ]}
                />
                <ReferenceLine y={0} stroke={darkMode ? '#475569' : '#94a3b8'} />
                <Bar dataKey="inflow" fill="#0D9488" radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Bar dataKey="outflow" fill="#C84B31" radius={[0, 0, 4, 4]} maxBarSize={24} />
                <Line
                  type="monotone"
                  dataKey="treasury"
                  stroke={darkMode ? '#34d399' : '#0F3D2E'}
                  strokeWidth={2.5}
                  dot={{ r: 3.5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Operating Cost Breakdown Horizontal Bar Chart */}
        <div className="xl:col-span-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Operating Cost Breakdown ({formatUsd(t.totalOutflowUsd)})
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Share of total cycle OPEX across all 7 cost categories
              </p>
            </div>
            <HelpPopover
              viewMode={viewMode}
              guide={{
                title: 'Operating Cost Breakdown',
                what: 'Ranks all 7 farming cost categories from largest (Picking & Packing) to smallest (Organic Manure).',
                why: 'Over one-third of costs (34.1%) are variable picking & packing labor—meaning costs naturally shrink if harvest volume is lower.',
                action: 'Look for efficiencies in harvest crew productivity and keep Soil-Lab optimization enabled to hold chemical fertilizer share near 13.2%.',
              }}
            />
          </div>

          <div className="mt-4 h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={cashflow.costBreakdown}
                layout="vertical"
                margin={{ top: 4, right: 36, left: 6, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                <XAxis type="number" tick={{ fill: tickColor, fontSize: 11 }} axisLine={{ stroke: gridStroke }} tickLine={false} tickFormatter={(v) => `${v}%`} />
                <YAxis type="category" dataKey="label" width={145} tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                    borderColor: darkMode ? '#334155' : '#e2e8f0',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                  formatter={(_v: number, _n: string, props: { payload?: { amountUsd: number; sharePct: number } }) => [
                    `${formatUsd(props.payload?.amountUsd ?? 0)} (${props.payload?.sharePct ?? 0}%)`,
                    'Cost Line',
                  ]}
                />
                <Bar dataKey="sharePct" radius={[0, 6, 6, 0]} barSize={18}>
                  {cashflow.costBreakdown.map((item) => (
                    <Cell key={item.key} fill={item.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600 tabular-nums dark:border-slate-800 dark:text-slate-400">
            {cashflow.costBreakdown.map((c) => (
              <div key={c.key} className="flex items-center justify-between">
                <span className="truncate pr-2">{c.label}</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">
                  {c.sharePct}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive 5x5 Price x Yield Stress-Test Heatmap */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#C84B31]">
              <ShieldAlert className="h-4 w-4" />
              <span>Downside &amp; Upside Resilience Matrix</span>
            </div>
            <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
              Interactive 5×5 Price × Yield Stress-Test Heatmap (-20% to +20%)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Hover or click any scenario cell to inspect exact revenue, net cash, and operating margin — even worst-case -20% / -20% stays strongly profitable
            </p>
          </div>

          <HelpPopover
            viewMode={viewMode}
            guide={{
              title: '5×5 Price × Yield Stress-Test Heatmap',
              what: 'Tests 25 simultaneous combinations of market price swings (-20% to +20%) and farm yield swings (-20% to +20%).',
              why: 'Proves whether the business survives a simultaneous weather shock and wholesale price crash without losing money.',
              action: 'Click the top-left cell (-20% Yield / -20% Price) to verify worst-case profitability (+$361k / 40.0% margin in Benchmark).',
            }}
          />
        </div>

        {/* Highlighted Cell Detail Strip */}
        {(() => {
          const baseCell = cashflow.sensitivityMatrix[2]?.cells[2];
          const activeCell = focusedCell ?? baseCell;
          if (!activeCell) return null;
          return (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-800/50">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#0F3D2E] dark:text-emerald-400" />
                <span className="font-bold text-slate-900 dark:text-white">
                  {activeCell.yieldDeltaPct === 0 && activeCell.priceDeltaPct === 0
                    ? 'Base Scenario (0% Yield / 0% Price)'
                    : `Selected Stress: ${activeCell.yieldDeltaPct >= 0 ? '+' : ''}${activeCell.yieldDeltaPct}% Yield × ${activeCell.priceDeltaPct >= 0 ? '+' : ''}${activeCell.priceDeltaPct}% Price`}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                <span className="text-slate-600 dark:text-slate-300">
                  Revenue: <strong className="text-slate-900 dark:text-white">{formatUsd(activeCell.revenueUsd)}</strong>
                </span>
                <span className="text-slate-600 dark:text-slate-300">
                  Net Cash:{' '}
                  <strong className={activeCell.netCashUsd >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600'}>
                    {formatSignedUsd(activeCell.netCashUsd)}
                  </strong>
                </span>
                <span className="text-slate-600 dark:text-slate-300">
                  Margin: <strong className="text-slate-900 dark:text-white">{activeCell.marginPct.toFixed(1)}%</strong>
                </span>
              </div>
            </div>
          );
        })()}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[660px] border-separate border-spacing-1.5 text-center text-xs">
            <thead>
              <tr>
                <th className="py-2 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Yield \ Price Delta
                </th>
                {priceDeltas.map((pd) => (
                  <th key={pd} className="py-2 font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
                    {pd === 0 ? 'Base Price' : `${pd > 0 ? '+' : ''}${pd}% Price`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cashflow.sensitivityMatrix.map((row) => (
                <tr key={row.yieldDeltaPct}>
                  <td className="pr-2 text-left font-semibold text-slate-800 whitespace-nowrap dark:text-slate-200">
                    <div>{row.yieldLabel}</div>
                    <div className="font-mono text-[10px] font-normal text-slate-500 tabular-nums">
                      {row.tonnes.toLocaleString()} t gross
                    </div>
                  </td>
                  {row.cells.map((cell) => {
                    const isBase = cell.yieldDeltaPct === 0 && cell.priceDeltaPct === 0;
                    const isSelected =
                      focusedCell?.yieldDeltaPct === cell.yieldDeltaPct &&
                      focusedCell?.priceDeltaPct === cell.priceDeltaPct;
                    return (
                      <td key={cell.priceDeltaPct} className="p-0">
                        <button
                          type="button"
                          onMouseEnter={() => setFocusedCell(cell)}
                          onClick={() => setFocusedCell(cell)}
                          className={`w-full rounded-lg border px-2.5 py-2.5 transition-all ${getHeatmapTone(
                            cell.netCashUsd,
                            cell.marginPct,
                            isBase
                          )} ${isSelected ? 'ring-2 ring-[#0F3D2E] dark:ring-white scale-[1.02]' : ''}`}
                        >
                          <div className="font-mono text-xs font-bold tabular-nums">
                            {formatSignedUsd(cell.netCashUsd, true)}
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] opacity-85 tabular-nums">
                            {cell.marginPct.toFixed(1)}% margin
                          </div>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Actual Cash Ledger (POST /cashflow/ledger -> cash_ledger) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0F3D2E] dark:text-emerald-400">
              <Wallet className="h-4 w-4" />
              <span>Actual Treasury Book · cash_ledger ({isLiveConnected ? 'PostgreSQL Sync' : 'Local Session'})</span>
            </div>
            <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
              Cash Ledger Entries (POST /cashflow/ledger)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Record real buyer receipts or supplier payouts — persisted directly to PostgreSQL when connected or held safely in your local session
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-mono tabular-nums dark:border-slate-800 dark:bg-slate-800/60">
              <span className="text-emerald-700 dark:text-emerald-400">+{formatUsd(actualInflows)}</span>
              <span className="text-rose-600 dark:text-rose-400">-{formatUsd(actualOutflows)}</span>
              <span className="font-bold text-slate-900 dark:text-white">Net {formatSignedUsd(actualNet)}</span>
            </div>
            <HelpPopover
              viewMode={viewMode}
              guide={{
                title: 'Actual Cash Ledger (cash_ledger)',
                what: 'Lets finance officers log real-world cash inflows (chili invoices paid) and outflows (fertilizer, payroll, fuel) alongside the 10-month model.',
                why: 'Creates a single auditable ledger table in PostgreSQL (cash_ledger) that automatically falls back to local browser storage when offline.',
                action: 'Fill in date, type, category, description, and USD amount below and click "Record Ledger Entry".',
              }}
            />
          </div>
        </div>

        {/* Add-Entry Form */}
        <form
          onSubmit={handleLedgerSubmit}
          className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-12 dark:border-slate-800 dark:bg-slate-800/40"
        >
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Date
            </label>
            <input
              type="date"
              required
              value={ledgerDate}
              onChange={(e) => setLedgerDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-[#0F3D2E] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Cash Direction
            </label>
            <div className="mt-1 grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setLedgerType('INFLOW')}
                className={`rounded-md py-1.5 text-[11px] font-bold transition-colors ${
                  ledgerType === 'INFLOW'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                Inflow
              </button>
              <button
                type="button"
                onClick={() => setLedgerType('OUTFLOW')}
                className={`rounded-md py-1.5 text-[11px] font-bold transition-colors ${
                  ledgerType === 'OUTFLOW'
                    ? 'bg-[#C84B31] text-white'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                Outflow
              </button>
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Category
            </label>
            <select
              value={ledgerCategory}
              onChange={(e) => setLedgerCategory(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-[#0F3D2E] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {LEDGER_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Description / Invoice Ref
            </label>
            <input
              type="text"
              value={ledgerDescription}
              onChange={(e) => setLedgerDescription(e.target.value)}
              placeholder="e.g. Zone 9 Pick #1 — Phnom Penh Buyer"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-[#0F3D2E] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="lg:col-span-1">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              USD
            </label>
            <input
              type="number"
              required
              min={1}
              step="0.01"
              value={ledgerAmount}
              onChange={(e) => setLedgerAmount(e.target.value)}
              placeholder="5000"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs font-bold text-slate-900 focus:border-[#0F3D2E] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-end lg:col-span-2">
            <button
              type="submit"
              disabled={submittingLedger || !ledgerAmount}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F3D2E] px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-[#14533E] disabled:opacity-50"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>{submittingLedger ? 'Saving...' : 'Record Entry'}</span>
            </button>
          </div>
        </form>

        {/* Ledger Entries Table */}
        <div className="mt-4 overflow-x-auto">
          {cashLedger.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              No actual ledger entries recorded yet. Add your first chili receipt or supplier disbursement above to test live <code className="font-mono">POST /cashflow/ledger</code> persistence.
            </div>
          ) : (
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2 pr-3 font-semibold">Date</th>
                  <th className="py-2 pr-3 font-semibold">Type</th>
                  <th className="py-2 pr-3 font-semibold">Category</th>
                  <th className="py-2 pr-3 font-semibold">Description</th>
                  <th className="py-2 pr-3 font-semibold text-right">Amount (USD)</th>
                  <th className="py-2 font-semibold text-right">Persistence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {cashLedger.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 pr-3 font-mono text-slate-600 tabular-nums dark:text-slate-300">
                      {entry.date}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          entry.type === 'INFLOW'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {entry.type === 'INFLOW' ? (
                          <ArrowDownLeft className="h-3.5 w-3.5" />
                        ) : (
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        )}
                        {entry.type}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-800 dark:text-slate-200">
                      {entry.category}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">
                      {entry.description}
                    </td>
                    <td
                      className={`py-2.5 pr-3 text-right font-mono font-bold tabular-nums ${
                        entry.type === 'INFLOW'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {entry.type === 'INFLOW' ? '+' : '-'}
                      {formatUsd(entry.amountUsd)}
                    </td>
                    <td className="py-2.5 text-right">
                      <span
                        className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold ${
                          entry.source === 'postgresql'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {entry.source === 'postgresql' ? (
                          <Database className="h-3 w-3" />
                        ) : (
                          <HardDrive className="h-3 w-3" />
                        )}
                        {entry.source === 'postgresql' ? 'PostgreSQL' : 'Local Session'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
};
