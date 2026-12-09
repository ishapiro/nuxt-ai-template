import { errorLogs } from '~/server/utils/db/schema'
import { CLEAR_ERRORS_CONFIRMATION } from '~/utils/admin-confirm'

// Clear the entire error log. The viewer is for triage, not an audit trail — admins clear it
// once issues are addressed. The confirmation word keeps a stray request (or a mis-click on a
// half-loaded page) from wiping it.
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  if (getQuery(event).confirm !== CLEAR_ERRORS_CONFIRMATION) {
    throw createError({ statusCode: 422, message: `Type ${CLEAR_ERRORS_CONFIRMATION} to confirm clearing the whole log.` })
  }
  await useDb(event).delete(errorLogs)
  return { ok: true }
})
