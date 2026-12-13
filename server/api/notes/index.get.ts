import { db } from '~~/server/db'
import { and, count, desc, eq } from 'drizzle-orm'
import { notes } from '~~/server/db/schema'

export default defineEventHandler(async (event) => {
  const user = await requireUserAuth(event)
  const query = getQuery(event)

  const { limit, offset } = getPagination(query)

  const [countRow] = await db
    .select({
      total: count()
    })
    .from(notes)
    .where(and(eq(notes.userId, user.sub)))

  const sources = await db
    .select()
    .from(notes)
    .where(and(eq(notes.userId, user.sub)))
    // Most recent first, so a note just created (in the app or through MCP) is on page 1
    .orderBy(desc(notes.createdAt), desc(notes.id))
    .limit(limit)
    .offset(offset)

  return {
    data: sources,
    total: countRow?.total ?? 0
  }
})
