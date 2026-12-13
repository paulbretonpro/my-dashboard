import { and, eq } from 'drizzle-orm'
import { db } from '~~/server/db'
import { apiTokens } from '~~/server/db/schema'

export default defineEventHandler(async (event) => {
  const user = await requireUserAuth(event)
  const id = Number(getRouterParam(event, 'id'))

  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid token id' })
  }

  // Only the owner can revoke the token: the user id is part of the WHERE clause
  const [deleted] = await db
    .delete(apiTokens)
    .where(and(eq(apiTokens.id, id), eq(apiTokens.userId, user.sub)))
    .returning({ id: apiTokens.id })

  if (!deleted) {
    throw createError({ statusCode: 404, statusMessage: 'Token not found' })
  }

  return { success: true }
})
