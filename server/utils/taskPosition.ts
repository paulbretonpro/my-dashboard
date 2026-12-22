const MAX_POSITION = 1_000_000

/** Validates a coordinate of a card on the roadmap canvas. Throws a 400 when it is invalid. */
export const parseTaskPosition = (value: unknown): number => {
  if (typeof value !== 'number' || !Number.isInteger(value) || Math.abs(value) > MAX_POSITION) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid position value' })
  }
  return value
}
