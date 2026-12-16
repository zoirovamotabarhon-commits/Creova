import {
  VIDEO_SUBTITLE_LANGUAGES,
  buildAssSubtitles,
  escapeAssText,
  formatAssTimestamp,
  normalizeSubtitleStyle,
  parseSrtSubtitles,
} from "../../../services/videoStudio/subtitles";

describe("Video Studio subtitle helpers", () => {
  it("exposes exactly 48 unique subtitle languages", () => {
    expect(VIDEO_SUBTITLE_LANGUAGES).toHaveLength(48);
    expect(new Set(VIDEO_SUBTITLE_LANGUAGES.map((item) => item.code)).size).toBe(48);
    expect(VIDEO_SUBTITLE_LANGUAGES.some((item) => item.code === "uz")).toBe(true);
    expect(VIDEO_SUBTITLE_LANGUAGES.some((item) => item.code === "en")).toBe(true);
  });

  it("formats ASS timestamps to centiseconds", () => {
    expect(formatAssTimestamp(3_456_789)).toBe("0:57:36.78");
    expect(formatAssTimestamp(1500)).toBe("0:00:01.50");
  });

  it("escapes subtitle text without allowing ASS override injection", () => {
    expect(escapeAssText("{\\pos(1,2)}Hello\nworld")).toBe("\\{\\\\pos(1,2)\\}Hello\\Nworld");
  });

  it("creates bottom-positioned subtitles with configured font and colors", () => {
    const ass = buildAssSubtitles(
      [{ startMs: 0, endMs: 2500, text: "Salom, dunyo!" }],
      {
        position: "bottom",
        fontSize: 42,
        textColor: "#FFFFFF",
        backgroundColor: "#000000",
        backgroundOpacity: 0.5,
      },
    );

    expect(ass).toContain("PlayResX: 1920");
    expect(ass).toContain("Style: Default,Arial,42");
    expect(ass).toContain("Dialogue: 0,0:00:00.00,0:00:02.50");
    expect(ass).toContain("Salom, dunyo!");
  });

  it("supports top and custom subtitle positions", () => {
    const top = buildAssSubtitles(
      [{ startMs: 0, endMs: 1000, text: "Top" }],
      { position: "top" },
    );
    const custom = buildAssSubtitles(
      [{ startMs: 0, endMs: 1000, text: "Custom" }],
      { position: "custom", customX: 0.25, customY: 0.75 },
    );

    expect(top).toContain("Style: Default,Arial,36");
    expect(top).toContain(",8,48,48,48,1");
    expect(custom).toContain("{\\pos(480,810)}Custom");
  });

  it("rejects invalid colors, font sizes, opacity, and cue timing", () => {
    expect(() => normalizeSubtitleStyle({ textColor: "red" })).toThrow();
    expect(() => normalizeSubtitleStyle({ fontSize: 100 })).toThrow();
    expect(() => normalizeSubtitleStyle({ backgroundOpacity: 1.2 })).toThrow();
    expect(() => buildAssSubtitles([{ startMs: 500, endMs: 100, text: "bad" }])).toThrow();
  });
  it("parses numbered SRT cues and preserves multiline text", () => {
    const cues = parseSrtSubtitles(
      "1\\n00:00:00,000 --> 00:00:01,500\\nSalom\\nCREOVA\\n\\n2\\n00:00:02.000 --> 00:00:03.250\\nDunyo",
      5000,
    );
    expect(cues).toEqual([
      { startMs: 0, endMs: 1500, text: "Salom\\nCREOVA" },
      { startMs: 2000, endMs: 3250, text: "Dunyo" },
    ]);
  });

  it("rejects overlapping, malformed, and over-duration SRT cues", () => {
    expect(() => parseSrtSubtitles(
      "00:00:00,000 --> 00:00:02,000\\nOne\\n\\n00:00:01,000 --> 00:00:03,000\\nTwo",
      5000,
    )).toThrow(/overlap/);
    expect(() => parseSrtSubtitles("00:00:00 --> 00:00:01,000\\nBad", 5000)).toThrow(/timing/);
    expect(() => parseSrtSubtitles("00:00:04,000 --> 00:00:06,000\\nLate", 5000)).toThrow(/beyond/);
  });

});
