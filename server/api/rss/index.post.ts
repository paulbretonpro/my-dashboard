import { z } from 'zod'
import { db } from '~~/server/db'
import { rssSources } from '~~/server/db/schema'
import { httpUrlSchema } from '~~/server/utils/validation'

// Only these fields can be set by a user: is_active, field_mapping and source_type_id stay server-side
const rssSourceCreateSchema = z.object({
  name: z.string().trim().min(1).max(200),
  url: httpUrlSchema,
  siteUrl: httpUrlSchema.optional().catch(undefined)
})

export default defineEventHandler(async (event) => {
  await requireUserAuth(event)

  const result = rssSourceCreateSchema.safeParse(await readBody(event))
  if (!result.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Name and a valid http(s) URL are required'
    })
  }

  const { name, url, siteUrl } = result.data

  const insertedRss = await db
    .insert(rssSources)
    .values({ name, url, siteUrl: siteUrl ?? null })
    .returning()

  return insertedRss
})
