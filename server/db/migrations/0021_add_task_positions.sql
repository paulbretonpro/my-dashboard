-- 0021: Free placement of the roadmap cards
--
-- The roadmap is a free canvas: each card (task) stores its position, in canvas units.
-- Existing cards keep the arrangement they had in the former kanban: one column per
-- status, sorted by deadline.
--
-- Apply this manually in the Supabase SQL editor (or via the Supabase MCP), it is not
-- part of the Drizzle journal. Apply it BEFORE deploying the code that reads the columns.

ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS position_x integer,
  ADD COLUMN IF NOT EXISTS position_y integer;

UPDATE public.tasks t
SET position_x = placed.x, position_y = placed.y
FROM (
  SELECT
    id,
    CASE status WHEN 'todo' THEN 0 WHEN 'pending' THEN 320 ELSE 640 END AS x,
    (row_number() OVER (PARTITION BY user_id, status ORDER BY deadline ASC NULLS LAST, id) - 1) * 240 AS y
  FROM public.tasks
) placed
WHERE t.id = placed.id AND (t.position_x IS NULL OR t.position_y IS NULL);
