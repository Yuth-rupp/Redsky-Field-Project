import React, { useMemo, useState } from 'react';
import { Camera, CheckCircle2, QrCode, Scale } from 'lucide-react';
import type { Stage8WeighIn } from '../data/scientificData';

interface QuickWeighInFormProps {
  validBlockIds: string[];
  onSubmit: (entry: Stage8WeighIn) => void;
  compact?: boolean;
}

interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<{ rawValue?: string }[]>;
}

interface WindowWithBarcode extends Window {
  BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
}

export const QuickWeighInForm: React.FC<QuickWeighInFormProps> = ({
  validBlockIds,
  onSubmit,
  compact = false,
}) => {
  const [blockId, setBlockId] = useState<string>(validBlockIds[0] ?? 'A01');
  const [kg, setKg] = useState<string>('');
  const [pickerCrew, setPickerCrew] = useState<string>('Crew 1');
  const [grade, setGrade] = useState<'A' | 'B' | 'Mixed'>('A');
  const [harvestDate, setHarvestDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState<string>('');
  const [scanStatus, setScanStatus] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const validSet = useMemo(() => new Set(validBlockIds.map((b) => b.toUpperCase())), [validBlockIds]);

  const supportsBarcode =
    typeof window !== 'undefined' && typeof (window as WindowWithBarcode).BarcodeDetector === 'function';

  const handleScanBlock = async () => {
    if (!supportsBarcode) {
      setScanStatus('BarcodeDetector unavailable in this browser — enter block ID manually below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const video = document.createElement('video');
      video.srcObject = stream;
      await video.play();
      const Detector = (window as WindowWithBarcode).BarcodeDetector!;
      const detector = new Detector({ formats: ['qr_code', 'code_128'] });
      const hits = await detector.detect(video);
      stream.getTracks().forEach((t) => t.stop());
      const value = hits[0]?.rawValue?.trim().toUpperCase();
      if (value && validSet.has(value)) {
        setBlockId(value);
        setScanStatus(`Matched block ${value} from barcode.`);
      } else if (value) {
        setScanStatus(`Scanned "${value}", not found in planted blocks — select manually.`);
      } else {
        setScanStatus('No barcode detected — hold steady or select block manually.');
      }
    } catch {
      setScanStatus('Camera access unavailable — select block ID manually.');
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedId = blockId.trim().toUpperCase();
    const weightNum = Number(kg);
    if (!validSet.has(cleanedId)) {
      setScanStatus(`Block "${cleanedId}" is not in the planted block list.`);
      return;
    }
    if (!Number.isFinite(weightNum) || weightNum <= 0) {
      setScanStatus('Enter a positive harvest weight in kg.');
      return;
    }
    onSubmit({
      blockId: cleanedId,
      actualHarvestKg: Math.round(weightNum),
      harvestDate,
      pickerCrew: pickerCrew.trim() || undefined,
      grade,
      notes: notes.trim() || undefined,
    });
    setSavedBanner(`Saved ${Math.round(weightNum).toLocaleString()} kg for ${cleanedId} (Grade ${grade}).`);
    setKg('');
    setNotes('');
    setScanStatus(null);
  };

  return (
    <form
      onSubmit={handleSave}
      className={`rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827] ${
        compact ? 'p-3.5' : 'p-4'
      }`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <Scale className="h-4 w-4 text-[#0072B2]" />
          <span>One-Handed Field Weigh-In</span>
        </div>
        <button
          type="button"
          onClick={handleScanBlock}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          {supportsBarcode ? <Camera className="h-4 w-4" /> : <QrCode className="h-4 w-4" />}
          <span>{supportsBarcode ? 'Scan QR / Barcode' : 'QR Scan (Manual Fallback)'}</span>
        </button>
      </div>

      <div className={`grid gap-3 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-5'}`}>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Block ID
          <input
            type="text"
            list="rs86-planted-blocks"
            value={blockId}
            onChange={(e) => setBlockId(e.target.value.toUpperCase())}
            placeholder="A01"
            className="mt-1 block min-h-[48px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-base font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
          <datalist id="rs86-planted-blocks">
            {validBlockIds.map((id) => (
              <option key={id} value={id} />
            ))}
          </datalist>
        </label>

        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Net Weight (kg)
          <input
            type="number"
            inputMode="numeric"
            min={1}
            step="1"
            value={kg}
            onChange={(e) => setKg(e.target.value)}
            placeholder="e.g. 4250"
            className="mt-1 block min-h-[48px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-base tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </label>

        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Picker / Crew
          <input
            type="text"
            value={pickerCrew}
            onChange={(e) => setPickerCrew(e.target.value)}
            placeholder="Crew 1"
            className="mt-1 block min-h-[48px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </label>

        <div className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Grade
          <div className="mt-1 grid grid-cols-3 gap-1.5" role="group" aria-label="Harvest grade">
            {(['A', 'B', 'Mixed'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGrade(g)}
                className={`min-h-[48px] rounded-lg border text-xs font-semibold transition-colors ${
                  grade === g
                    ? 'border-[#0072B2] bg-[#0072B2] text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Harvest Date
          <input
            type="date"
            value={harvestDate}
            onChange={(e) => setHarvestDate(e.target.value)}
            className="mt-1 block min-h-[48px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional note (e.g. damp pick, crate #4)"
          className="min-h-[44px] min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        />
        <button
          type="submit"
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#0072B2] px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#005a8c]"
        >
          <CheckCircle2 className="h-4 w-4" />
          Record Weigh-In
        </button>
      </div>

      {scanStatus && (
        <p className="mt-2 text-xs text-amber-700 dark:text-amber-300" role="status">
          {scanStatus}
        </p>
      )}
      {savedBanner && (
        <p className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-300" role="status">
          {savedBanner}
        </p>
      )}
    </form>
  );
};
