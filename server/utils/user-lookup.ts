import { eq } from 'drizzle-orm'
import type { Db } from '~/server/utils/db'
import { users, type UserRole } from '~/server/utils/db/schema'

export interface UserLookupRow {
  id: number
  email: string
  name: string | null
  googleSub: string
  role: UserRole
  deletedAt: Date | null
  disabledAt: Date | null
  sessionVersion: number
}

const LOOKUP_COLUMNS = {
  id: users.id,
  email: users.email,
  name: users.name,
  googleSub: users.googleSub,
  role: users.role,
  deletedAt: users.deletedAt,
  disabledAt: users.disabledAt,
  sessionVersion: users.sessionVersion,
}

// Email identity is case-insensitive. Every writer stores it lowercased, so the lookup
// lowercases the input and matches exactly — which uses users_email_unique, where a
// lower(email) = ? comparison would scan the whole table.
export async function findUserByEmail(db: Db, email: string): Promise<UserLookupRow | undefined> {
  const normalized = email.trim().toLowerCase()
  if (!normalized) return undefined
  const [row] = await db.select(LOOKUP_COLUMNS).from(users).where(eq(users.email, normalized)).limit(1)
  return row
}

// Same lookup, plus the credential. Kept separate from findUserByEmail because
// UserLookupRow gets passed around and partially spread into responses — the hash must not
// ride along anywhere it isn't explicitly wanted.
export interface UserCredentialRow extends UserLookupRow {
  passwordHash: string | null
}

export async function findUserCredentialByEmail(db: Db, email: string): Promise<UserCredentialRow | undefined> {
  const normalized = email.trim().toLowerCase()
  if (!normalized) return undefined
  const [row] = await db
    .select({ ...LOOKUP_COLUMNS, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.email, normalized))
    .limit(1)
  return row
}
