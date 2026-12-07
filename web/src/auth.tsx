import { createContext, useContext } from 'react'
import { API_BASE_URL, apiFetch, isProd } from './api'

// What the app needs from sign-in, whichever way this device is signed in:
// the API's own device session (no sign-in SDK) or Privy (first sign-in).
// In production the app origin proxies these endpoints to the API (vercel.json),
// so Safari treats the session cookie as first-party.
const DEVICE_API = isProd ? '' : API_BASE_URL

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

// Only a device that holds a session asks the API about it: a new visitor goes
// straight to sign-in without waiting on that round trip. The identity it last
// confirmed lets it open at once while the check runs.
const DEVICE_HINT_KEY = 'aifit:device'
const DEVICE_IDENTITY_KEY = 'aifit:device-identity'

export type DeviceIdentity = { subject: string; email: string | null }

const deviceHint = (value?: boolean) => {
  try {
    if (value === true) localStorage.setItem(DEVICE_HINT_KEY, '1')
    else if (value === false) {
      localStorage.removeItem(DEVICE_HINT_KEY)
      localStorage.removeItem(DEVICE_IDENTITY_KEY)
    } else return localStorage.getItem(DEVICE_HINT_KEY) === '1'
  } catch { /* storage unavailable: the device signs in again */ }
  return false
}

export const hasDeviceSession = () => deviceHint()

/** The identity this device's session last confirmed, or null. */
export const cachedDeviceIdentity = (): DeviceIdentity | null => {
  if (!deviceHint()) return null
  try {
    const stored = JSON.parse(localStorage.getItem(DEVICE_IDENTITY_KEY) ?? 'null') as Partial<DeviceIdentity> | null
    return typeof stored?.subject === 'string' && stored.subject ? { subject: stored.subject, email: stored.email ?? null } : null
  } catch {
    return null
  }
}

/** Who this device is, from its own session cookie (renewed by this call), or null. */
export const fetchDeviceIdentity = async (): Promise<DeviceIdentity | null> => {
  if (!deviceHint()) return null
  try {
    const response = await apiFetch(`${DEVICE_API}/v1/device/me`)
    if (!response.ok) {
      if (response.status === 401) deviceHint(false)
      return null
    }
    const body = await response.json() as Partial<DeviceIdentity>
    if (typeof body.subject !== 'string' || !body.subject) return null
    const identity = { subject: body.subject, email: body.email ?? null }
    try { localStorage.setItem(DEVICE_IDENTITY_KEY, JSON.stringify(identity)) } catch { /* opens after the check next time */ }
    return identity
  } catch {
    return null
  }
}

/** First sign-in on a device: a verified Privy token asks the API for this device's own session. */
export const mintDeviceSession = async (accessToken: string) => {
  const response = await apiFetch(`${DEVICE_API}/v1/device/session`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (response.ok) deviceHint(true)
}

export const endDeviceSession = async () => {
  deviceHint(false)
  await apiFetch(`${DEVICE_API}/v1/device/session`, { method: 'DELETE' }).catch(() => undefined)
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
