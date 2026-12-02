import { createContext, useContext } from 'react'
import { API_BASE_URL, apiFetch } from './api'

// What the app needs from sign-in, whichever way this device is signed in:
// the API's own device session (no sign-in SDK) or Privy (first sign-in).
export type AuthValue = {
  ready: boolean
  authenticated: boolean
  user: Record<string, unknown> | null
  login: () => Promise<unknown> | void
  logout: () => Promise<void>
  getAccessToken: () => Promise<string | null>
}

export const AuthContext = createContext<AuthValue | null>(null)

export const useAuth = (): AuthValue => {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth requires an auth provider')
  return value
}

// After an explicit sign-out the next open must not silently re-sign-in from
// Privy's own persisted session; the Privy gate clears it first.
const SIGNED_OUT_KEY = 'aifit:signed-out'

export const signedOutPending = () => {
  try { return localStorage.getItem(SIGNED_OUT_KEY) === '1' } catch { return false }
}

export const setSignedOutPending = (value: boolean) => {
  try {
    if (value) localStorage.setItem(SIGNED_OUT_KEY, '1')
    else localStorage.removeItem(SIGNED_OUT_KEY)
  } catch { /* storage unavailable: nothing to remember */ }
}

export type DeviceIdentity = { subject: string; email: string | null }

/** Who this device is, from its own session cookie (renewed by this call), or null. */
export const fetchDeviceIdentity = async (): Promise<DeviceIdentity | null> => {
  try {
    const response = await apiFetch(`${API_BASE_URL}/v1/device/me`)
    if (!response.ok) return null
    const body = await response.json() as Partial<DeviceIdentity>
    return typeof body.subject === 'string' && body.subject ? { subject: body.subject, email: body.email ?? null } : null
  } catch {
    return null
  }
}

/** First sign-in on a device: a verified Privy token asks the API for this device's own session. */
export const mintDeviceSession = async (accessToken: string) => {
  await apiFetch(`${API_BASE_URL}/v1/device/session`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
  })
}

export const endDeviceSession = async () => {
  await apiFetch(`${API_BASE_URL}/v1/device/session`, { method: 'DELETE' }).catch(() => undefined)
}

/** The app opened on this device's own session: signed in, no SDK, no token. */
export const deviceAuthValue = (identity: DeviceIdentity): AuthValue => ({
  ready: true,
  authenticated: true,
  user: { id: identity.subject, email: identity.email ? { address: identity.email } : null },
  login: () => undefined,
  logout: async () => {
    setSignedOutPending(true)
    await endDeviceSession()
    window.location.reload()
  },
  getAccessToken: async () => null,
})
