import { createHash, randomBytes } from 'node:crypto'
import type { H3Event } from 'h3'
import { eq } from 'drizzle-orm'
import { db } from '~~/server/db'
import { apiTokens } from '~~/server/db/schema'

const API_TOKEN_PREFIX = 'mdb_'

export const hashApiToken = (token: string) => createHash('sha256').update(token).digest('hex')

/** Creates a random token. Only its hash is meant to be stored. */
export const generateApiToken = () => {
  const token = `${API_TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`

  return {
    token,
    tokenHash: hashApiToken(token),
    // Enough to recognise the token in the settings list, not enough to use it
    tokenPrefix: token.slice(0, API_TOKEN_PREFIX.length + 6)
  }
}

/**
 * Resolves the user behind the `Authorization: Bearer <token>` header.
 * Throws a 401 when the header is missing or the token is unknown or revoked.
 */
export const requireApiTokenUser = async (event: H3Event) => {
  const header = getRequestHeader(event, 'authorization') ?? ''
  const [scheme, token] = header.trim().split(/\s+/)

  if (scheme?.toLowerCase() !== 'bearer' || !token?.startsWith(API_TOKEN_PREFIX)) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }

  const [row] = await db
    .update(apiTokens)
    .set({ lastUsedAt: new Date() })
    .where(eq(apiTokens.tokenHash, hashApiToken(token)))
    .returning({ id: apiTokens.id, userId: apiTokens.userId })

  if (!row) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }

  return { userId: row.userId, tokenId: row.id }
}
