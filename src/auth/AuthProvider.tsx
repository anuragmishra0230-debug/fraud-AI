import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { isInsForgeConfigured, requireInsForge } from '../services/insforge'

export type AuthUser = {
  id: string
  email: string
  name: string
}

type AuthContextValue = {
  user: AuthUser | null
  loading: boolean
  error: string
  refreshUser: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function mapUser(user: { id: string; email: string; profile: { name?: string } | null }): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.profile?.name?.trim() ?? '',
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const refreshUser = useCallback(async () => {
    if (!isInsForgeConfigured) {
      setLoading(false)
      setUser(null)
      return
    }
    setError('')
    const { data, error: authError } = await requireInsForge().auth.getCurrentUser()
    if (authError) {
      if (authError.statusCode === 401 || authError.statusCode === 403) {
        setUser(null)
      } else {
        setError(`Could not restore your session: ${authError.message}`)
      }
    } else {
      setUser(data.user ? mapUser(data.user) : null)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    let active = true
    if (!isInsForgeConfigured) {
      setLoading(false)
      return
    }
    void requireInsForge().auth.getCurrentUser().then(({ data, error: authError }) => {
      if (!active) return
      if (authError && authError.statusCode !== 401 && authError.statusCode !== 403) {
        setError(`Could not restore your session: ${authError.message}`)
      } else {
        setUser(data?.user ? mapUser(data.user) : null)
      }
      setLoading(false)
    }).catch((reason: unknown) => {
      if (!active) return
      setError(reason instanceof Error ? reason.message : 'Could not restore your session.')
      setLoading(false)
    })
    return () => { active = false }
  }, [])

  const signOut = useCallback(async () => {
    const { error: signOutError } = await requireInsForge().auth.signOut()
    if (signOutError) throw new Error(`Could not sign out: ${signOutError.message}`)
    setUser(null)
  }, [])

  const value = useMemo(() => ({ user, loading, error, refreshUser, signOut }), [user, loading, error, refreshUser, signOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
