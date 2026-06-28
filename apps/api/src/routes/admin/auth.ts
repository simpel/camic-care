import { Hono } from 'hono'
import { z } from 'zod'
import { signToken, verifyPassword, extractTokenFromCookie, verifyToken, hashPassword } from '../../utils/jwt'

type Bindings = { DB?: D1Database }
const router = new Hono<{ Bindings: Bindings }>()

let ADMIN_USERNAME = 'admin'
let ADMIN_PASSWORD_HASH = ''

if (typeof process !== 'undefined') {
  ADMIN_USERNAME = process.env?.ADMIN_USERNAME || 'admin'
  ADMIN_PASSWORD_HASH = process.env?.ADMIN_PASSWORD_HASH || ''
}

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
})

router.post('/login', async (c) => {
  try {
    const body = await c.req.json()
    const { username, password } = loginSchema.parse(body)

    if (username !== ADMIN_USERNAME) {
      return c.json({ error: 'Invalid credentials' }, 401)
    }

    if (!ADMIN_PASSWORD_HASH) {
      return c.json({ error: 'Admin password not configured' }, 500)
    }

    if (!verifyPassword(password, ADMIN_PASSWORD_HASH)) {
      return c.json({ error: 'Invalid credentials' }, 401)
    }

    const token = signToken({ role: 'admin' })

    c.header('Set-Cookie', `admin_token=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`)
    return c.json({ success: true, token })
  } catch (error) {
    return c.json({ error: 'Invalid request' }, 400)
  }
})

router.post('/logout', (c) => {
  c.header('Set-Cookie', `admin_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`)
  return c.json({ success: true })
})

router.get('/verify', (c) => {
  const cookieHeader = c.req.header('cookie')
  const token = extractTokenFromCookie(cookieHeader)

  if (!token) {
    return c.json({ authenticated: false }, 401)
  }

  const payload = verifyToken(token)
  if (!payload) {
    return c.json({ authenticated: false }, 401)
  }

  return c.json({ authenticated: true, role: payload.role })
})

router.post('/change-password', async (c) => {
  try {
    const body = await c.req.json()
    const { currentPassword, newPassword } = z
      .object({
        currentPassword: z.string().min(1),
        newPassword: z.string().min(8),
      })
      .parse(body)

    // Verify current password
    if (!verifyPassword(currentPassword, ADMIN_PASSWORD_HASH)) {
      return c.json({ error: 'Current password is incorrect' }, 401)
    }

    // Hash new password
    const newHash = hashPassword(newPassword)

    // In a real app, you'd update this in a database
    // For now, we'll just return success but note that the new password
    // won't be persisted without updating the environment variable
    return c.json({
      success: true,
      message:
        'Password changed successfully. Note: To persist this change, update ADMIN_PASSWORD_HASH in your Cloudflare secrets.',
      newHash: newHash,
    })
  } catch (error) {
    return c.json({ error: 'Invalid request' }, 400)
  }
})

export default router
