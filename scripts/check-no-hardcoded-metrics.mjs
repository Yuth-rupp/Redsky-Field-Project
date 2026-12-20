import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');

// Exempt raw data, isolated test fixtures, legacy Python server/pipeline, and the truth loader itself
const EXEMPT_PATH_PATTERNS = [
  /src[\\/]data[\\/]blocksRaw\.ts$/,
  /src[\\/]data[\\/]fixtures[\\/]/,
  /src[\\/]pipeline[\\/]/,
  /src[\\/]server[\\/]/,
  /src[\\/]lib[\\/]truthLoader\.ts$/,
];

// Gate 1: No INITIAL_TRUTH imports or identifiers inside UI components, views, or hooks (must use useTruth())
const UI_NO_INITIAL_TRUTH_DIRS = [
  /src[\\/]components[\\/]/,
  /src[\\/]views[\\/]/,
  /src[\\/]hooks[\\/]/,
];

// Hard-coded headline metrics that must come from public/artifacts/truth.json instead of source literals
const FORBIDDEN_PATTERNS = [
  { label: 'WorldVeg R² 0.948', regex: /\b0\.948\b/ },
  { label: 'WorldVeg 94.8%', regex: /\b94\.8%/ },
  { label: 'WorldVeg CV R² 0.9344', regex: /\b0\.9344\b/ },
  { label: 'MAE 1,110', regex: /\b1,?110\b/ },
  { label: 'Baseline MAE 6,265', regex: /\b6,?265\b/ },
  { label: 'Holdout 86.2%', regex: /\b86\.2%/ },
  { label: 'Within ±15% 50.3%', regex: /\b50\.3%/ },
  { label: 'Legacy rounded area 87.22 ha', regex: /\b87\.22\b/ },
  { label: 'Legacy rounded block area 0.89 ha', regex: /\b0\.89\s*ha\b/i },
  { label: 'Transfer P50 466 literal', regex: /\b466\b/ },
  { label: 'Transfer P10–P90 303–681', regex: /\b303[–-]681\b/ },
  { label: 'Transfer mean 5.34 t/ha', regex: /\b5\.34\b/ },
  { label: 'Legacy 5340 kg/ha fallback', regex: /\b5340\b/ },
  { label: 'Local baseline 1,805 t', regex: /\b1,?805(?:\.\d+)?\s*t\b/ },
  { label: 'Anomalies 1,597 literal', regex: /\b1,?597\b/ },
  { label: 'Soil avoided 130.1 t literal', regex: /\b130\.1\s*t\b/ },
  { label: 'Model 1 R² 0.97 literal', regex: /R²\s*[:=]?\s*0\.97\b/ },
  { label: 'Model 2 R² 0.69 literal', regex: /R²\s*[:=]?\s*0\.69\b/ },
  { label: 'External train R² 0.989', regex: /\b0\.989\b/ },
  { label: 'External train acc 94.1%', regex: /\b94\.1%/ },
  { label: 'Legacy soil savings $39.7k', regex: /\+?\$39\.7k\b/i },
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
const initialTruthViolations = [];

for (const filePath of files) {
  const rel = path.relative(ROOT, filePath);
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/);

  if (UI_NO_INITIAL_TRUTH_DIRS.some((re) => re.test(rel))) {
    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
      if (/\bINITIAL_TRUTH\b/.test(line)) {
        initialTruthViolations.push({
          file: rel,
          line: idx + 1,
          snippet: trimmed.slice(0, 120),
        });
      }
    });
  }

  if (EXEMPT_PATH_PATTERNS.some((re) => re.test(rel))) continue;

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

if (violations.length > 0 || initialTruthViolations.length > 0) {
  if (violations.length > 0) {
    console.error(`FAIL: Found ${violations.length} hard-coded headline metric(s) in src/:`);
    for (const v of violations) {
      console.error(`  ${v.file}:${v.line} [${v.rule}] -> ${v.snippet}`);
    }
  }
  if (initialTruthViolations.length > 0) {
    console.error(
      `FAIL: Found ${initialTruthViolations.length} direct INITIAL_TRUTH reference(s) in components/views/hooks (must use useTruth()):`
    );
    for (const v of initialTruthViolations) {
      console.error(`  ${v.file}:${v.line} -> ${v.snippet}`);
    }
  }
  process.exit(1);
}

console.log(
  `PASS: Zero hard-coded headline metrics and zero UI INITIAL_TRUTH imports found across ${files.length} source files.`
);
