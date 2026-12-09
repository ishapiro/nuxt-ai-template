import { sql } from 'drizzle-orm'
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

// Extend this schema as your app grows. Every change gets a hand-written migration in
// drizzle/migrations/ — load the db-migration skill (.claude/skills/db-migration) first.
// mode:'timestamp' columns store Unix SECONDS.

import { USER_ROLES } from '../../../utils/user-roles'

export { USER_ROLES, type UserRole } from '../../../utils/user-roles'

export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  // Always stored lowercased (every writer normalizes), so lookups are an exact match that can
  // use the UNIQUE index — a lower(email) = ? lookup cannot, and scans the table.
  email: text('email').notNull().unique(),
  name: text('name'),
  // Google's account id. Rows created by an emailed code or the admin "Add user" form carry a
  // 'pending:<uuid>' placeholder that the first Google sign-in replaces.
  googleSub: text('google_sub').notNull().unique(),
  role: text('role', { enum: USER_ROLES }).notNull().default('user'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  lastLoginAt: integer('last_login_at', { mode: 'timestamp' }),
  deletedAt: integer('deleted_at', { mode: 'timestamp' }),
  disabledAt: integer('disabled_at', { mode: 'timestamp' }),
  // Optional credential beside Google and the emailed code — null means none set. Format and
  // rules in server/utils/password.ts. Must never leave the server: it is absent from
  // SessionPayload and from every user select that feeds a response.
  passwordHash: text('password_hash'),
  // Copied into every session token and compared on every request (server/utils/auth.ts), so
  // bumping it signs the account out everywhere. Bumped on disable, delete, role change and any password change.
  sessionVersion: integer('session_version').notNull().default(0),
}, (table) => [
  // The admin user list orders by created_at or last_login_at.
  index('users_created_idx').on(table.createdAt),
  index('users_last_login_idx').on(table.lastLoginAt),
  // Admin rows only, for the last-admin guard (server/utils/last-admin.ts).
  index('users_admin_idx').on(table.id).where(sql`${table.role} = 'admin'`),
])

// One-time sign-in codes. Only the SHA-256 of the code is stored.
export const emailVerifications = sqliteTable('email_verifications', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  email: text('email').notNull(),
  // Plain TEXT with no SQL CHECK, so adding a purpose needs no migration.
  purpose: text('purpose', { enum: ['login'] }).notNull().default('login'),
  codeHash: text('code_hash').notNull(),
  // Random value also held in an httpOnly cookie by the browser that asked for the code. A
  // guess must present it, so nobody else can spend this code's attempts.
  browserNonce: text('browser_nonce').notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  attempts: integer('attempts').notNull().default(0),
  ipAddress: text('ip_address'),
  consumedAt: integer('consumed_at', { mode: 'timestamp' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
}, (table) => [
  index('email_verifications_email_idx').on(table.email, table.createdAt),
  index('email_verifications_ip_idx').on(table.ipAddress, table.createdAt),
  index('email_verifications_created_idx').on(table.createdAt),
])

// Which mail domains Google hosts, resolved by a DNS-over-HTTPS MX lookup and cached here
// (server/utils/email-domain.ts).
export const emailDomains = sqliteTable('email_domains', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  domain: text('domain').notNull().unique(),
  isGoogle: integer('is_google', { mode: 'boolean' }).notNull().default(false),
  checkedAt: integer('checked_at', { mode: 'timestamp' }).notNull(),
})

// Password activity, serving as both the sign-in attempt limiter and the trail of who changed
// whose password (server/utils/password-events.ts).
export const PASSWORD_EVENT_KINDS = ['login_ok', 'login_fail', 'set', 'change_self', 'change_admin', 'probe'] as const
export type PasswordEventKind = (typeof PASSWORD_EVENT_KINDS)[number]

export const passwordEvents = sqliteTable('password_events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  // Lowercased, and recorded even when no user matches — that is what lets the limiter
  // throttle guesses at addresses that don't exist exactly like ones that do.
  email: text('email').notNull(),
  // Deliberately not a declared FK: the trail must outlive a hard-deleted user.
  userId: integer('user_id'),
  // Set only for change_admin — which admin typed the password.
  actorUserId: integer('actor_user_id'),
  kind: text('kind', { enum: PASSWORD_EVENT_KINDS }).notNull(),
  ipAddress: text('ip_address'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
}, (table) => [
  index('password_events_email_idx').on(table.email, table.createdAt),
  index('password_events_ip_idx').on(table.ipAddress, table.createdAt),
  index('password_events_user_idx').on(table.userId),
  index('password_events_created_idx').on(table.createdAt),
])

// Unhandled 5xx errors (server/plugins/error-logger.ts) and failures code chose to record
// (logError in server/utils/error-log.ts). userId has no FK — an error may have no user, or the
// user may be deleted, and logging must never fail on a missing reference.
export const errorLogs = sqliteTable('error_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  source: text('source').notNull(),            // e.g. 'api', 'email'
  method: text('method'),                      // HTTP method, when known
  path: text('path'),                          // request path without the query string
  statusCode: integer('status_code'),
  message: text('message').notNull(),
  detail: text('detail'),                      // JSON: cause chain, stack, context
  userId: integer('user_id'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
}, (table) => [
  // The admin list orders by created_at alone or filters by source first; the user page filters
  // by user_id. Without these every read scans the table.
  index('error_logs_created_idx').on(table.createdAt),
  index('error_logs_source_created_idx').on(table.source, table.createdAt),
  index('error_logs_user_created_idx').on(table.userId, table.createdAt),
])

// Small key/value store for app state that is not worth a table (server/utils/settings.ts).
// Values are JSON text.
export const appSettings = sqliteTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value'),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
})
