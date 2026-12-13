import { count, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~~/server/db'
import { apiTokens } from '~~/server/db/schema'

const MAX_TOKENS_PER_USER = 20

const tokenCreateSchema = z.object({
  name: z.string().trim().min(1).max(100)
})

export default defineEventHandler(async (event) => {
  const user = await requireUserAuth(event)
  const body = await readValidatedBody(event, tokenCreateSchema.parse)

  const [countRow] = await db
    .select({ total: count() })
    .from(apiTokens)
    .where(eq(apiTokens.userId, user.sub))

  if ((countRow?.total ?? 0) >= MAX_TOKENS_PER_USER) {
    throw createError({ statusCode: 400, statusMessage: 'Too many tokens, revoke one first' })
  }

  const { token, tokenHash, tokenPrefix } = generateApiToken()

  const [created] = await db
    .insert(apiTokens)
    .values({ name: body.name, tokenHash, tokenPrefix, userId: user.sub })
    .returning({
      id: apiTokens.id,
      name: apiTokens.name,
      tokenPrefix: apiTokens.tokenPrefix,
      lastUsedAt: apiTokens.lastUsedAt,
      createdAt: apiTokens.createdAt
    })

  // The plain token is returned once and never stored
  return { ...created, token }
})
