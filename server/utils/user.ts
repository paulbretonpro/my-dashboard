import type { H3Event } from 'h3'
import { and, eq } from 'drizzle-orm'
import { serverSupabaseUser } from '#supabase/server'
import { db } from '~~/server/db'
import { taskTags } from '~~/server/db/schema'

export const requireUserAuth = async (event: H3Event) => {
  // Récupération de l'utilisateur connecté
  const user = await serverSupabaseUser(event)
  if (user === null) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }

  return user
}

/** Throws a 400 when the tag does not exist or belongs to another user. */
export const assertTagOwnership = async (tagId: number | null | undefined, userId: string) => {
  if (tagId === null || tagId === undefined) return

  const tag = await db.query.taskTags.findFirst({
    where: and(eq(taskTags.id, tagId), eq(taskTags.userId, userId))
  })

  if (!tag) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid tagId value' })
  }
}
