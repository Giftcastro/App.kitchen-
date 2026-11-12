-- YKC V16: profile photos.
-- Customers upload their own photo to a private "avatars" bucket, one folder per person
-- (<user id>/<random>.jpg). The app shrinks photos to 512 x 512 JPEG before upload,
-- usually 30-80 KB, so the 2 MB limit only stops oversized files.
-- People who signed in with Google get their Google photo until they upload one.
-- Apple sign-in provides no photo; those people see their initials until they upload.
-- Safe to run more than once. Run the whole file at once, as postgres.

BEGIN;

-- 1. The bucket. Private: photos are shown through short-lived signed links.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('avatars', 'avatars', FALSE, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = FALSE,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Who may do what. Each person works only inside their own folder.
--    Admins may view and delete any photo (deleting a customer removes their photos).
DROP POLICY IF EXISTS "avatars_read_own_or_admin" ON storage.objects;
CREATE POLICY "avatars_read_own_or_admin" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'avatars'
    AND ((storage.foldername(name))[1] = auth.uid()::TEXT OR public.is_admin(auth.uid()))
  );

DROP POLICY IF EXISTS "avatars_upload_own" ON storage.objects;
CREATE POLICY "avatars_upload_own" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::TEXT);

DROP POLICY IF EXISTS "avatars_update_own" ON storage.objects;
CREATE POLICY "avatars_update_own" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::TEXT)
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::TEXT);

DROP POLICY IF EXISTS "avatars_delete_own_or_admin" ON storage.objects;
CREATE POLICY "avatars_delete_own_or_admin" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND ((storage.foldername(name))[1] = auth.uid()::TEXT OR public.is_admin(auth.uid()))
  );

-- 3. Where the choice is stored. profiles.avatar_url holds one of:
--    NULL (nothing chosen), '<own id>/<name>.jpg' (an upload), a Google photo link,
--    or 'none' (the person removed their photo).
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT;

-- Clears anything older that does not fit those forms.
UPDATE public.profiles
SET avatar_url = NULL
WHERE avatar_url IS NOT NULL
  AND avatar_url <> 'none'
  AND avatar_url !~ ('^' || id::TEXT || '/[A-Za-z0-9_-]+\.jpg$')
  AND avatar_url !~ '^https://[a-z0-9.-]+\.googleusercontent\.com/\S+$';

-- 4. Existing Google sign-ins get their Google photo.
UPDATE public.profiles p
SET avatar_url = COALESCE(u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture')
FROM auth.users u
WHERE u.id = p.id
  AND p.avatar_url IS NULL
  AND COALESCE(u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture')
      ~ '^https://[a-z0-9.-]+\.googleusercontent\.com/\S+$';

-- 5. Only those forms can be saved, so nobody can point their profile at another
--    person's folder or an outside website.
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_avatar_url_valid;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_avatar_url_valid CHECK (
  avatar_url IS NULL
  OR avatar_url = 'none'
  OR avatar_url ~ ('^' || id::TEXT || '/[A-Za-z0-9_-]+\.jpg$')
  OR avatar_url ~ '^https://[a-z0-9.-]+\.googleusercontent\.com/\S+$'
);

INSERT INTO public.applied_migrations (version, notes)
VALUES ('v16_profile_photos', 'Private avatars bucket, own-folder rules, Google photos for existing Google sign-ins')
ON CONFLICT (version) DO NOTHING;

COMMIT;

-- Check afterwards (read only):
--   SELECT COUNT(*) FILTER (WHERE avatar_url LIKE 'https://%') AS google_photos,
--          COUNT(*) FILTER (WHERE avatar_url IS NULL) AS no_photo
--   FROM public.profiles;
