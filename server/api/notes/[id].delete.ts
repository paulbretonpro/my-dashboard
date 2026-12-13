import { and, eq } from 'drizzle-orm'
import { db } from '~~/server/db'
import { notes } from '~~/server/db/schema'

export default defineEventHandler(async (event) => {
  const user = await requireUserAuth(event)
  const id = Number(getRouterParam(event, 'id'))

  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid note id' })
  }

  // Only the owner can delete the note: the user id is part of the WHERE clause
  const [deleted] = await db
    .delete(notes)
    .where(and(eq(notes.id, id), eq(notes.userId, user.sub)))
    .returning({ id: notes.id })

  if (!deleted) {
    throw createError({ statusCode: 404, statusMessage: 'Note not found' })
  }

  return { success: true }
})
