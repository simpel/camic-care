import { sign, verify } from 'jsonwebtoken'
import { pbkdf2Sync } from 'node:crypto'

let JWT_SECRET = 'default-secret-change-in-production'
const JWT_EXPIRES_IN = '24h'

// Set JWT_SECRET from environment if available
if (typeof process !== 'undefined' && process.env?.JWT_SECRET) {
  JWT_SECRET = process.env.JWT_SECRET
}

export interface JWTPayload {
  role: 'admin'
  iat?: number
  exp?: number
}

export function signToken(payload: Omit<JWTPayload, 'iat' | 'exp'>): string {
  return sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN })
}

export function verifyToken(token: string): JWTPayload | null {
  try {
    return verify(token, JWT_SECRET) as JWTPayload
  } catch {
    return null
  }
}

export function hashPassword(password: string): string {
  return pbkdf2Sync(password, 'therapy-salt', 100000, 64, 'sha256').toString('hex')
}

export function verifyPassword(password: string, hash: string): boolean {
  const computed = pbkdf2Sync(password, 'therapy-salt', 100000, 64, 'sha256').toString('hex')
  return computed === hash
}

export function extractTokenFromCookie(cookieHeader?: string): string | null {
  if (!cookieHeader) return null
  const cookies = cookieHeader.split(';').map(c => c.trim())
  for (const cookie of cookies) {
    if (cookie.startsWith('admin_token=')) {
      return cookie.substring('admin_token='.length)
    }
  }
  return null
}
