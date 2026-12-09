import { ApiClient } from '../helpers/api'

describe('health and session', () => {
  it('reports the database reachable', async () => {
    const { status, json } = await new ApiClient().get('/api/health')
    expect(status).toBe(200)
    expect(json).toEqual({ ok: true })
  })

  it('has no user without a session cookie', async () => {
    const { status, json } = await new ApiClient().get('/api/auth/session')
    expect(status).toBe(200)
    expect(json).toEqual({ user: null })
  })
})
