import { eq, sql } from 'drizzle-orm'
import { users } from '~/server/utils/db/schema'
import { hashPassword } from '~/server/utils/password'
import { recordPasswordEvent } from '~/server/utils/password-events'
import { validatePasswordPair } from '~/utils/password-policy'
import { textOf } from '~/utils/text-input'

// Support-desk password reset.
//
// A password an admin typed is a shared secret, not evidence of the user's identity — the
// admin knows it and could sign in as them. That is accepted here as the cost of a support
// tool, and bounded two ways: the action is recorded in password_events with the acting
// admin's id (a row that outlives even a hard-deleted user), and it is refused for self, so
// an admin changing their own password must go through /account and prove the current one.
export default defineEventHandler(async (event) => {
  const session = await requireAdmin(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id)) throw createError({ statusCode: 400, message: 'Invalid user id' })

  if (id === session.sub) {
    throw createError({
      statusCode: 422,
      data: { errors: { password: 'Change your own password from your account page.' } },
    })
  }

  const db = useDb(event)
  const [target] = await db
    .select({ id: users.id, email: users.email, deletedAt: users.deletedAt })
    .from(users)
    .where(eq(users.id, id))
    .limit(1)
  if (!target) throw createError({ statusCode: 404, message: 'User not found' })
  if (target.deletedAt) {
    throw createError({ statusCode: 422, data: { errors: { password: 'This account has been deleted.' } } })
  }

  const email = target.email

  const body = await readBody<{ password?: unknown; confirmPassword?: unknown } | null>(event)
  const password = textOf(body?.password)
  const errors = validatePasswordPair(password, textOf(body?.confirmPassword), { email })
  if (Object.keys(errors).length) throw createError({ statusCode: 422, data: { errors } })

  // Never report a credential change that matched no row — the admin would tell the user a
  // password that does not work.
  const [updated] = await db
    .update(users)
    // A reset is usually the answer to a lost or stolen credential, so end every live session too.
    .set({ passwordHash: await hashPassword(password), sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, id))
    .returning({ id: users.id })

  if (!updated) {
    throw createError({ statusCode: 404, message: 'That account no longer exists — the password was not changed.' })
  }

  await recordPasswordEvent(event, db, {
    email,
    kind: 'change_admin',
    userId: id,
    actorUserId: session.sub,
  })

  return { ok: true }
})
