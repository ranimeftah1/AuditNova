-- lms-lessons: a signed-in user could upload into, or overwrite, any path of the
-- bucket (including other teachers' lesson PDFs). Restrict writes to the user's
-- own folder "<auth.uid()>/…" — the path the teaching page already uses — and let
-- teachers delete their own files. Public read is unchanged (lessons are public).
ALTER POLICY "lms_lessons_upload" ON storage.objects
  TO authenticated
  WITH CHECK (
    bucket_id = 'lms-lessons'
    AND (storage.foldername(name))[1] = (auth.uid())::text
  );

ALTER POLICY "lms_lessons_update" ON storage.objects
  TO authenticated
  USING (
    bucket_id = 'lms-lessons'
    AND (storage.foldername(name))[1] = (auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'lms-lessons'
    AND (storage.foldername(name))[1] = (auth.uid())::text
  );

CREATE POLICY "lms_lessons_delete_own" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'lms-lessons'
    AND (storage.foldername(name))[1] = (auth.uid())::text
  );
