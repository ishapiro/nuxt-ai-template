import { eq } from 'drizzle-orm'
import { users } from '~/server/utils/db/schema'

const NAME_MAX = 100

// Self-service profile edit. Only the display name: the email is the identity key, and changing
// it would need proof of the new address.
export default defineEventHandler(async (event) => {
  const session = await requireSession(event)
  const body = await readBody<{ name?: unknown } | null>(event)
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  if (name.length > NAME_MAX) {
    throw createError({ statusCode: 422, data: { errors: { name: `Use at most ${NAME_MAX} characters` } } })
  }

  const [updated] = await useDb(event)
    .update(users)
    .set({ name: name || null })
    .where(eq(users.id, session.sub))
    .returning({ name: users.name })
  if (!updated) throw createError({ statusCode: 404, message: 'Account not found' })

  return { name: updated.name }
})
