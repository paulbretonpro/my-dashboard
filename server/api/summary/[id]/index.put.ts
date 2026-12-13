import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~~/server/db'
import { summary } from '~~/server/db/schema'

const summaryUpdateSchema = z.object({
  title: z.string().trim().min(1),
  content: z.string().min(1)
})

export default defineEventHandler(async (event) => {
  const user = await requireUserAuth(event)
  const id = Number(getRouterParam(event, 'id'))

  if (!Number.isFinite(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid summary id' })
  }

  const result = summaryUpdateSchema.safeParse(await readBody(event))
  if (!result.success) {
    throw createError({ statusCode: 400, statusMessage: 'Content and title are required' })
  }

  const [updatedSummary] = await db
    .update(summary)
    .set({ title: result.data.title, content: result.data.content })
    .where(and(eq(summary.userId, user.sub), eq(summary.id, id)))
    .returning()

  if (!updatedSummary) {
    throw createError({ statusCode: 404, statusMessage: 'Résumé non trouvé' })
  }

  return updatedSummary
})
