import { z } from 'zod'
import { db } from '~~/server/db'
import { summary, summaryArticles } from '~~/server/db/schema'
import { httpUrlSchema } from '~~/server/utils/validation'

const summaryCreateSchema = z.object({
  title: z.string().trim().min(1),
  content: z.string(),
  articleId: z.number().int().positive().optional(),
  url: httpUrlSchema.optional()
})

export default defineEventHandler(async (event) => {
  const user = await requireUserAuth(event)
  const body = await readValidatedBody(event, summaryCreateSchema.parse)

  const [insertedSummary] = await db
    .insert(summary)
    .values({
      title: body.title,
      content: body.content,
      userId: user.sub
    })
    .returning()

  if (!insertedSummary) {
    throw createError({ statusCode: 500, statusMessage: 'Failed to create summary' })
  }

  if (body.url || body.articleId) {
    await db.insert(summaryArticles).values({
      summaryId: insertedSummary.id,
      articleId: body.articleId,
      url: body.url ?? ''
    })
  }

  return insertedSummary
})
