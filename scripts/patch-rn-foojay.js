const fs = require("node:fs");
const path = require("node:path");

const reactNativeRoot = path.join(process.cwd(), "node_modules", "react-native");

// React Native 0.88 / Expo SDK 58: retain the Gradle 9-compatible Foojay resolver.
const settingsPath = path.join(
  process.cwd(),
  "node_modules",
  "@react-native",
  "gradle-plugin",
  "settings.gradle.kts",
);

if (!fs.existsSync(settingsPath)) {
  console.log("React Native Gradle settings not present; skipping Foojay compatibility patch.");
} else {
  const source = fs.readFileSync(settingsPath, "utf8");
  const pluginLine = 'id("org.gradle.toolchains.foojay-resolver-convention").version("0.5.0")';
  const fixedLine = 'id("org.gradle.toolchains.foojay-resolver-convention").version("1.0.0")';

  if (source.includes(fixedLine)) {
    console.log("React Native Foojay resolver is already Gradle 9 compatible.");
  } else if (source.includes(pluginLine)) {
    fs.writeFileSync(settingsPath, source.replace(pluginLine, fixedLine));
    console.log("Patched React Native Foojay resolver to 1.0.0 for Gradle 9 compatibility.");
  } else {
    console.log("Foojay resolver declaration differs from known versions; no patch applied.");
  }
}

// Compatibility-only type shim for existing code using useRef<TextInput>.
// RN 0.88's TextInputType is the component function type; its ref is TextInputInstance.
// Intersecting the public component type with the instance type preserves the legacy
// ref typing without changing app runtime code or application/chat source files.
const typeRoot = path.join(reactNativeRoot, "types_generated");
const legacyTextInputType =
  "export type TextInputType = InternalTextInput & TextInputComponentStatics;";
const compatibleTextInputType =
  "export type TextInputType = InternalTextInput & TextInputComponentStatics & TextInputInstance;";

function patchTextInputDeclarations(root) {
  if (!fs.existsSync(root)) {
    console.log("React Native generated types not present; skipping TextInput compatibility patch.");
    return;
  }

  const pending = [root];
  let patched = 0;
  let alreadyPatched = 0;

  while (pending.length > 0) {
    const current = pending.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const entryPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        pending.push(entryPath);
        continue;
      }
      if (!entry.isFile() || !entry.name.endsWith(".d.ts")) continue;

      const declaration = fs.readFileSync(entryPath, "utf8");
      if (declaration.includes(compatibleTextInputType)) {
        alreadyPatched += 1;
        continue;
      }
      if (declaration.includes(legacyTextInputType)) {
        fs.writeFileSync(
          entryPath,
          declaration.replace(legacyTextInputType, compatibleTextInputType),
        );
        patched += 1;
      }
    }
  }

  if (patched > 0) {
    console.log(`Patched ${patched} React Native TextInput declaration(s) for legacy ref typing.`);
  } else if (alreadyPatched > 0) {
    console.log("React Native TextInput compatibility types are already patched.");
  } else {
    console.log("No matching React Native TextInput declaration found; no type patch applied.");
  }
}

patchTextInputDeclarations(typeRoot);
