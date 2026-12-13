import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~~/server/db'
import { notes } from '~~/server/db/schema'

const noteUpdateSchema = z.object({
  title: z.string().trim().min(1).optional(),
  content: z.string().optional(),
  folderId: z.number().int().positive().nullable().optional()
})

export default defineEventHandler(async (event) => {
  const user = await requireUserAuth(event)
  const id = Number(getRouterParam(event, 'id'))

  if (!Number.isFinite(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid note id' })
  }

  const body = await readValidatedBody(event, noteUpdateSchema.parse)

  if (!Object.keys(body).length) {
    throw createError({ statusCode: 400, statusMessage: 'No valid fields to update' })
  }

  await assertFolderOwnership(body.folderId, user.sub)

  // Only the owner can update the note: the user id is part of the WHERE clause
  const [updatedNote] = await db
    .update(notes)
    .set(body)
    .where(and(eq(notes.id, id), eq(notes.userId, user.sub)))
    .returning()

  if (!updatedNote) {
    throw createError({ statusCode: 404, statusMessage: 'Note not found' })
  }

  return updatedNote
})
