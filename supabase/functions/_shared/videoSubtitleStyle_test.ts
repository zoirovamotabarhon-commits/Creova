import { normalizeVideoSubtitleStyle } from "./videoSubtitleStyle.ts";

Deno.test("subtitle style applies safe defaults", () => {
  const style = normalizeVideoSubtitleStyle({});
  if (style.position !== "bottom" || style.fontSize !== 42 ||
      style.textColor !== "#FFFFFF" || style.backgroundOpacity !== 0.55) {
    throw new Error("Unexpected subtitle style defaults.");
  }
});

Deno.test("subtitle style preserves supported user customizations", () => {
  const style = normalizeVideoSubtitleStyle({
    position: "top",
    fontSize: 56,
    textColor: "#ffff00",
    backgroundColor: "#101010",
    backgroundOpacity: 0.3,
  });
  if (style.position !== "top" || style.fontSize !== 56 ||
      style.textColor !== "#FFFF00" || style.backgroundColor !== "#101010" ||
      style.backgroundOpacity !== 0.3) {
    throw new Error("Subtitle style customization was not preserved.");
  }
});

Deno.test("subtitle style rejects unsafe or out-of-range values", () => {
  for (const value of [
    { fontSize: 100 },
    { fontSize: 12.5 },
    { textColor: "red" },
    { backgroundOpacity: 1.1 },
    { position: "custom", customX: 2, customY: 0.5 },
    { fontName: "Arial,Injected" },
  ]) {
    let rejected = false;
    try {
      normalizeVideoSubtitleStyle(value);
    } catch {
      rejected = true;
    }
    if (!rejected) throw new Error("Invalid subtitle style was accepted.");
  }
});
