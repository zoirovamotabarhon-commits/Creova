-- Reduce the maximum Video Studio output from 30 minutes to 15 minutes.
-- Existing data was checked before applying: no jobs exceed 900 seconds or 60 clips.
alter table public.video_studio_jobs
  drop constraint if exists video_studio_jobs_target_duration_seconds_check,
  drop constraint if exists video_studio_jobs_planned_clip_count_check;

alter table public.video_studio_jobs
  add constraint video_studio_jobs_target_duration_seconds_check
    check (target_duration_seconds between 1 and 900),
  add constraint video_studio_jobs_planned_clip_count_check
    check (planned_clip_count between 1 and 60);

alter table public.video_studio_job_clips
  drop constraint if exists video_studio_job_clips_clip_index_check;

alter table public.video_studio_job_clips
  add constraint video_studio_job_clips_clip_index_check
    check (clip_index between 0 and 59);
