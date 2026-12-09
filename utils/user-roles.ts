// Shared by the schema and the client. Kept out of server/utils/db/schema.ts so pages can import
// the list without pulling Drizzle into the browser bundle.
export const USER_ROLES = ['admin', 'user'] as const
export type UserRole = (typeof USER_ROLES)[number]
