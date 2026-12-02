import { lazy, Suspense, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import StartupSplash from './components/StartupSplash'
import { AuthContext, deviceAuthValue, fetchDeviceIdentity } from './auth'
import './style.css'

const rootElement = document.querySelector<HTMLDivElement>('#app')

if (!rootElement) {
  throw new Error('App root not found')
}

if (!(process.env.PRIVY_APP_ID || '').trim()) {
  throw new Error('PRIVY_APP_ID is required to initialize Privy.')
}

const PrivyGate = lazy(() => import('./PrivyGate'))

// A device that signed in before holds the API's own session cookie and opens
// at once without the sign-in SDK; a new device signs in with Privy once.
const start = async (): Promise<ReactNode> => {
  const identity = await fetchDeviceIdentity()
  if (identity) {
    return <AuthContext.Provider value={deviceAuthValue(identity)}><App /></AuthContext.Provider>
  }
  return <Suspense fallback={<StartupSplash />}><PrivyGate /></Suspense>
}

void start().then((tree) => createRoot(rootElement).render(tree))
