import { ApiClient, SEED_USERS } from '../helpers/api'

describe('admin database and error log', () => {
  let admin: ApiClient

  beforeAll(async () => {
    admin = new ApiClient()
    await admin.signInAs(SEED_USERS.admin.email)
  })

  it('describes the schema even without Cloudflare analytics credentials', async () => {
    const { status, json } = await admin.get('/api/admin/database')
    expect(status).toBe(200)
    expect((json.schema as { tableCount: number }).tableCount).toBeGreaterThan(0)
  })

  it('refuses to clear the error log without the confirmation word', async () => {
    expect((await admin.request('DELETE', '/api/admin/errors')).status).toBe(422)
  })
})
