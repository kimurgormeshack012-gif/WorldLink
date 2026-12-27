-- Persist optional audio tracks attached to posts, stories and reels.
-- Existing media and payment data are left unchanged.
ALTER TABLE IF EXISTS public.posts
  ADD COLUMN IF NOT EXISTS audio_url text,
  ADD COLUMN IF NOT EXISTS audio_name text,
  ADD COLUMN IF NOT EXISTS audio_mime_type text;

ALTER TABLE IF EXISTS public.stories
  ADD COLUMN IF NOT EXISTS audio_url text,
  ADD COLUMN IF NOT EXISTS audio_name text,
  ADD COLUMN IF NOT EXISTS audio_mime_type text;

ALTER TABLE IF EXISTS public.reels
  ADD COLUMN IF NOT EXISTS audio_url text,
  ADD COLUMN IF NOT EXISTS audio_name text,
  ADD COLUMN IF NOT EXISTS audio_mime_type text;
