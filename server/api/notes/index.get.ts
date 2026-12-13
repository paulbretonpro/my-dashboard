import { db } from '~~/server/db'
import { and, count, desc, eq, isNull } from 'drizzle-orm'
import { notes } from '~~/server/db/schema'

export default defineEventHandler(async (event) => {
  const user = await requireUserAuth(event)
  const query = getQuery(event)

  const { limit, offset } = getPagination(query)

  // folderId: "root" for notes outside any folder, a folder id, or absent for every note
  const folderId = query.folderId === undefined || query.folderId === '' ? undefined : String(query.folderId)
  let folderFilter
  if (folderId === 'root') {
    folderFilter = isNull(notes.folderId)
  } else if (folderId !== undefined) {
    const id = Number(folderId)
    if (!Number.isInteger(id) || id <= 0) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid folderId value' })
    }
    folderFilter = eq(notes.folderId, id)
  }

  const where = and(eq(notes.userId, user.sub), folderFilter)

  const [countRow] = await db
    .select({
      total: count()
    })
    .from(notes)
    .where(where)

  const sources = await db
    // The content is left out: the list does not show it and HTML notes can be large
    .select({
      id: notes.id,
      title: notes.title,
      format: notes.format,
      folderId: notes.folderId,
      createdAt: notes.createdAt
    })
    .from(notes)
    .where(where)
    // Most recent first, so a note just created (in the app or through MCP) is on page 1
    .orderBy(desc(notes.createdAt), desc(notes.id))
    .limit(limit)
    .offset(offset)

  return {
    data: sources,
    total: countRow?.total ?? 0
  }
})
