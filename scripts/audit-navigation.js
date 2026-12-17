const fs = require("node:fs");
const path = require("node:path");
const root = process.cwd();
const appDir = path.join(root, "app");
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full) : [full];
  });
}
function routeName(file) {
  return path.relative(appDir, file).replace(/\.tsx$/, "").split(path.sep)
    .map((s) => /^\(.+\)$/.test(s) ? "" : s).filter(Boolean).join("/");
}
const routeFiles = walk(appDir).filter((f) => f.endsWith(".tsx") && path.basename(f) !== "_layout.tsx");
const routes = new Set(routeFiles.map(routeName));
const layout = fs.readFileSync(path.join(appDir, "_layout.tsx"), "utf8");
const stack = new Set([...layout.matchAll(/<Stack\.Screen\s+name=["']([^"']+)["']/g)].map((m) => m[1]));
const errors = [];
for (const r of routes) if (!stack.has(r)) errors.push('Route file "' + r + '" is missing from Stack declarations.');
for (const r of stack) if (!routes.has(r)) errors.push('Stack route "' + r + '" has no matching file.');
const sources = [...walk(appDir), ...walk(path.join(root, "components"))].filter((f) => /\.(tsx|ts)$/.test(f));
const patterns = [
  /\brouter\.(?:push|replace|navigate)\(\s*["'`]([^"'`]+)["'`]/g,
  /\bhref\s*=\s*["'`]([^"'`]+)["'`]/g,
];
for (const file of sources) {
  const source = fs.readFileSync(file, "utf8");
  for (const pattern of patterns) for (const match of source.matchAll(pattern)) {
    const target = match[1];
    if (!target.startsWith("/") || target.startsWith("//")) continue;
    const normalized = target.split(/[?#]/, 1)[0].replace(/^\/+/, "") || "index";
    if (!routes.has(normalized)) errors.push(path.relative(root, file) + ' links to missing route "' + target + '".');
  }
}
if (errors.length) {
  console.error("CREOVA navigation audit failed:");
  for (const e of errors) console.error("- " + e);
  process.exitCode = 1;
} else {
  console.log("CREOVA navigation audit passed: " + routes.size + " route files match Stack declarations; literal navigation targets resolve.");
}
