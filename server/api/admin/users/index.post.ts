import { eq } from 'drizzle-orm'
import { USER_ROLES, users, type UserRole } from '~/server/utils/db/schema'
import { isUniqueViolation } from '~/server/utils/db-errors'
import { hashPassword } from '~/server/utils/password'
import { recordPasswordEvent } from '~/server/utils/password-events'
import { usableEmail } from '~/utils/email-address'
import { validatePasswordPair } from '~/utils/password-policy'
import { textOf } from '~/utils/text-input'

const NAME_MAX = 100

// Pre-provision an account. The person signs in with Google (the row is adopted by email),
// an emailed code, or — when one is set here — a password.
export default defineEventHandler(async (event) => {
  const session = await requireAdmin(event)
  const db = useDb(event)

  const body = await readBody<{ email?: unknown; name?: unknown; role?: unknown; password?: unknown; confirmPassword?: unknown } | null>(event)
  const email = usableEmail(body?.email)
  if (!email) {
    throw createError({ statusCode: 422, data: { errors: { email: 'A valid email is required' } } })
  }

  const role: UserRole = body?.role == null
    ? 'user'
    : (USER_ROLES as readonly unknown[]).includes(body.role)
      ? (body.role as UserRole)
      : (() => { throw createError({ statusCode: 422, message: `role must be one of: ${USER_ROLES.join(', ')}` }) })()

  const name = textOf(body?.name).trim() || null
  if (name && name.length > NAME_MAX) {
    throw createError({ statusCode: 422, data: { errors: { name: `Use at most ${NAME_MAX} characters` } } })
  }

  // Optional: an account created without one still signs in with Google or an emailed code.
  const password = textOf(body?.password)
  if (password) {
    const errors = validatePasswordPair(password, textOf(body?.confirmPassword), { email })
    if (Object.keys(errors).length) throw createError({ statusCode: 422, data: { errors } })
  }

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1)
  if (existing) {
    throw createError({ statusCode: 409, data: { errors: { email: 'A user with this email already exists.' } } })
  }

  let created: { id: number } | undefined
  try {
    [created] = await db.insert(users).values({
      email,
      name,
      googleSub: `pending:${crypto.randomUUID()}`,
      role,
      createdAt: new Date(),
      passwordHash: password ? await hashPassword(password) : null,
    }).returning({ id: users.id })
  } catch (err) {
    // The person signed up at the same moment.
    if (isUniqueViolation(err)) throw createError({ statusCode: 409, data: { errors: { email: 'A user with this email already exists.' } } })
    throw err
  }
  if (!created) throw createError({ statusCode: 500, message: 'Failed to create user' })

  // A password the admin typed is one they know, so the acting admin is recorded against it.
  if (password) {
    await recordPasswordEvent(event, db, { email, kind: 'change_admin', userId: created.id, actorUserId: session.sub })
  }

  setResponseStatus(event, 201)
  return { id: created.id }
})
