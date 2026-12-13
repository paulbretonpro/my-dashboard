-- 0019: Notes can hold a standalone HTML document (e.g. a Claude Code artifact)
--
-- 'rich' is the existing format (HTML written by the Tiptap editor), so every existing
-- note keeps working. 'html' notes are only rendered inside a sandboxed iframe.
--
-- Apply this manually in the Supabase SQL editor (or via the Supabase MCP), it is not
-- part of the Drizzle journal.

ALTER TABLE public.notes
  ADD COLUMN IF NOT EXISTS format text NOT NULL DEFAULT 'rich'
  CONSTRAINT notes_format_check CHECK (format IN ('rich', 'html'));
