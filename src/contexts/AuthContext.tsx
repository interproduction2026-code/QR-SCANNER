import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { ProfileRecord, UserRole } from '../types/kodakey'

export interface OnboardingInput {
  fullName: string
  role: UserRole
  industry: string
  useCases: string[]
}

interface LocalSessionData {
  id: string
  email: string
  fullName: string
}

interface PerEmailPrefs {
  onboarded: boolean
  fullName: string
  role: UserRole
  industry: string
  useCases: string[]
}

interface AuthContextValue {
  user: User | null
  session: Session | null
  profile: ProfileRecord | null
  loading: boolean
  hasEnteredApp: boolean
  onboarded: boolean
  useCases: string[]
  effectiveRole: UserRole
  canAccessAdmin: boolean
  activeIndustry: string
  setActiveIndustry: (slug: string) => Promise<void>
  completeOnboarding: (input: OnboardingInput) => Promise<void>
  signIn: (
    email: string,
    password: string
  ) => Promise<{ error: string | null; onboarded?: boolean }>
  signUp: (
    email: string,
    password: string,
    fullName?: string
  ) => Promise<{ error: string | null; onboarded?: boolean }>
  signOut: () => Promise<void>
}

const LOCAL_SESSION_KEY = 'kodakey_local_session'
const USER_PREFS_KEY = 'kodakey_user_prefs_v1'
const ADMIN_EMAILS = new Set(['allanjoshua1711@gmail.com', 'admin@kodakey.io'])

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

function hashEmailToId(email: string): string {
  const clean = email.trim().toLowerCase()
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  for (let i = 0; i < clean.length; i++) {
    const ch = clean.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 0x01000193)
    h2 = Math.imul(h2 ^ ch, 0x85ebca6b)
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, '0')
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0')
  return `local-${p1}-${p2}`
}

function readLocalSession(): LocalSessionData | null {
  try {
    const raw = localStorage.getItem(LOCAL_SESSION_KEY)
    return raw ? (JSON.parse(raw) as LocalSessionData) : null
  } catch {
    return null
  }
}

function readAllPrefs(): Record<string, PerEmailPrefs> {
  try {
    const raw = localStorage.getItem(USER_PREFS_KEY)
    return raw ? (JSON.parse(raw) as Record<string, PerEmailPrefs>) : {}
  } catch {
    return {}
  }
}

function writeEmailPrefs(email: string, patch: Partial<PerEmailPrefs>): PerEmailPrefs {
  const clean = email.trim().toLowerCase()
  const all = readAllPrefs()
  const current: PerEmailPrefs = all[clean] ?? {
    onboarded: false,
    fullName: clean.split('@')[0] || 'Creator',
    role: ADMIN_EMAILS.has(clean) ? 'org_admin' : 'creator',
    industry: 'warehousing-storage',
    useCases: [],
  }
  const next = { ...current, ...patch }
  all[clean] = next
  try {
    localStorage.setItem(USER_PREFS_KEY, JSON.stringify(all))
  } catch {
    // Ignore storage errors
  }
  return next
}

function buildLocalUser(local: LocalSessionData): User {
  return {
    id: local.id,
    email: local.email,
    app_metadata: {},
    user_metadata: { full_name: local.fullName },
    aud: 'authenticated',
    created_at: new Date().toISOString(),
  } as User
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [localSession, setLocalSession] = useState<LocalSessionData | null>(() =>
    readLocalSession()
  )
  const [profile, setProfile] = useState<ProfileRecord | null>(null)
  const [loading, setLoading] = useState<boolean>(Boolean(supabase))

  const activeEmail = (session?.user?.email || localSession?.email || '').toLowerCase()
  const emailPrefs = activeEmail ? readAllPrefs()[activeEmail] : undefined

  const [onboarded, setOnboarded] = useState<boolean>(() => Boolean(emailPrefs?.onboarded))
  const [useCases, setUseCases] = useState<string[]>(() => emailPrefs?.useCases ?? [])
  const [localRole, setLocalRole] = useState<UserRole>(
    () => emailPrefs?.role ?? (ADMIN_EMAILS.has(activeEmail) ? 'org_admin' : 'creator')
  )
  const [localIndustry, setLocalIndustry] = useState<string>(
    () => emailPrefs?.industry || 'warehousing-storage'
  )

  const syncPrefsFromEmail = useCallback((email: string) => {
    const clean = email.trim().toLowerCase()
    const prefs = readAllPrefs()[clean]
    setOnboarded(Boolean(prefs?.onboarded))
    setUseCases(prefs?.useCases ?? [])
    setLocalRole(prefs?.role ?? (ADMIN_EMAILS.has(clean) ? 'org_admin' : 'creator'))
    setLocalIndustry(prefs?.industry || 'warehousing-storage')
  }, [])

  const loadOrCreateProfile = useCallback(
    async (authUser: User) => {
      if (!supabase) return
      const { data: existing } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .maybeSingle()

      if (existing) {
        const prof = existing as ProfileRecord
        setProfile(prof)
        if (prof.active_industry) setLocalIndustry(prof.active_industry)
        if (authUser.user_metadata?.onboarded || prof.full_name) {
          setOnboarded(true)
        }
        return
      }

      const { data: orgData } = await supabase
        .from('organizations')
        .select('id')
        .eq('slug', 'kodakey-workspace')
        .maybeSingle()

      const { data: upserted } = await supabase
        .from('profiles')
        .upsert(
          {
            id: authUser.id,
            email: authUser.email ?? null,
            full_name:
              (authUser.user_metadata?.full_name as string | undefined) ||
              authUser.email?.split('@')[0] ||
              'Creator',
            org_id: orgData?.id ?? null,
            role: 'creator',
            active_industry: localIndustry,
          },
          { onConflict: 'id' }
        )
        .select('*')
        .maybeSingle()

      if (upserted) setProfile(upserted as ProfileRecord)
    },
    [localIndustry]
  )

  useEffect(() => {
    if (!supabase) return

    let mounted = true
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      const nextSession = data.session ?? null
      setSession(nextSession)
      if (nextSession?.user) {
        if (nextSession.user.email) syncPrefsFromEmail(nextSession.user.email)
        void loadOrCreateProfile(nextSession.user)
      }
      setLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession ?? null)
      if (nextSession?.user) {
        if (nextSession.user.email) syncPrefsFromEmail(nextSession.user.email)
        void loadOrCreateProfile(nextSession.user)
      } else {
        setProfile(null)
      }
      setLoading(false)
    })

    return () => {
      mounted = false
      listener.subscription.unsubscribe()
    }
  }, [loadOrCreateProfile, syncPrefsFromEmail])

  const setActiveIndustry = useCallback(
    async (slug: string) => {
      setLocalIndustry(slug)
      if (activeEmail) {
        writeEmailPrefs(activeEmail, { industry: slug })
      }
      if (supabase && session?.user) {
        const { data } = await supabase
          .from('profiles')
          .update({ active_industry: slug })
          .eq('id', session.user.id)
          .select('*')
          .maybeSingle()
        if (data) setProfile(data as ProfileRecord)
      }
    },
    [activeEmail, session]
  )

  const completeOnboarding = async (input: OnboardingInput) => {
    const safeRole: UserRole =
      input.role === 'operator'
        ? 'operator'
        : ADMIN_EMAILS.has(activeEmail)
        ? 'org_admin'
        : 'creator'

    setLocalIndustry(input.industry)
    setLocalRole(safeRole)
    setUseCases(input.useCases)
    setOnboarded(true)

    if (activeEmail) {
      writeEmailPrefs(activeEmail, {
        onboarded: true,
        fullName: input.fullName.trim() || activeEmail.split('@')[0],
        role: safeRole,
        industry: input.industry,
        useCases: input.useCases,
      })
    }

    if (localSession) {
      const updated = {
        ...localSession,
        fullName: input.fullName.trim() || localSession.fullName,
      }
      setLocalSession(updated)
      localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(updated))
    }

    if (supabase && session?.user) {
      const { data: orgData } = await supabase
        .from('organizations')
        .select('id')
        .eq('slug', 'kodakey-workspace')
        .maybeSingle()

      const { data } = await supabase
        .from('profiles')
        .upsert(
          {
            id: session.user.id,
            email: session.user.email ?? null,
            full_name: input.fullName.trim() || session.user.email?.split('@')[0] || 'Creator',
            org_id: profile?.org_id ?? orgData?.id ?? null,
            role:
              profile?.role === 'org_admin' || profile?.role === 'super_admin'
                ? profile.role
                : safeRole,
            active_industry: input.industry,
          },
          { onConflict: 'id' }
        )
        .select('*')
        .maybeSingle()

      if (data) setProfile(data as ProfileRecord)

      await supabase.auth.updateUser({
        data: {
          onboarded: true,
          full_name: input.fullName.trim(),
          use_cases: input.useCases,
        },
      })
    }
  }

  const establishLocalSession = (email: string, fullName?: string): boolean => {
    const cleanEmail = email.trim().toLowerCase()
    const existingPrefs = readAllPrefs()[cleanEmail]
    const resolvedName =
      fullName?.trim() || existingPrefs?.fullName || cleanEmail.split('@')[0] || 'Creator'

    const nextLocal: LocalSessionData = {
      id: hashEmailToId(cleanEmail),
      email: cleanEmail,
      fullName: resolvedName,
    }

    setLocalSession(nextLocal)
    localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(nextLocal))
    syncPrefsFromEmail(cleanEmail)
    return Boolean(existingPrefs?.onboarded)
  }

  const signIn = async (email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail || !password) {
      return { error: 'Please enter both email and password.' }
    }

    // Immediately establish local session for quick testing
    const isAlreadyOnboarded = establishLocalSession(cleanEmail)

    // Silently attempt Supabase sign-in in the background
    if (supabase) {
      void supabase.auth
        .signInWithPassword({ email: cleanEmail, password })
        .then(({ data }) => {
          if (data.session?.user) {
            setSession(data.session)
            void loadOrCreateProfile(data.session.user)
          }
        })
        .catch(() => {})
    }

    return { error: null, onboarded: isAlreadyOnboarded }
  }

  const signUp = async (email: string, password: string, fullName?: string) => {
    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail || !password) {
      return { error: 'Please enter both email and password.' }
    }

    const isAlreadyOnboarded = establishLocalSession(cleanEmail, fullName)

    if (supabase) {
      void supabase.auth
        .signUp({
          email: cleanEmail,
          password,
          options: {
            data: { full_name: fullName?.trim() || cleanEmail.split('@')[0] },
          },
        })
        .then(({ data }) => {
          if (data.session?.user) {
            setSession(data.session)
            void loadOrCreateProfile(data.session.user)
          }
        })
        .catch(() => {})
    }

    return { error: null, onboarded: isAlreadyOnboarded }
  }

  const signOut = async () => {
    localStorage.removeItem(LOCAL_SESSION_KEY)
    setLocalSession(null)
    if (supabase && session) {
      await supabase.auth.signOut()
    }
    setSession(null)
    setProfile(null)
  }

  const currentUser: User | null =
    session?.user ?? (localSession ? buildLocalUser(localSession) : null)
  const hasEnteredApp = Boolean(currentUser)
  const effectiveRole: UserRole = profile?.role ?? localRole
  const canAccessAdmin =
    Boolean(currentUser) &&
    (effectiveRole === 'org_admin' ||
      effectiveRole === 'super_admin' ||
      ADMIN_EMAILS.has((currentUser?.email ?? '').toLowerCase()))
  const activeIndustry = profile?.active_industry || localIndustry

  return (
    <AuthContext.Provider
      value={{
        user: currentUser,
        session,
        profile,
        loading,
        hasEnteredApp,
        onboarded,
        useCases,
        effectiveRole,
        canAccessAdmin,
        activeIndustry,
        setActiveIndustry,
        completeOnboarding,
        signIn,
        signUp,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return ctx
}
