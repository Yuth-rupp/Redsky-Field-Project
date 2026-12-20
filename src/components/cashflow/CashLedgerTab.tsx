import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useFarmState } from '../../hooks/useFarmState';
import { formatSignedUsd, formatUsd } from '../../utils/calculations';

export const CashLedgerTab: React.FC = () => {
  const {
    cashflow,
    confidenceBand,
    cashLedger,
    addCashLedgerEntry,
    deleteCashLedgerEntry,
  } = useFarmState();

  const [ledgerDate, setLedgerDate] = useState('2026-10-20');
  const [ledgerType, setLedgerType] = useState<'INFLOW' | 'OUTFLOW'>('OUTFLOW');
  const [ledgerCat, setLedgerCat] = useState('Harvest Logistics');
  const [ledgerDesc, setLedgerDesc] = useState('');
  const [ledgerAmt, setLedgerAmt] = useState('');

  const handleAddLedger = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountUsd = Number(ledgerAmt);
    if (!ledgerDesc.trim() || Number.isNaN(amountUsd) || amountUsd <= 0) return;
    await addCashLedgerEntry({
      date: ledgerDate,
      type: ledgerType,
      category: ledgerCat,
      description: ledgerDesc.trim(),
      amountUsd,
    });
    setLedgerDesc('');
    setLedgerAmt('');
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Add Ledger Entry Form */}
      <form
        onSubmit={handleAddLedger}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] xl:col-span-4"
      >
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Record Treasury Cash Entry
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Fold realized receipts or off-cycle disbursements directly into monthly cashflow.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Date
            </label>
            <input
              type="date"
              value={ledgerDate}
              onChange={(e) => setLedgerDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Type
            </label>
            <select
              value={ledgerType}
              onChange={(e) => setLedgerType(e.target.value as 'INFLOW' | 'OUTFLOW')}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="OUTFLOW">Outflow (-)</option>
              <option value="INFLOW">Inflow (+)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
            Category
          </label>
          <input
            type="text"
            value={ledgerCat}
            onChange={(e) => setLedgerCat(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
            Description
          </label>
          <input
            type="text"
            value={ledgerDesc}
            onChange={(e) => setLedgerDesc(e.target.value)}
            placeholder="e.g., Cold-chain truck rental or spot buyer payment"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
            Amount (USD)
          </label>
          <input
            type="number"
            min={1}
            step={10}
            value={ledgerAmt}
            onChange={(e) => setLedgerAmt(e.target.value)}
            placeholder="2500"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>

        <button
          type="submit"
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#3085D2] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#256DB0]"
        >
          <Plus className="h-3.5 w-3.5" />
          Post Ledger Entry
        </button>
      </form>

      {/* Ledger & Monthly Table */}
      <div className="space-y-6 xl:col-span-8">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Posted Cash Ledger Entries ({cashLedger.length})
          </h2>
          {cashLedger.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              No custom entries posted yet. Add a receipt or expense on the left to adjust the treasury curve.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {cashLedger.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-slate-400">
                        {item.date}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {item.category}
                      </span>
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {item.description}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        item.type === 'INFLOW'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {item.type === 'INFLOW' ? '+' : '-'}
                      {formatUsd(item.amountUsd)}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteCashLedgerEntry(item.id)}
                      className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      aria-label="Delete entry"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            10-Month Treasury Schedule ({confidenceBand})
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Month</th>
                  <th className="px-2.5 py-2 text-right">Harvest (t)</th>
                  <th className="px-2.5 py-2 text-right">Cash Inflow</th>
                  <th className="px-2.5 py-2 text-right">Total Outflow</th>
                  <th className="px-2.5 py-2 text-right">Net Cash</th>
                  <th className="py-2 pl-2.5 text-right">Cumulative</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {cashflow.monthlyRows.map((r) => (
                  <tr key={r.month} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white">
                      {r.monthLabel}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {r.grossHarvestTonnes.toFixed(1)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatUsd(r.cashInflowUsd)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {formatUsd(r.totalOutflowUsd)}
                    </td>
                    <td
                      className={`px-2.5 py-2.5 text-right font-mono font-semibold tabular-nums ${
                        r.netCashflowUsd >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {formatSignedUsd(r.netCashflowUsd)}
                    </td>
                    <td className="py-2.5 pl-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {formatUsd(r.cumulativeCashUsd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
