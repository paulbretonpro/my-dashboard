import { z } from 'zod'
import { db } from '~~/server/db'
import { noteFolders } from '~~/server/db/schema'

const folderCreateSchema = z.object({
  name: folderNameSchema,
  parentId: z.number().int().positive().nullable().optional()
})

export default defineEventHandler(async (event) => {
  const user = await requireUserAuth(event)
  const body = await readValidatedBody(event, folderCreateSchema.parse)
  const parentId = body.parentId ?? null

  await assertFolderOwnership(parentId, user.sub)

  if (parentId !== null && folderDepth(await getUserFolders(user.sub), parentId) >= MAX_FOLDER_DEPTH) {
    throw createError({ statusCode: 400, statusMessage: `Folders are limited to ${MAX_FOLDER_DEPTH} levels` })
  }

  try {
    const [folder] = await db
      .insert(noteFolders)
      .values({ name: body.name, parentId, userId: user.sub })
      .returning()
    return folder
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw createError({ statusCode: 409, statusMessage: 'A folder with this name already exists here' })
    }
    throw error
  }
})
