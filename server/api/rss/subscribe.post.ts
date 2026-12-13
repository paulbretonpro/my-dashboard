import { db } from '~~/server/db'
import { rssSources, userSources } from '~~/server/db/schema'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { requireUserAuth } from '~~/server/utils/user'
import { httpUrlSchema } from '~~/server/utils/validation'

const subscribeSchema = z.object({
  url: httpUrlSchema,
  name: z.string().trim().min(1).max(200),
  siteUrl: httpUrlSchema.optional().catch(undefined)
})

export default defineEventHandler(async (event) => {
  const user = await requireUserAuth(event)
  const parsed = subscribeSchema.safeParse(await readBody(event))

  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'A valid http(s) URL and a name are required'
    })
  }

  const body = parsed.data

  // 1. Check if the RSS source already exists in our database
  let [source] = await db
    .select()
    .from(rssSources)
    .where(eq(rssSources.url, body.url))

  // 2. If it does not exist, insert it into rssSources
  if (!source) {
    const [newSource] = await db
      .insert(rssSources)
      .values({
        name: body.name,
        url: body.url,
        siteUrl: body.siteUrl || null,
        isActive: true
      })
      .returning()
    source = newSource
  }

  if (!source) {
    throw createError({
      statusCode: 500,
      statusMessage: 'Failed to create or retrieve RSS source'
    })
  }

  const sourceId = source.id

  // 3. Check if the user is already subscribed to this source
  const [existingSubscription] = await db
    .select()
    .from(userSources)
    .where(and(eq(userSources.userId, user.sub), eq(userSources.rssSourceId, sourceId)))

  // 4. If not subscribed, create the subscription
  if (!existingSubscription) {
    await db
      .insert(userSources)
      .values({
        userId: user.sub,
        rssSourceId: sourceId
      })
  }

  return {
    success: true,
    sourceId: sourceId,
    isNewSubscription: !existingSubscription
  }
})
