import { z } from 'zod'
import { db } from '~~/server/db'
import { notes } from '~~/server/db/schema'

const noteCreateSchema = z.object({
  title: z.string().trim().min(1),
  content: z.string()
})

export default defineEventHandler(async (event) => {
  const user = await requireUserAuth(event)
  const body = await readValidatedBody(event, noteCreateSchema.parse)

  const [insertedNote] = await db
    .insert(notes)
    .values({
      title: body.title,
      content: body.content,
      userId: user.sub
    })
    .returning()

  return insertedNote
})
