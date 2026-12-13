import { and, eq } from 'drizzle-orm'
import { db } from '~~/server/db'
import { noteFolders, notes } from '~~/server/db/schema'

/** Deletes an empty folder: no note and no sub-folder inside. */
export default defineEventHandler(async (event) => {
  const user = await requireUserAuth(event)
  const id = Number(getRouterParam(event, 'id'))

  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid folder id' })
  }

  await assertFolderOwnership(id, user.sub)

  const [note] = await db.select({ id: notes.id }).from(notes).where(eq(notes.folderId, id)).limit(1)
  const [child] = await db
    .select({ id: noteFolders.id })
    .from(noteFolders)
    .where(eq(noteFolders.parentId, id))
    .limit(1)

  if (note || child) {
    throw createError({ statusCode: 409, statusMessage: 'The folder is not empty' })
  }

  await db.delete(noteFolders).where(and(eq(noteFolders.id, id), eq(noteFolders.userId, user.sub)))

  return { success: true }
})
