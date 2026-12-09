import { errorLogFields } from '~/server/utils/db-errors'
import { errorLogRow } from '~/server/utils/error-log'

describe('errorLogFields', () => {
  const d1 = new Error('D1_ERROR: Network connection lost.')
  const drizzle = new Error('Failed query: select "id" from "users" where "users"."disabled_at" = ?\nparams: 0', { cause: d1 })
  const h3 = Object.assign(new Error(drizzle.message, { cause: drizzle }), { name: 'H3Error' })

  it('puts the D1 reason ahead of the Drizzle query text', () => {
    const { message, detail } = errorLogFields(h3)
    expect(message.startsWith('D1_ERROR: Network connection lost.')).toBe(true)
    expect(message).toContain('Failed query: select')
    expect(detail.cause).toBe('D1_ERROR: Network connection lost.')
    expect(detail.name).toBe('H3Error')
  })

  it('does not repeat the message H3 copies from the error it wraps', () => {
    expect(errorLogFields(h3).message.match(/Failed query/g)).toHaveLength(1)
  })

  it('keeps a causeless error unchanged', () => {
    const { message, detail } = errorLogFields(new Error('boom'))
    expect(message).toBe('boom')
    expect(detail.cause).toBeUndefined()
  })

  it('carries the context a re-throwing route attached', () => {
    const err = Object.assign(new Error('Request contains an invalid argument.'), { data: { message: 'x', context: { plan: 'pro', attempt: 2 } } })
    expect(errorLogFields(err).detail.context).toEqual({ plan: 'pro', attempt: 2 })
    expect(errorLogFields(new Error('boom')).detail.context).toBeUndefined()
  })

  it('falls back for a non-Error throw', () => {
    expect(errorLogFields(undefined).message).toBe('Unknown server error')
  })
})

describe('errorLogRow', () => {
  const d1 = new Error('D1_ERROR: no such column: archived_at: SQLITE_ERROR')
  const drizzle = new Error('Failed query: insert into "projects" (…) values (…)\nparams: demo,8', { cause: d1 })

  it('leads with the D1 reason a task or hook would otherwise drop', () => {
    const row = errorLogRow({ source: 'sync', message: 'project sync', error: drizzle, detail: { projectId: 8 } })
    expect(row.message.startsWith('project sync: D1_ERROR: no such column: archived_at')).toBe(true)
    expect(row.message).toContain('Failed query: insert')
    expect(JSON.parse(row.detail ?? '{}')).toEqual({ projectId: 8, cause: 'D1_ERROR: no such column: archived_at: SQLITE_ERROR' })
  })

  it('leaves a row without an error exactly as before', () => {
    expect(errorLogRow({ source: 'x', message: 'plain', detail: [1] })).toEqual({ message: 'plain', detail: '[1]' })
    expect(errorLogRow({ source: 'x', message: 'plain' })).toEqual({ message: 'plain', detail: null })
  })
})
