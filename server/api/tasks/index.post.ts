import { db } from '~~/server/db'
import { tasks } from '~~/server/db/schema'

export default defineEventHandler(async (event) => {
  const body = await readBody<any>(event)
  const user = await requireUserAuth(event)

  const deadline = body.deadline ? new Date(body.deadline) : null
  if (deadline && Number.isNaN(deadline.getTime())) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid deadline date' })
  }

  const tagId = body.tagId ? Number(body.tagId) : null
  if (tagId && (!Number.isInteger(tagId) || tagId <= 0)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid tagId value' })
  }

  if (typeof body.title !== 'string' || !body.title.trim()) {
    throw createError({ statusCode: 400, statusMessage: 'Title is required' })
  }

  const status = body.status || 'todo'
  if (!['todo', 'pending', 'done'].includes(status)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid status value' })
  }

  if (body.content !== undefined && body.content !== null && typeof body.content !== 'string') {
    throw createError({ statusCode: 400, statusMessage: 'Invalid content value' })
  }

  await assertTagOwnership(tagId, user.sub)

  const insertedTask = await db
    .insert(tasks)
    .values({
      title: body.title.trim(),
      content: body.content,
      status,
      deadline: deadline,
      tagId: tagId,
      userId: user.sub
    })
    .returning()

  return insertedTask
})
