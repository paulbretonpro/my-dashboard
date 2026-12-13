import { desc, eq } from 'drizzle-orm'
import { db } from '~~/server/db'
import { apiTokens } from '~~/server/db/schema'

export default defineEventHandler(async (event) => {
  const user = await requireUserAuth(event)

  return db
    .select({
      id: apiTokens.id,
      name: apiTokens.name,
      tokenPrefix: apiTokens.tokenPrefix,
      lastUsedAt: apiTokens.lastUsedAt,
      createdAt: apiTokens.createdAt
    })
    .from(apiTokens)
    .where(eq(apiTokens.userId, user.sub))
    .orderBy(desc(apiTokens.createdAt))
})
