import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');

// Exempt raw fixture/legacy-data/generated-schema directories and server/pipeline scripts
const EXEMPT_PATH_PATTERNS = [
  /src[\\/]data[\\/]blocksRaw\.ts$/,
  /src[\\/]data[\\/]fixtures[\\/]/,
  /src[\\/]pipeline[\\/]/,
  /src[\\/]server[\\/]/,
  /src[\\/]lib[\\/]truthLoader\.ts$/,
  /src[\\/]lib[\\/]reconciliation\.test\.ts$/,
];

// Hard-coded headline metrics that must come from public/artifacts/truth.json instead of UI source literals
const FORBIDDEN_PATTERNS = [
  { label: 'WorldVeg R² 0.948', regex: /\b0\.948\b/ },
  { label: 'WorldVeg CV R² 0.9344', regex: /\b0\.9344\b/ },
  { label: 'MAE 1,110', regex: /\b1,?110\b/ },
  { label: 'Baseline MAE 6,265', regex: /\b6,?265\b/ },
  { label: 'Holdout 86.2%', regex: /\b86\.2%/ },
  { label: 'Within ±15% 50.3%', regex: /\b50\.3%/ },
  { label: 'Legacy rounded area 87.22 ha', regex: /\b87\.22\b/ },
  { label: 'Transfer P50 466 t', regex: /\b466\s*t\b/ },
  { label: 'Transfer P10–P90 303–681', regex: /\b303[–-]681\b/ },
  { label: 'Transfer mean 5.34 t/ha', regex: /\b5\.34\b/ },
  { label: 'Local baseline 1,805 t', regex: /\b1,?805(?:\.\d+)?\s*t\b/ },
  { label: 'Anomalies 1,597 literal', regex: /\b1,?597\b/ },
  { label: 'Soil avoided 130.1 t literal', regex: /\b130\.1\s*t\b/ },
];

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, files);
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

const files = walk(SRC_DIR);
const violations = [];

for (const filePath of files) {
  const rel = path.relative(ROOT, filePath);
  if (EXEMPT_PATH_PATTERNS.some((re) => re.test(rel))) continue;

  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/);

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
    for (const rule of FORBIDDEN_PATTERNS) {
      if (rule.regex.test(line)) {
        violations.push({
          file: rel,
          line: idx + 1,
          rule: rule.label,
          snippet: trimmed.slice(0, 120),
        });
      }
    }
  });
}

if (violations.length > 0) {
  console.error(`FAIL: Found ${violations.length} hard-coded headline metric(s) in src/:`);
  for (const v of violations) {
    console.error(`  ${v.file}:${v.line} [${v.rule}] -> ${v.snippet}`);
  }
  process.exit(1);
}

console.log(`PASS: Zero hard-coded headline metrics found across ${files.length} source files.`);
