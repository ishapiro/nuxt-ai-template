import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

// Extend this schema as your app grows.
// After adding or changing columns, run:
//   1. npm run db:generate  (creates a new SQL migration file)
//   2. npm run db:migrate   (applies it locally)
//   3. npm run db:migrate:remote  (applies it to production)

export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  email: text('email').notNull().unique(),
  name: text('name'),
  googleSub: text('google_sub').notNull().unique(),
  role: text('role', { enum: ['admin', 'user'] }).notNull().default('user'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  lastLoginAt: integer('last_login_at', { mode: 'timestamp' }),
  deletedAt: integer('deleted_at', { mode: 'timestamp' }),
})

export type User = typeof users.$inferSelect
