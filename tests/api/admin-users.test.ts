import { ApiClient, SEED_USERS, uniqueEmail } from '../helpers/api'

describe('admin user management', () => {
  let admin: ApiClient

  beforeAll(async () => {
    admin = new ApiClient()
    await admin.signInAs(SEED_USERS.admin.email)
  })

  it('is closed to signed-out visitors and to non-admins', async () => {
    expect((await new ApiClient().get('/api/admin/users')).status).toBe(401)
    const user = new ApiClient()
    await user.signInAs(SEED_USERS.user.email)
    expect((await user.get('/api/admin/users')).status).toBe(403)
  })

  it('finds a user by search', async () => {
    const { status, json } = await admin.get(`/api/admin/users?q=${encodeURIComponent(SEED_USERS.user.email)}`)
    expect(status).toBe(200)
    expect((json.users as { email: string }[]).map((u) => u.email)).toEqual([SEED_USERS.user.email])
  })

  it('adds a user, and disabling them ends their session at once', async () => {
    const email = uniqueEmail('added')
    const created = await admin.post('/api/admin/users', { email, name: 'Added' })
    expect(created.status).toBe(201)
    const id = created.json.id as number

    const person = new ApiClient()
    await person.signInAs(email)
    expect((await person.get('/api/auth/session')).json.user).toMatchObject({ email })

    expect((await admin.patch(`/api/admin/users/${id}`, { disabled: true })).status).toBe(200)
    expect((await person.get('/api/auth/session')).json.user).toBeNull()
  })

  it('will not let an admin demote or delete themselves', async () => {
    const { json: session } = await admin.get('/api/auth/session')
    const selfId = (session.user as { id: number }).id
    expect((await admin.patch(`/api/admin/users/${selfId}`, { role: 'user' })).status).toBe(422)
    expect((await admin.request('DELETE', `/api/admin/users/${selfId}`)).status).toBe(422)
  })
})
