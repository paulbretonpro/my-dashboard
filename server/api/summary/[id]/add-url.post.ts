// API pour ajouter une url à un résumé id à la table summaryArticles
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~~/server/db'
import { summary, summaryArticles } from '~~/server/db/schema'
import { httpUrlSchema } from '~~/server/utils/validation'

const addUrlSchema = z.object({ url: httpUrlSchema })

export default defineEventHandler(async (event) => {
  const user = await requireUserAuth(event)
  const id = Number(getRouterParam(event, 'id'))

  if (!Number.isFinite(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid summary id' })
  }

  const result = addUrlSchema.safeParse(await readBody(event))
  if (!result.success) {
    throw createError({ statusCode: 400, statusMessage: 'A valid http(s) URL is required' })
  }

  // The summary must belong to the current user
  const owned = await db.query.summary.findFirst({
    where: and(eq(summary.id, id), eq(summary.userId, user.sub))
  })

  if (!owned) {
    throw createError({ statusCode: 404, statusMessage: 'Résumé non trouvé' })
  }

  await db.insert(summaryArticles).values({
    summaryId: id,
    url: result.data.url
  })

  return { success: true }
})
