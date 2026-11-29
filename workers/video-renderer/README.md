# CREOVA long-form video renderer

This worker is the post-production component for long-form Video Studio jobs. It uses FFmpeg to normalize and concatenate generated clips, burn styled ASS subtitles into the image, add the CREOVA watermark, and export MP4.

## Current contract

The renderer accepts a manifest with:
- \`targetDurationSeconds\`: 1–1800
- \`aspectRatio\`: \`16:9\` or \`9:16\`
- \`clips\`: local MP4 paths and actual durations (each source clip must be <=15 seconds)
- \`subtitles.enabled\`, \`subtitles.language\`, \`subtitles.cues\`, and \`subtitles.style\`

A 30-minute timeline made from 15-second source clips needs 120 clips. The renderer verifies that supplied clip durations cover the requested timeline before starting FFmpeg. It normalizes each clip to the selected canvas, frame rate, H.264 and AAC before concatenation, so clips from different provider outputs do not have to share codec parameters.

Subtitle styles support bottom, top, center and custom normalized coordinates, font size, text color, background color/opacity, outline and shadow. The subtitle track is burned into the exported pixels, not merely attached as a separate track. CREOVA is also burned into the exported picture.

## Test

Run from this directory:

\`\`\`sh
npm test
\`\`\`

The tests validate the 30-minute/120-clip manifest, maximum duration, missing clip coverage, aspect-ratio validation, subtitle timing, ASS positioning and timestamp formatting. They do not call Gemini, Google Translate, Supabase Storage or a real FFmpeg render.

## Container

Build with:

\`\`\`sh
docker build -t creova-video-renderer .
\`\`\`

The container includes FFmpeg and DejaVu fonts. It is a rendering component only; it does not yet create the 120 Gemini source clips or transcribe/translate their audio. Those are separate orchestration and speech-to-text steps and must be wired to the durable Video Studio job queue before production deployment. Do not expose the worker publicly without an authenticated job dispatcher.
