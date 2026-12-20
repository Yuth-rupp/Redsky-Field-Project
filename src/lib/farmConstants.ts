import { INITIAL_BLOCKS } from '../data/blocksRaw';

const mappedBlocks = INITIAL_BLOCKS.length;
const plantedBlocks = INITIAL_BLOCKS.filter((b) => b.status === 'planted').length;
const idleBlocks = mappedBlocks - plantedBlocks;
const zonesCount = new Set(INITIAL_BLOCKS.map((b) => b.zone)).size;
const totalAreaHa = 100.0;
const haPerBlockExact = totalAreaHa / Math.max(1, mappedBlocks);
const haPerBlockFixture = INITIAL_BLOCKS[0]?.areaHa ?? 0.885;

/**
 * Single canonical farm constant derived directly from the block table (blocksRaw.ts).
 * All agronomic calculations and baseline counts derive from this object.
 */
export const FARM = {
  mappedBlocks,
  plantedBlocks,
  idleBlocks,
  zonesCount,
  totalAreaHa,
  haPerBlockExact,
  haPerBlockFixture,
  plantedAreaHa: Number((plantedBlocks * haPerBlockExact).toFixed(2)),
  idleAreaHa: Number((idleBlocks * haPerBlockExact).toFixed(2)),
  densityDoubleRow: 48000,
  densitySingleRow: 36000,
  workbookSheetsCount: 9,
} as const;
