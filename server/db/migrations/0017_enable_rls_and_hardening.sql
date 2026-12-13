-- 0017: Security hardening
--
-- Context: the Nuxt server talks to Postgres through Drizzle with the `postgres` role,
-- which has BYPASSRLS, and the Edge Function uses the service_role key, which bypasses
-- RLS too. The browser only uses Supabase for auth. Enabling RLS therefore closes the
-- public REST API (anon/authenticated keys) without changing how the app reads data.
--
-- Policies below only let a signed-in user reach their own rows, and give read-only
-- access to the shared RSS catalogue. Anonymous users get nothing.
--
-- Apply this manually in the Supabase SQL editor (or via the Supabase MCP), it is not
-- part of the Drizzle journal.

-- 1. Enable RLS on every public table ----------------------------------------------
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.summary ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.summary_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_github_repositories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rss_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.source_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.source_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.source_tags_relationship ENABLE ROW LEVEL SECURITY;

-- 2. Owner-only policies on per-user tables ------------------------------------------
CREATE POLICY "users_own_row" ON public.users
  FOR ALL TO authenticated
  USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));

CREATE POLICY "pages_owner" ON public.pages
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "notes_owner" ON public.notes
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "tasks_owner" ON public.tasks
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "task_tags_owner" ON public.task_tags
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "summary_owner" ON public.summary
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "summary_articles_owner" ON public.summary_articles
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.summary s
    WHERE s.id = summary_articles.summary_id AND s.user_id = (SELECT auth.uid())
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.summary s
    WHERE s.id = summary_articles.summary_id AND s.user_id = (SELECT auth.uid())
  ));

CREATE POLICY "user_sources_owner" ON public.user_sources
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "user_articles_owner" ON public.user_articles
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "user_github_repositories_owner" ON public.user_github_repositories
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

-- 3. Shared catalogue: read-only for signed-in users ---------------------------------
-- Writes go through the Nuxt server (postgres role) or the Edge Function (service_role).
CREATE POLICY "rss_sources_read" ON public.rss_sources FOR SELECT TO authenticated USING (true);
CREATE POLICY "articles_read" ON public.articles FOR SELECT TO authenticated USING (true);
CREATE POLICY "source_types_read" ON public.source_types FOR SELECT TO authenticated USING (true);
CREATE POLICY "source_tags_read" ON public.source_tags FOR SELECT TO authenticated USING (true);
CREATE POLICY "source_tags_relationship_read" ON public.source_tags_relationship
  FOR SELECT TO authenticated USING (true);

-- 4. handle_new_user: pin search_path and stop exposing it over /rest/v1/rpc ---------
ALTER FUNCTION public.handle_new_user() SET search_path = '';
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- 5. Column written by the fetch-rss Edge Function but missing from the table -------
ALTER TABLE public.rss_sources ADD COLUMN IF NOT EXISTS last_error text;

-- 6. Indexes on foreign keys (performance advisor) ----------------------------------
CREATE INDEX IF NOT EXISTS articles_source_id_idx ON public.articles (source_id);
CREATE INDEX IF NOT EXISTS articles_published_at_idx ON public.articles (published_at DESC);
CREATE INDEX IF NOT EXISTS notes_user_id_idx ON public.notes (user_id);
CREATE INDEX IF NOT EXISTS pages_parent_id_idx ON public.pages (parent_id);
CREATE INDEX IF NOT EXISTS pages_user_id_idx ON public.pages (user_id);
CREATE INDEX IF NOT EXISTS rss_sources_source_type_id_idx ON public.rss_sources (source_type_id);
CREATE INDEX IF NOT EXISTS source_tags_relationship_tag_id_idx ON public.source_tags_relationship (tag_id);
CREATE INDEX IF NOT EXISTS summary_user_id_idx ON public.summary (user_id);
CREATE INDEX IF NOT EXISTS summary_articles_article_id_idx ON public.summary_articles (article_id);
CREATE INDEX IF NOT EXISTS summary_articles_summary_id_idx ON public.summary_articles (summary_id);
CREATE INDEX IF NOT EXISTS task_tags_user_id_idx ON public.task_tags (user_id);
CREATE INDEX IF NOT EXISTS tasks_tag_id_idx ON public.tasks (tag_id);
CREATE INDEX IF NOT EXISTS tasks_user_id_idx ON public.tasks (user_id);
CREATE INDEX IF NOT EXISTS user_articles_article_id_idx ON public.user_articles (article_id);
CREATE INDEX IF NOT EXISTS user_github_repositories_user_id_idx ON public.user_github_repositories (user_id);
CREATE INDEX IF NOT EXISTS user_sources_rss_source_id_idx ON public.user_sources (rss_source_id);
