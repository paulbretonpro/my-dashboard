-- 0020: Folders for notes (nested, per user)
--
-- Deleting a folder deletes its sub-folders (cascade). The API only deletes empty
-- folders, and the FK on notes.folder_id moves notes back to the root as a safety net.
--
-- Apply this manually in the Supabase SQL editor (or via the Supabase MCP), it is not
-- part of the Drizzle journal.

CREATE TABLE IF NOT EXISTS public.note_folders (
  id serial PRIMARY KEY,
  name text NOT NULL,
  parent_id integer REFERENCES public.note_folders (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT note_folders_user_parent_name_key UNIQUE NULLS NOT DISTINCT (user_id, parent_id, name)
);

CREATE INDEX IF NOT EXISTS note_folders_parent_id_idx ON public.note_folders (parent_id);

ALTER TABLE public.notes
  ADD COLUMN IF NOT EXISTS folder_id integer REFERENCES public.note_folders (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS notes_folder_id_idx ON public.notes (folder_id);

-- Same rules as the other per-user tables (see 0017): the Nuxt server bypasses RLS,
-- a signed-in user only reaches their own folders through the REST API.
ALTER TABLE public.note_folders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "note_folders_owner" ON public.note_folders
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
