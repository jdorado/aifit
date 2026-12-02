// The API answers a signed-in device's own session cookie as well as a Privy bearer token.
export const isProd = (process.env.NODE_ENV || '').trim() === 'production'

const getLocalRuntimeApiBaseUrl = () => {
  if (typeof window === 'undefined') return null
  const hostname = window.location.hostname
  const isLocalHost = !hostname
    || hostname === 'localhost'
    || hostname === '127.0.0.1'
    || hostname === '0.0.0.0'
    || hostname === '::1'
  const isPrivateLan = /^10\./.test(hostname)
    || /^192\.168\./.test(hostname)
    || /^172\.(1[6-9]|2\d|3[01])\./.test(hostname)
    || hostname.endsWith('.local')
  if (!isLocalHost && !isPrivateLan) return null
  const apiHostname = hostname && hostname !== '0.0.0.0' ? hostname : 'localhost'
  const formattedHost = apiHostname.includes(':') ? `[${apiHostname}]` : apiHostname
  return `http://${formattedHost}:8100`
}

const apiBaseOverride = (process.env.API_BASE_URL || '').trim()
const runtimeLocalApiBaseUrl = apiBaseOverride ? null : getLocalRuntimeApiBaseUrl()
export const API_BASE_URL = apiBaseOverride
  ? apiBaseOverride
  : runtimeLocalApiBaseUrl
    ? runtimeLocalApiBaseUrl
    : isProd
      ? ''
      : 'http://localhost:8100'
export const apiFetch = (input: RequestInfo | URL, init?: RequestInit) => (
  fetch(input, { credentials: 'include', ...init })
)
