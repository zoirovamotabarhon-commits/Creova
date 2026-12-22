const fs = require('fs');
const path = require('path');

const localesDir = path.join(__dirname, '..', 'i18n', 'locales');
const languagesFile = path.join(__dirname, '..', 'i18n', 'languages.ts');
const baseFile = path.join(localesDir, 'en.json');

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`Invalid JSON: ${path.basename(file)}: ${error.message}`);
  }
}

function getLeaves(value, prefix = '') {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return prefix ? [[prefix, value]] : [];
  }
  return Object.entries(value).flatMap(([key, child]) => {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    return child && typeof child === 'object' && !Array.isArray(child)
      ? getLeaves(child, fullKey)
      : [[fullKey, child]];
  });
}

function placeholders(value) {
  return (String(value).match(/\{\{\s*[\w.-]+\s*\}\}/g) || [])
    .map((token) => token.replace(/\s/g, ''))
    .sort()
    .join('|');
}

const base = readJson(baseFile);
const baseEntries = getLeaves(base);
const baseKeys = new Set(baseEntries.map(([key]) => key));
const localeFiles = fs.readdirSync(localesDir).filter((file) => file.endsWith('.json'));
const languageSource = fs.readFileSync(languagesFile, 'utf8');
const languageCodes = [...languageSource.matchAll(/code:\s*["']([a-z]{2,3})["']/g)].map((m) => m[1]);
const expectedCodes = new Set(languageCodes);
const actualCodes = new Set(localeFiles.map((file) => path.basename(file, '.json')));
const errors = [];

for (const code of expectedCodes) {
  if (!actualCodes.has(code)) errors.push(`Missing locale file: ${code}.json`);
}
for (const code of actualCodes) {
  if (!expectedCodes.has(code)) errors.push(`Locale file not registered in languages.ts: ${code}.json`);
}

for (const file of localeFiles) {
  const code = path.basename(file, '.json');
  const locale = readJson(path.join(localesDir, file));
  const entries = getLeaves(locale);
  const localeMap = new Map(entries);
  const missing = [...baseKeys].filter((key) => !localeMap.has(key));
  const extra = [...localeMap.keys()].filter((key) => !baseKeys.has(key));

  for (const key of missing) errors.push(`${code}: missing key ${key}`);
  for (const key of extra) errors.push(`${code}: unexpected key ${key}`);

  for (const [key, sourceValue] of baseEntries) {
    if (!localeMap.has(key)) continue;
    const value = localeMap.get(key);
    if (typeof value !== 'string' || !value.trim()) {
      errors.push(`${code}: empty or non-string value for ${key}`);
      continue;
    }
    if (placeholders(value) !== placeholders(sourceValue)) {
      errors.push(`${code}: placeholder mismatch for ${key} (expected ${placeholders(sourceValue)}, got ${placeholders(value)})`);
    }
  }
}

if (errors.length) {
  console.error(`❌ i18n validation failed with ${errors.length} issue(s):`);
  for (const error of errors) console.error(` - ${error}`);
  process.exit(1);
}

console.log(`✅ i18n validation passed: ${actualCodes.size} locale(s), exact keys and placeholders.`);
