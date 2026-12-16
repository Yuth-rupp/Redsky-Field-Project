import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Sprout,
  Users,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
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
import { QuickStartBanner } from '../components/QuickStartBanner';
import type {
  CashflowResult,
  DensityMode,
  RoleFocus,
  ViewMode,
  WorkspaceId,
  YieldScenario,
  ZoneMetrics,
} from '../data/farmTypes';
import { formatSignedUsd, formatUsd } from '../utils/calculations';

interface ExecutiveCommandViewProps {
  cashflow: CashflowResult;
  zones: ZoneMetrics[];
  viewMode: ViewMode;
  darkMode: boolean;
  roleFocus: RoleFocus;
  onChangeRoleFocus: (role: RoleFocus) => void;
  density: DensityMode;
  onChangeDensity: (d: DensityMode) => void;
  yieldScenario: YieldScenario;
  onChangeYieldScenario: (s: YieldScenario) => void;
  simulateAllIdle: boolean;
  onToggleSimulateAllIdle: () => void;
  showTour: boolean;
  tourCompletedSteps: number[];
  onCompleteTourStep: (step: number) => void;
  onDismissTour: () => void;
  onSelectZone: (zone: ZoneMetrics) => void;
  onNavigate: (ws: WorkspaceId) => void;
}

export const ExecutiveCommandView: React.FC<ExecutiveCommandViewProps> = ({
  cashflow,
  zones,
  viewMode,
  darkMode,
  roleFocus,
  onChangeRoleFocus,
  density,
  onChangeDensity,
  yieldScenario,
  onChangeYieldScenario,
  simulateAllIdle,
  onToggleSimulateAllIdle,
  showTour,
  tourCompletedSteps,
  onCompleteTourStep,
  onDismissTour,
  onSelectZone,
  onNavigate,
}) => {
  const t = cashflow.totals;

  const isHighlighted = (roles: RoleFocus[]) =>
    roleFocus !== 'all' && roles.includes(roleFocus);
  const isDimmed = (roles: RoleFocus[]) =>
    roleFocus !== 'all' && !roles.includes(roleFocus);

  const zone1 = zones.find((z) => z.zone === 1);
  const zone7 = zones.find((z) => z.zone === 7);
  const zone9 = zones.find((z) => z.zone === 9);
  const z79Tonnes = ((zone7?.activeHarvestTonnes ?? 0) + (zone9?.activeHarvestTonnes ?? 0)).toFixed(1);
  const z79Share =
    t.grossHarvestTonnes > 0
      ? ((((zone7?.activeHarvestTonnes ?? 0) + (zone9?.activeHarvestTonnes ?? 0)) / t.grossHarvestTonnes) * 100).toFixed(1)
      : '34.2';

  const chartData = cashflow.monthlyRows.map((r) => ({
    month: r.monthLabel,
    inflow: Math.round(r.cashInflowUsd / 1000),
    outflow: Math.round(-r.totalOutflowUsd / 1000),
    treasury: Math.round(r.cumulativeCashUsd / 1000),
    opCum: Math.round(r.operatingCumCashUsd / 1000),
  }));

  const gridStroke = darkMode ? '#1e293b' : '#e2e8f0';
  const tickColor = darkMode ? '#94a3b8' : '#64748b';

  return (
    <div className="space-y-6">
      {/* Dismissible 4-Step Quick Start Tour */}
      {showTour && (
        <QuickStartBanner
          completedSteps={tourCompletedSteps}
          onCompleteStep={onCompleteTourStep}
          onDismiss={onDismissTour}
          onInspectZoneOne={() => zone1 && onSelectZone(zone1)}
          onNavigate={onNavigate}
        />
      )}

      {/* Role-Based Quick Focus Bar + Scenario Controls */}
      <div className="no-print flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">
            <Users className="h-3.5 w-3.5" />
            <span>Quick Focus:</span>
          </div>
          {(
            [
              { id: 'all', label: 'All Highlights' },
              { id: 'manager', label: 'Farm Manager' },
              { id: 'agronomist', label: 'Agronomist' },
              { id: 'finance', label: 'Finance / Treasury' },
            ] as { id: RoleFocus; label: string }[]
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onChangeRoleFocus(r.id)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                roleFocus === r.id
                  ? 'bg-[#0F3D2E] text-white dark:bg-emerald-600'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        {/* Quick Live Scenario Controls */}
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="font-medium">Layout</span>
            <select
              value={density}
              onChange={(e) => onChangeDensity(e.target.value as DensityMode)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#0F3D2E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="Double Row">Double Row (48k/ha)</option>
              <option value="Single Row">Single Row (36k/ha)</option>
            </select>
          </label>

          <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="font-medium">Yield</span>
            <select
              value={yieldScenario}
              onChange={(e) => onChangeYieldScenario(e.target.value as YieldScenario)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#0F3D2E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="Base">Base Case</option>
              <option value="Conservative">Conservative</option>
              <option value="Optimistic">Optimistic</option>
            </select>
          </label>

          <button
            type="button"
            onClick={onToggleSimulateAllIdle}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              simulateAllIdle
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-[#0F3D2E] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            <Sprout className="h-3.5 w-3.5" />
            <span>
              {simulateAllIdle ? '15 Idle Simulated (100 ha)' : 'Simulate +15 Idle Blocks'}
            </span>
          </button>
        </div>
      </div>

      {/* Top 4 Executive KPI Cards */}
      <section aria-label="Key performance metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Farm Scale"
          value={`${t.activeHa.toFixed(2)} ha Planted`}
          sublabel={`${t.activeBlocks} blocks · ~${(t.livePlantsCount / 1_000_000).toFixed(2)}M live plants`}
          statusText={t.remainingIdleBlocks > 0 ? `${t.idleHa.toFixed(2)} ha Idle Reserve` : 'Full 100 ha Active'}
          statusTone={t.remainingIdleBlocks > 0 ? 'teal' : 'emerald'}
          secondaryLine={`${t.remainingIdleBlocks} idle blocks`}
          highlighted={isHighlighted(['manager', 'agronomist'])}
          dimmed={isDimmed(['manager', 'agronomist'])}
          viewMode={viewMode}
          technicalNote="113 mapped blocks × 0.885 ha/block · 48k plants/ha Double Row"
          guide={{
            title: 'Farm Scale & Planted Area',
            what: 'Shows how many hectares and field blocks are actively growing Red Sky 86 F1 chilies vs. held in unplanted reserve.',
            why: 'Idle reserve land (13.27 ha across 15 blocks) represents immediate expansion capacity once early harvest cash arrives.',
            action: 'Use the "Simulate +15 Idle Blocks" toggle above or in the Block Explorer to model planting all 100 ha.',
            technicalFormula: 'Active_ha = N_active × (100 / 113); Live_Plants = Σ(Area_i × Density × Survival_i)',
          }}
        />

        <KpiCard
          title="Harvest Forecast"
          value={`${t.grossHarvestTonnes.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} t Gross`}
          sublabel={`${t.salableHarvestTonnes.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} t salable · ${t.yieldTonnesPerHa.toFixed(2)} t/ha avg`}
          statusText={t.actualLoggedBlocks > 0 ? `${t.actualLoggedBlocks} Actual Logged` : `Peak: ${t.peakHarvestMonth}`}
          statusTone="emerald"
          secondaryLine={`${t.peakHarvestTonnes} t peak mo`}
          highlighted={isHighlighted(['manager', 'agronomist'])}
          dimmed={isDimmed(['manager', 'agronomist'])}
          viewMode={viewMode}
          technicalNote="Tier 0 (45 obs) + Tier 1 H3 (22) + Tier 2 H2 (31) · 4% packhouse cull"
          guide={{
            title: 'Total Cycle Harvest Forecast',
            what: 'Total fresh chili tonnage expected across 5 staggered picks (75–135 DAT), plus salable tonnage after 4% packhouse culling.',
            why: 'Forecasted tonnage drives picking crew hiring, crate logistics, and monthly revenue inflows.',
            action: 'Log real harvest weights inside the 113-Block Explorer to automatically replace ML forecasts with scale tickets.',
            technicalFormula: 'Gross_kg = Σ(Live_Plants_i × 1.55 × YRI_i); Salable_kg = Gross_kg × (GradeA% + GradeB%)',
          }}
        />

        <KpiCard
          title="Net Operating Cash"
          value={formatSignedUsd(t.netCashflowUsd)}
          sublabel={`${t.netMarginPct.toFixed(1)}% margin · ${t.roiOnCostPct.toFixed(1)}% ROI`}
          statusText={`Payback: ${t.paybackMonth}`}
          statusTone={t.netCashflowUsd >= 0 ? 'emerald' : 'rose'}
          secondaryLine={`Inflow ${formatUsd(t.cashInflowUsd, true)}`}
          highlighted={isHighlighted(['finance', 'manager'])}
          dimmed={isDimmed(['finance', 'manager'])}
          viewMode={viewMode}
          technicalNote={`OPEX ${formatUsd(t.totalOutflowUsd)} ($${t.costPerHaUsd.toLocaleString()}/ha) · Break-even $${t.breakEvenPriceKg.toFixed(3)}/kg`}
          guide={{
            title: 'Net Operating Cash Flow',
            what: 'Total cash collected from graded Grade A & B chili sales minus all establishment, fertilizer, labor, picking, and overhead costs.',
            why: 'Measures full-cycle commercial profitability and confirms when early establishment expenses are fully paid back.',
            action: 'Open Cashflow & Stress Test to test buyer credit terms or wet-season price drops.',
            technicalFormula: 'Net_Cash = Σ(Cash_Inflow_t − Total_OPEX_t); ROI = Net_Cash / Total_OPEX',
          }}
        />

        <KpiCard
          title="Soil-Lab Savings"
          value={`${formatUsd(t.soilSavingsUsd)} Saved`}
          sublabel={`${t.soilAvoidedTonnes.toFixed(1)} t (-${t.soilAvoidedPct.toFixed(1)}%) Lime & Super-P cut`}
          statusText={t.soilSavingsUsd > 0 ? 'MAFF/GDA Lab Active' : 'Seed Guide Default'}
          statusTone={t.soilSavingsUsd > 0 ? 'teal' : 'amber'}
          secondaryLine="pH 7.11–7.16 · P 155–173 ppm"
          highlighted={isHighlighted(['agronomist', 'finance'])}
          dimmed={isDimmed(['agronomist', 'finance'])}
          viewMode={viewMode}
          technicalNote="RUPP/DSSA Lab #11/23: 95.4 t Lime + 34.7 t Super-P avoided"
          guide={{
            title: 'Soil-Lab Fertilizer Savings',
            what: 'Direct cash and dry-fertilizer tonnage saved by adapting the generic seed guide to actual MAFF/GDA soil lab results.',
            why: 'Our soil is already neutral-alkaline (pH 7.11–7.16) and very high in Phosphorus (155–173 ppm). Adding Lime or Super-P wastes cash and harms nutrient uptake.',
            action: 'Verify the full soil prescription in ML Yield & Soil Lab and prioritize KCl + foliar Ca(NO₃)₂.',
            technicalFormula: 'Saved_USD = (110 kg Lime × $0.14 + 40 kg Super-P × $0.38) per 1,000 m²',
          }}
        />
      </section>

      {/* Priority Action Feed (Traffic-Light Cards — No thick left borders) */}
      <section aria-label="Priority action feed" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Priority Action Feed
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Top 3 decisions requiring immediate attention across treasury, agronomy, and expansion
            </p>
          </div>
          <HelpPopover
            viewMode={viewMode}
            guide={{
              title: 'Priority Action Feed',
              what: 'Ranks the farm’s three highest-impact operational signals using traffic-light urgency levels.',
              why: 'Prevents executives from hunting through 113 blocks to spot cash shortfalls, failing zones, or growth opportunities.',
              action: 'Click the action link on any card to jump directly into the relevant workspace or zone drawer.',
            }}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* RED: Treasury Trough */}
          <div
            className={`flex flex-col justify-between rounded-xl border p-4 transition-all ${
              isHighlighted(['finance', 'manager'])
                ? 'border-rose-400 bg-rose-50/70 ring-2 ring-rose-500/15 dark:border-rose-700 dark:bg-rose-950/35'
                : 'border-rose-200/80 bg-rose-50/40 dark:border-rose-900/60 dark:bg-rose-950/20'
            } ${isDimmed(['finance', 'manager']) ? 'opacity-60' : ''}`}
          >
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-400">
                <AlertOctagon className="h-4 w-4 shrink-0" />
                <span>Action Needed · Treasury Trough</span>
              </div>
              <h3 className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
                Prepare $200k–$250k Working Capital
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                Bridge the{' '}
                <span className="font-mono font-bold tabular-nums text-rose-700 dark:text-rose-300">
                  {formatUsd(t.peakWorkingCapitalDeficitUsd)}
                </span>{' '}
                operating cash trough in <span className="font-semibold">{t.workingCapitalTroughMonth}</span> before October–November harvest inflows flip cashflow positive.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('cashflow')}
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:underline dark:text-rose-300"
            >
              <span>Review Treasury Buffer</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* AMBER: Agronomy Hotspots */}
          <div
            className={`flex flex-col justify-between rounded-xl border p-4 transition-all ${
              isHighlighted(['agronomist', 'manager'])
                ? 'border-amber-400 bg-amber-50/70 ring-2 ring-amber-500/15 dark:border-amber-700 dark:bg-amber-950/35'
                : 'border-amber-200/80 bg-amber-50/40 dark:border-amber-900/60 dark:bg-amber-950/20'
            } ${isDimmed(['agronomist', 'manager']) ? 'opacity-60' : ''}`}
          >
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-400">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Watch · Agronomy Hotspots</span>
              </div>
              <h3 className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
                Audit Zone 1 Survival &amp; Zones 8 / 10 Flower Drop
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                <span className="font-semibold">Zone 1</span> dropped to{' '}
                <span className="font-mono font-bold tabular-nums">77.9%</span> transplant survival, while{' '}
                <span className="font-semibold">Zones 8 &amp; 10</span> average only{' '}
                <span className="font-mono font-bold tabular-nums">7.5</span> fruits/plant due to flower abortion.
              </p>
            </div>
            <button
              type="button"
              onClick={() => zone1 && onSelectZone(zone1)}
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:underline dark:text-amber-300"
            >
              <span>Inspect Zone 1 Details</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* GREEN: Benchmark & Growth */}
          <div
            className={`flex flex-col justify-between rounded-xl border p-4 transition-all ${
              isHighlighted(['manager', 'agronomist', 'finance'])
                ? 'border-emerald-400 bg-emerald-50/70 ring-2 ring-emerald-500/15 dark:border-emerald-700 dark:bg-emerald-950/35'
                : 'border-emerald-200/80 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/20'
            }`}
          >
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Optimal · Benchmark &amp; Growth</span>
              </div>
              <h3 className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
                Replicate Zones 9 &amp; 7 · Plant 15 Idle Blocks
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                <span className="font-semibold">Zones 9 &amp; 7</span> produce{' '}
                <span className="font-mono font-bold tabular-nums">{z79Tonnes} t</span> ({z79Share}% of harvest). Reinvesting Nov cashflow into 15 idle blocks adds{' '}
                <span className="font-mono font-bold tabular-nums">+230.9 t</span> /{' '}
                <span className="font-mono font-bold tabular-nums">+$180.4k</span> revenue.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('blocks')}
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
            >
              <span>Explore 15 Idle Reserve Blocks</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Main Visual Split: 10-Month Cashflow Curve + Interactive 10-Zone Mini Heatmap */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* 10-Month Cashflow & Treasury Curve */}
        <div className="xl:col-span-7 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                10-Month Cashflow &amp; Treasury Reserve ($k USD)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Monthly cash inflows vs. field OPEX outflows with cumulative treasury line (incl. {formatUsd(t.openingCashUsd, true)} reserve)
              </p>
            </div>
            <HelpPopover
              viewMode={viewMode}
              guide={{
                title: '10-Month Cashflow & Treasury Curve',
                what: 'Compares monthly sales cash coming in (green bars), farming expenses going out (coral bars), and your running bank balance (dark teal line).',
                why: 'Because chilies take 75 days to first harvest, expenses hit in Jun–Sep while cash peaks in Nov–Dec. This chart proves your reserve stays positive.',
                action: 'Check that the teal Treasury Line stays above $0 in September. If not, adjust opening reserve or buyer payment terms in Cashflow.',
                technicalFormula: 'Treasury_t = Opening_Cash + Σ(Cash_Inflow_k − OPEX_k) for k=1..t',
              }}
            />
          </div>

          <div className="mt-4 h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${v}k`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                    borderColor: darkMode ? '#334155' : '#e2e8f0',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                  formatter={(value: number, name: string) => [
                    `$${value.toLocaleString()}k`,
                    name === 'inflow'
                      ? 'Cash Inflow'
                      : name === 'outflow'
                      ? 'OPEX Outflow'
                      : 'Treasury Balance',
                  ]}
                />
                <ReferenceLine y={0} stroke={darkMode ? '#475569' : '#94a3b8'} />
                <Bar dataKey="inflow" name="inflow" fill="#0D9488" radius={[4, 4, 0, 0]} maxBarSize={26} />
                <Bar dataKey="outflow" name="outflow" fill="#C84B31" radius={[0, 0, 4, 4]} maxBarSize={26} />
                <Line
                  type="monotone"
                  dataKey="treasury"
                  name="treasury"
                  stroke={darkMode ? '#34d399' : '#0F3D2E'}
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: darkMode ? '#34d399' : '#0F3D2E' }}
                  activeDot={{ r: 5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#0D9488]" />
                Cash Inflow
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#C84B31]" />
                OPEX Outflow
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-[#0F3D2E] dark:bg-emerald-400" />
                Cumulative Treasury ({formatUsd(t.endingCashUsd, true)} end)
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('cashflow')}
              className="font-semibold text-[#0F3D2E] hover:underline dark:text-emerald-400"
            >
              Open Full Cashflow Simulator →
            </button>
          </div>
        </div>

        {/* Interactive 10-Zone Mini Heatmap */}
        <div className="xl:col-span-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                10-Zone Farm Health Heatmap
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Click any zone to open its block roster, survival rate, and revenue drawer
              </p>
            </div>
            <HelpPopover
              viewMode={viewMode}
              guide={{
                title: '10-Zone Mini Heatmap',
                what: 'Summarizes all 113 blocks into 10 irrigation zones, color-coded by yield & survival health.',
                why: 'Odd zones (Category A) and Even zones (Category B) behave differently. This map lets you spot hotspots (Zones 1, 8, 10) vs. stars (Zones 7, 9) in 3 seconds.',
                action: 'Click any zone card to open the detail drawer and inspect individual blocks.',
              }}
            />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {zones.map((z) => {
              const toneStyles =
                z.status === 'benchmark'
                  ? 'border-emerald-300 bg-emerald-50/70 hover:border-emerald-500 dark:border-emerald-800 dark:bg-emerald-950/40'
                  : z.status === 'action'
                  ? 'border-rose-300 bg-rose-50/70 hover:border-rose-500 dark:border-rose-800 dark:bg-rose-950/40'
                  : z.status === 'watch'
                  ? 'border-amber-300 bg-amber-50/70 hover:border-amber-500 dark:border-amber-800 dark:bg-amber-950/40'
                  : 'border-slate-200 bg-slate-50/60 hover:border-[#0F3D2E] dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-emerald-500';

              const labelTone =
                z.status === 'benchmark'
                  ? 'text-emerald-800 dark:text-emerald-300'
                  : z.status === 'action'
                  ? 'text-rose-700 dark:text-rose-300'
                  : z.status === 'watch'
                  ? 'text-amber-800 dark:text-amber-300'
                  : 'text-slate-600 dark:text-slate-400';

              return (
                <button
                  key={z.zone}
                  type="button"
                  onClick={() => onSelectZone(z)}
                  className={`rounded-lg border p-3 text-left transition-all duration-150 ${toneStyles}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      Zone {z.zone}
                    </span>
                    <span className="font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      Cat {z.category}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums dark:text-white">
                    {z.activeHarvestTonnes.toFixed(1)} t
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                    <span>Surv {z.avgSurvivalPct.toFixed(0)}%</span>
                    <span>{z.avgMktFruits.toFixed(1)} fr/plt</span>
                  </div>
                  <div className={`mt-1.5 truncate text-[11px] font-semibold ${labelTone}`}>
                    {z.statusLabel}
                    {z.idleBlocks > 0 && z.status !== 'healthy' ? ` · ${z.idleBlocks} idle` : ''}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
