-- Persist user-selected timed subtitle cues and style in the charged Studio job.
-- Chat tables and paid translation/transcription services are not touched.
-- Pricing is calculated by create_generation_with_charge at 650 coins per minute.
-- The queue is split into 3-15 second clips so no provider request falls below its minimum.
DROP FUNCTION IF EXISTS public.create_video_studio_job_with_charge(uuid, uuid, text, integer, text);

CREATE OR REPLACE FUNCTION public.create_video_studio_job_with_charge(
  p_generation_id uuid,
  p_user_id uuid,
  p_prompt text,
  p_target_duration_seconds integer,
  p_aspect_ratio text DEFAULT '16:9',
  p_subtitle_settings jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_generation public.generation_history;
  v_job public.video_studio_jobs;
  v_clip_count integer;
  v_base_seconds integer;
  v_remainder integer;
  v_seconds integer;
  v_start integer := 0;
  v_end integer;
  v_index integer;
  v_coin_cost bigint;
  v_metadata jsonb;
  v_subtitle_settings jsonb;
  v_subtitle_language text;
  v_subtitle_cue jsonb;
  v_cue_start integer;
  v_cue_end integer;
  v_previous_end integer := 0;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Only trusted server-side operations may enqueue charged Video Studio jobs.';
  END IF;

  IF p_generation_id IS NULL OR p_user_id IS NULL THEN
    RAISE EXCEPTION 'Generation ID and user ID are required.';
  END IF;

  IF p_target_duration_seconds IS NULL OR p_target_duration_seconds < 3 OR p_target_duration_seconds > 900 THEN
    RAISE EXCEPTION 'Video duration must be between 3 and 900 seconds.';
  END IF;

  IF p_prompt IS NULL OR char_length(btrim(p_prompt)) < 1 OR char_length(p_prompt) > 9000 THEN
    RAISE EXCEPTION 'Video prompt must contain 1-9000 characters.';
  END IF;

  IF p_aspect_ratio NOT IN ('16:9', '9:16', '1:1') THEN
    RAISE EXCEPTION 'Aspect ratio must be 16:9, 9:16 or 1:1.';
  END IF;

  v_subtitle_settings := coalesce(
    p_subtitle_settings,
    '{"enabled":false,"language":"uz","cues":[]}'::jsonb
  );
  IF coalesce((v_subtitle_settings->>'enabled')::boolean, false) THEN
    v_subtitle_language := v_subtitle_settings->>'language';
    IF v_subtitle_language NOT IN ('ar', 'az', 'bg', 'bn', 'cs', 'da', 'de', 'el', 'en', 'es', 'et', 'fa', 'fi', 'fr', 'he', 'hi', 'hr', 'hu', 'hy', 'id', 'it', 'ja', 'ka', 'kk', 'ko', 'ky', 'lt', 'lv', 'ms', 'nl', 'no', 'pl', 'pt', 'ro', 'ru', 'sk', 'sl', 'sr', 'sv', 'sw', 'tg', 'th', 'tr', 'uk', 'ur', 'uz', 'vi', 'zh') THEN
      RAISE EXCEPTION 'Unsupported subtitle language.';
    END IF;
    IF jsonb_typeof(v_subtitle_settings->'cues') <> 'array'
       OR jsonb_array_length(v_subtitle_settings->'cues') < 1
       OR jsonb_array_length(v_subtitle_settings->'cues') > 10000 THEN
      RAISE EXCEPTION 'Provide 1-10000 timed subtitle cues.';
    END IF;
    FOR v_subtitle_cue IN SELECT value FROM jsonb_array_elements(v_subtitle_settings->'cues') LOOP
      IF coalesce(v_subtitle_cue->>'startMs','') !~ '^[0-9]+
  v_clip_count := ceil(p_target_duration_seconds::numeric / 15)::integer;
  IF v_clip_count < 1 OR v_clip_count > 60 THEN
    RAISE EXCEPTION 'A maximum of 60 video clips is supported.';
  END IF;

  v_metadata := jsonb_build_object(
    'feature', 'video-studio',
    'durationSeconds', p_target_duration_seconds,
    'targetDurationSeconds', p_target_duration_seconds,
    'aspectRatio', p_aspect_ratio,
    'orchestration', 'queued',
    'pricingVersion', 'video-650-per-minute-v1'
  );

  -- This existing RPC applies subscription limits and atomically charges the wallet.
  -- Any later error in this function rolls back the charge and generation row too.
  v_generation := public.create_generation_with_charge(
    p_generation_id,
    p_user_id,
    'video',
    btrim(p_prompt),
    v_metadata
  );
  v_coin_cost := coalesce((v_generation.metadata->>'coinCost')::bigint, 0);

  INSERT INTO public.video_studio_jobs (
    generation_id,
    user_id,
    prompt,
    target_duration_seconds,
    aspect_ratio,
    planned_clip_count,
    status,
    render_manifest
  ) VALUES (
    p_generation_id,
    p_user_id,
    btrim(p_prompt),
    p_target_duration_seconds,
    p_aspect_ratio,
    v_clip_count,
    'queued',
    jsonb_build_object('subtitles', v_subtitle_settings)
  )
  RETURNING * INTO v_job;

  -- Distribute duration evenly across clips. This keeps every clip between 3 and 15 seconds.
  v_base_seconds := floor(p_target_duration_seconds::numeric / v_clip_count)::integer;
  v_remainder := mod(p_target_duration_seconds, v_clip_count);

  FOR v_index IN 0..(v_clip_count - 1) LOOP
    v_seconds := v_base_seconds + CASE WHEN v_index < v_remainder THEN 1 ELSE 0 END;
    v_end := v_start + v_seconds;

    INSERT INTO public.video_studio_job_clips (
      job_id,
      clip_index,
      prompt,
      status,
      duration_seconds
    ) VALUES (
      v_job.id,
      v_index,
      left(
        'Create one continuous-looking scene segment for the same film.' || E'\n' ||
        'Overall creative direction: ' || btrim(p_prompt) || E'\n' ||
        'Segment ' || (v_index + 1)::text || ' of ' || v_clip_count::text || '.' || E'\n' ||
        'This segment covers timeline ' || v_start::text || 's to ' || v_end::text || 's.' || E'\n' ||
        'Maintain consistent subjects, wardrobe, environment, lighting, color grade and camera language with adjacent segments.' || E'\n' ||
        'Do not add captions, titles, logos, borders or watermarks; final branding and subtitles are added by the renderer.' || E'\n' ||
        'Duration: exactly ' || v_seconds::text || ' seconds. Aspect ratio: ' || p_aspect_ratio || '.',
        10000
      ),
      'queued',
      v_seconds::numeric
    );

    v_start := v_end;
  END LOOP;

  UPDATE public.generation_history
  SET
    status = 'processing',
    started_at = coalesce(started_at, now()),
    metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
      'videoStudioJobId', v_job.id,
      'targetDurationSeconds', p_target_duration_seconds,
      'plannedClipCount', v_clip_count,
      'aspectRatio', p_aspect_ratio,
      'orchestration', 'queued',
      'coinCost', v_coin_cost,
      'pricingVersion', 'video-650-per-minute-v1'
    ),
    updated_at = now()
  WHERE id = p_generation_id
    AND user_id = p_user_id
    AND type = 'video';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Could not update the charged generation record.';
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'jobId', v_job.id,
    'generationId', p_generation_id,
    'status', 'queued',
    'plannedClipCount', v_clip_count,
    'targetDurationSeconds', p_target_duration_seconds,
    'coinCost', v_coin_cost
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.create_video_studio_job_with_charge(uuid, uuid, text, integer, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_video_studio_job_with_charge(uuid, uuid, text, integer, text, jsonb) TO service_role;
COMMENT ON FUNCTION public.create_video_studio_job_with_charge(uuid, uuid, text, integer, text, jsonb) IS 'Atomically charges and enqueues a Video Studio job with validated optional timed subtitles; service_role only.';

         OR coalesce(v_subtitle_cue->>'endMs','') !~ '^[0-9]+
  v_clip_count := ceil(p_target_duration_seconds::numeric / 15)::integer;
  IF v_clip_count < 1 OR v_clip_count > 60 THEN
    RAISE EXCEPTION 'A maximum of 60 video clips is supported.';
  END IF;

  v_metadata := jsonb_build_object(
    'feature', 'video-studio',
    'durationSeconds', p_target_duration_seconds,
    'targetDurationSeconds', p_target_duration_seconds,
    'aspectRatio', p_aspect_ratio,
    'orchestration', 'queued',
    'pricingVersion', 'video-650-per-minute-v1'
  );

  -- This existing RPC applies subscription limits and atomically charges the wallet.
  -- Any later error in this function rolls back the charge and generation row too.
  v_generation := public.create_generation_with_charge(
    p_generation_id,
    p_user_id,
    'video',
    btrim(p_prompt),
    v_metadata
  );
  v_coin_cost := coalesce((v_generation.metadata->>'coinCost')::bigint, 0);

  INSERT INTO public.video_studio_jobs (
    generation_id,
    user_id,
    prompt,
    target_duration_seconds,
    aspect_ratio,
    planned_clip_count,
    status
  ) VALUES (
    p_generation_id,
    p_user_id,
    btrim(p_prompt),
    p_target_duration_seconds,
    p_aspect_ratio,
    v_clip_count,
    'queued'
  )
  RETURNING * INTO v_job;

  -- Distribute duration evenly across clips. This keeps every clip between 3 and 15 seconds.
  v_base_seconds := floor(p_target_duration_seconds::numeric / v_clip_count)::integer;
  v_remainder := mod(p_target_duration_seconds, v_clip_count);

  FOR v_index IN 0..(v_clip_count - 1) LOOP
    v_seconds := v_base_seconds + CASE WHEN v_index < v_remainder THEN 1 ELSE 0 END;
    v_end := v_start + v_seconds;

    INSERT INTO public.video_studio_job_clips (
      job_id,
      clip_index,
      prompt,
      status,
      duration_seconds
    ) VALUES (
      v_job.id,
      v_index,
      left(
        'Create one continuous-looking scene segment for the same film.' || E'\n' ||
        'Overall creative direction: ' || btrim(p_prompt) || E'\n' ||
        'Segment ' || (v_index + 1)::text || ' of ' || v_clip_count::text || '.' || E'\n' ||
        'This segment covers timeline ' || v_start::text || 's to ' || v_end::text || 's.' || E'\n' ||
        'Maintain consistent subjects, wardrobe, environment, lighting, color grade and camera language with adjacent segments.' || E'\n' ||
        'Do not add captions, titles, logos, borders or watermarks; final branding and subtitles are added by the renderer.' || E'\n' ||
        'Duration: exactly ' || v_seconds::text || ' seconds. Aspect ratio: ' || p_aspect_ratio || '.',
        10000
      ),
      'queued',
      v_seconds::numeric
    );

    v_start := v_end;
  END LOOP;

  UPDATE public.generation_history
  SET
    status = 'processing',
    started_at = coalesce(started_at, now()),
    metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
      'videoStudioJobId', v_job.id,
      'targetDurationSeconds', p_target_duration_seconds,
      'plannedClipCount', v_clip_count,
      'aspectRatio', p_aspect_ratio,
      'orchestration', 'queued',
      'coinCost', v_coin_cost,
      'pricingVersion', 'video-650-per-minute-v1'
    ),
    updated_at = now()
  WHERE id = p_generation_id
    AND user_id = p_user_id
    AND type = 'video';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Could not update the charged generation record.';
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'jobId', v_job.id,
    'generationId', p_generation_id,
    'status', 'queued',
    'plannedClipCount', v_clip_count,
    'targetDurationSeconds', p_target_duration_seconds,
    'coinCost', v_coin_cost
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.create_video_studio_job_with_charge(uuid, uuid, text, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_video_studio_job_with_charge(uuid, uuid, text, integer, text) TO service_role;

         OR length(btrim(coalesce(v_subtitle_cue->>'text',''))) = 0
         OR length(v_subtitle_cue->>'text') > 5000 THEN
        RAISE EXCEPTION 'Invalid subtitle cue.';
      END IF;
      v_cue_start := (v_subtitle_cue->>'startMs')::integer;
      v_cue_end := (v_subtitle_cue->>'endMs')::integer;
      IF v_cue_start < v_previous_end OR v_cue_end <= v_cue_start
         OR v_cue_end > p_target_duration_seconds * 1000 THEN
        RAISE EXCEPTION 'Subtitle cues must be ordered, non-overlapping and within the video duration.';
      END IF;
      v_previous_end := v_cue_end;
    END LOOP;
  ELSE
    v_subtitle_settings := '{"enabled":false,"language":"uz","cues":[]}'::jsonb;
  END IF;

  v_clip_count := ceil(p_target_duration_seconds::numeric / 15)::integer;
  IF v_clip_count < 1 OR v_clip_count > 60 THEN
    RAISE EXCEPTION 'A maximum of 60 video clips is supported.';
  END IF;

  v_metadata := jsonb_build_object(
    'feature', 'video-studio',
    'durationSeconds', p_target_duration_seconds,
    'targetDurationSeconds', p_target_duration_seconds,
    'aspectRatio', p_aspect_ratio,
    'orchestration', 'queued',
    'pricingVersion', 'video-650-per-minute-v1'
  );

  -- This existing RPC applies subscription limits and atomically charges the wallet.
  -- Any later error in this function rolls back the charge and generation row too.
  v_generation := public.create_generation_with_charge(
    p_generation_id,
    p_user_id,
    'video',
    btrim(p_prompt),
    v_metadata
  );
  v_coin_cost := coalesce((v_generation.metadata->>'coinCost')::bigint, 0);

  INSERT INTO public.video_studio_jobs (
    generation_id,
    user_id,
    prompt,
    target_duration_seconds,
    aspect_ratio,
    planned_clip_count,
    status
  ) VALUES (
    p_generation_id,
    p_user_id,
    btrim(p_prompt),
    p_target_duration_seconds,
    p_aspect_ratio,
    v_clip_count,
    'queued'
  )
  RETURNING * INTO v_job;

  -- Distribute duration evenly across clips. This keeps every clip between 3 and 15 seconds.
  v_base_seconds := floor(p_target_duration_seconds::numeric / v_clip_count)::integer;
  v_remainder := mod(p_target_duration_seconds, v_clip_count);

  FOR v_index IN 0..(v_clip_count - 1) LOOP
    v_seconds := v_base_seconds + CASE WHEN v_index < v_remainder THEN 1 ELSE 0 END;
    v_end := v_start + v_seconds;

    INSERT INTO public.video_studio_job_clips (
      job_id,
      clip_index,
      prompt,
      status,
      duration_seconds
    ) VALUES (
      v_job.id,
      v_index,
      left(
        'Create one continuous-looking scene segment for the same film.' || E'\n' ||
        'Overall creative direction: ' || btrim(p_prompt) || E'\n' ||
        'Segment ' || (v_index + 1)::text || ' of ' || v_clip_count::text || '.' || E'\n' ||
        'This segment covers timeline ' || v_start::text || 's to ' || v_end::text || 's.' || E'\n' ||
        'Maintain consistent subjects, wardrobe, environment, lighting, color grade and camera language with adjacent segments.' || E'\n' ||
        'Do not add captions, titles, logos, borders or watermarks; final branding and subtitles are added by the renderer.' || E'\n' ||
        'Duration: exactly ' || v_seconds::text || ' seconds. Aspect ratio: ' || p_aspect_ratio || '.',
        10000
      ),
      'queued',
      v_seconds::numeric
    );

    v_start := v_end;
  END LOOP;

  UPDATE public.generation_history
  SET
    status = 'processing',
    started_at = coalesce(started_at, now()),
    metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
      'videoStudioJobId', v_job.id,
      'targetDurationSeconds', p_target_duration_seconds,
      'plannedClipCount', v_clip_count,
      'aspectRatio', p_aspect_ratio,
      'orchestration', 'queued',
      'coinCost', v_coin_cost,
      'pricingVersion', 'video-650-per-minute-v1'
    ),
    updated_at = now()
  WHERE id = p_generation_id
    AND user_id = p_user_id
    AND type = 'video';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Could not update the charged generation record.';
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'jobId', v_job.id,
    'generationId', p_generation_id,
    'status', 'queued',
    'plannedClipCount', v_clip_count,
    'targetDurationSeconds', p_target_duration_seconds,
    'coinCost', v_coin_cost
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.create_video_studio_job_with_charge(uuid, uuid, text, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_video_studio_job_with_charge(uuid, uuid, text, integer, text) TO service_role;
