import { useEffect, useMemo, useRef, useState } from 'react'
import { PrivyProvider, usePrivy } from '@privy-io/react-auth'
import App from './App'
import Landing from './Landing'
import {
  AuthContext, endDeviceSession, mintDeviceSession, setSignedOutPending, signedOutPending, type AuthValue,
} from './auth'

// The sign-in SDK lives in this chunk only: a device that already holds its own
// session never loads it. Signing in here mints that session.
const privyAppId = (process.env.PRIVY_APP_ID || '').trim()
const privyClientId = (process.env.PRIVY_CLIENT_ID || '').trim()

const PrivyAuth = () => {
  const { ready, authenticated, user, login, logout, getAccessToken } = usePrivy()
  const [error, setError] = useState<string | null>(null)
  const [staleSession] = useState(signedOutPending)
  const mintedRef = useRef(false)

  useEffect(() => {
    if (!ready) return
    if (staleSession) {
      // Signed out on this device earlier: end Privy's persisted session instead of resuming it.
      void logout().finally(() => setSignedOutPending(false))
      return
    }
    if (!authenticated || mintedRef.current) return
    mintedRef.current = true
    void getAccessToken().then((token) => { if (token) return mintDeviceSession(token) }).catch(() => {
      mintedRef.current = false
    })
  }, [authenticated, getAccessToken, logout, ready, staleSession])

  const value = useMemo<AuthValue>(() => ({
    ready: ready && !staleSession,
    authenticated: authenticated && !staleSession,
    user: user as Record<string, unknown> | null,
    login,
    logout: async () => {
      await endDeviceSession()
      await logout()
    },
    getAccessToken,
  }), [authenticated, getAccessToken, login, logout, ready, staleSession, user])

  if (!value.ready) return <Landing loading />
  if (!value.authenticated) {
    return (
      <Landing
        error={error}
        onLogin={() => {
          setError(null)
          void (async () => {
            try {
              await login()
            } catch (reason) {
              setError(reason instanceof Error ? reason.message : 'Sign-in failed')
            }
          })()
        }}
      />
    )
  }
  return <AuthContext.Provider value={value}><App /></AuthContext.Provider>
}

const PrivyGate = () => (
  <PrivyProvider
    appId={privyAppId}
    clientId={privyClientId || undefined}
    config={{
      loginMethods: ['google'],
      externalWallets: {
        disableAllExternalWallets: true,
        walletConnect: { enabled: false },
      },
      // AIFit uses Privy for sign-in only, with no wallet creation or wallet UI.
      embeddedWallets: {
        ethereum: { createOnLogin: 'off' },
        solana: { createOnLogin: 'off' },
        showWalletUIs: false,
      },
    }}
  >
    <PrivyAuth />
  </PrivyProvider>
)

export default PrivyGate
