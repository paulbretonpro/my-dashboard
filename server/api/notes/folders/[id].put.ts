import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~~/server/db'
import { noteFolders } from '~~/server/db/schema'

const folderUpdateSchema = z.object({
  name: folderNameSchema.optional(),
  parentId: z.number().int().positive().nullable().optional()
})

/** Renames and/or moves a folder. */
export default defineEventHandler(async (event) => {
  const user = await requireUserAuth(event)
  const id = Number(getRouterParam(event, 'id'))

  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid folder id' })
  }

  const body = await readValidatedBody(event, folderUpdateSchema.parse)
  if (body.name === undefined && body.parentId === undefined) {
    throw createError({ statusCode: 400, statusMessage: 'No valid fields to update' })
  }

  if (body.parentId !== undefined) {
    await assertFolderOwnership(body.parentId, user.sub)

    const folders = await getUserFolders(user.sub)
    if (isFolderInside(folders, id, body.parentId)) {
      throw createError({ statusCode: 400, statusMessage: 'A folder cannot be moved inside itself' })
    }
    if (folderDepth(folders, body.parentId) + 1 + subtreeHeight(folders, id) > MAX_FOLDER_DEPTH) {
      throw createError({ statusCode: 400, statusMessage: `Folders are limited to ${MAX_FOLDER_DEPTH} levels` })
    }
  }

  try {
    // Only the owner can update the folder: the user id is part of the WHERE clause
    const [folder] = await db
      .update(noteFolders)
      .set(body)
      .where(and(eq(noteFolders.id, id), eq(noteFolders.userId, user.sub)))
      .returning()

    if (!folder) {
      throw createError({ statusCode: 404, statusMessage: 'Folder not found' })
    }
    return folder
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw createError({ statusCode: 409, statusMessage: 'A folder with this name already exists here' })
    }
    throw error
  }
})
