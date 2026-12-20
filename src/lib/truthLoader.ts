import rawTruth from '../../public/artifacts/truth.json';
import { TruthArtifactSchema, type TruthArtifact } from './truthSchema';

/**
 * Validated Single Source of Truth loaded from public/artifacts/truth.json.
 * Bundled synchronously for zero-flicker static mode, and re-validated at runtime via TruthProvider.
 */
export const INITIAL_TRUTH: TruthArtifact = TruthArtifactSchema.parse(rawTruth);

export function formatAreaHa(ha: number, decimals = 2): string {
  return `${ha.toFixed(decimals)} ha`;
}

export function formatTonnes(tonnes: number, decimals = 1): string {
  return `${tonnes.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} t`;
}

export function formatTonnesInt(tonnes: number): string {
  return `${Math.round(tonnes).toLocaleString('en-US')} t`;
}

export function formatUsd(amount: number): string {
  const abs = Math.abs(Math.round(amount)).toLocaleString('en-US');
  return amount < 0 ? `-$${abs}` : `$${abs}`;
}

export function formatNumber(value: number, decimals = 0): string {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}
