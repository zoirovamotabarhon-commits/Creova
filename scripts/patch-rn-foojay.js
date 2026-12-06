const fs = require("node:fs");
const path = require("node:path");

const settingsPath = path.join(
  process.cwd(),
  "node_modules",
  "@react-native",
  "gradle-plugin",
  "settings.gradle.kts",
);

if (!fs.existsSync(settingsPath)) {
  console.log("React Native Gradle settings not present; skipping Foojay compatibility patch.");
  process.exit(0);
}

const source = fs.readFileSync(settingsPath, "utf8");
const pluginLine = 'id("org.gradle.toolchains.foojay-resolver-convention").version("0.5.0")';
const fixedLine = 'id("org.gradle.toolchains.foojay-resolver-convention").version("1.0.0")';

if (source.includes(fixedLine)) {
  console.log("React Native Foojay resolver is already Gradle 9 compatible.");
  process.exit(0);
}

if (!source.includes(pluginLine)) {
  console.warn("Foojay resolver declaration differs from the known React Native 0.86 declaration; no patch applied.");
  process.exit(0);
}

fs.writeFileSync(settingsPath, source.replace(pluginLine, fixedLine));
console.log("Patched React Native Foojay resolver to 1.0.0 for Gradle 9 compatibility.");
