import { FEATURES } from "../../constants/features";

describe("CREOVA dashboard feature catalogue", () => {
  it("exposes each primary AI workspace exactly once", () => {
    const titles = FEATURES.map((feature) => feature.title);
    expect(new Set(titles).size).toBe(titles.length);
    expect(titles).toEqual([
      "AI Chat",
      "AI Image",
      "AI Video",
      "AI Music",
      "AI Voice",
      "AI Code",
      "AI Vision",
      "Kontent Studio",
    ]);
  });
});
