import { lazy, Suspense, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import StartupSplash from './components/StartupSplash'
import {
  AuthContext, cachedDeviceIdentity, deviceAuthValue, fetchDeviceIdentity, hasDeviceSession, type DeviceIdentity,
} from './auth'
import './style.css'

const rootElement = document.querySelector<HTMLDivElement>('#app')

if (!rootElement) {
  throw new Error('App root not found')
}

if (!(process.env.PRIVY_APP_ID || '').trim()) {
  throw new Error('PRIVY_APP_ID is required to initialize Privy.')
}

const PrivyGate = lazy(() => import('./PrivyGate'))

const signedIn = (identity: DeviceIdentity) => (
  <AuthContext.Provider value={deviceAuthValue(identity)}><App /></AuthContext.Provider>
)

// A device that signed in before holds the API's own session cookie and opens
// without the sign-in SDK; a new device signs in with Privy once. A device that
// knows who it is opens at once and checks its session alongside the first
// reads; a lapsed or different session reloads into the right state.
const start = async (): Promise<ReactNode> => {
  const cached = cachedDeviceIdentity()
  if (cached) {
    void fetchDeviceIdentity().then((identity) => {
      if (identity ? identity.subject !== cached.subject : !hasDeviceSession()) window.location.reload()
    })
    return signedIn(cached)
  }
  const identity = await fetchDeviceIdentity()
  if (identity) return signedIn(identity)
  return <Suspense fallback={<StartupSplash />}><PrivyGate /></Suspense>
}

void start().then((tree) => createRoot(rootElement).render(tree))
