const fs = require("node:fs");
const path = require("node:path");

const migrationsDir = path.join(process.cwd(), "supabase", "migrations");
const files = fs.readdirSync(migrationsDir).filter((file) => file.endsWith(".sql"));
const seen = new Map();
const errors = [];

for (const file of files) {
  const match = file.match(/^(\d{14})_(.+)\.sql$/);
  if (!match) {
    errors.push(`Invalid migration filename (expected 14-digit version): ${file}`);
    continue;
  }

  const [, version] = match;
  if (seen.has(version)) {
    errors.push(`Duplicate migration version ${version}: ${seen.get(version)} and ${file}`);
  } else {
    seen.set(version, file);
  }

  const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8").trim();
  if (!sql) errors.push(`Empty migration file: ${file}`);
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

console.log(`Validated ${files.length} Supabase migrations with unique 14-digit versions.`);
