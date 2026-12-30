import { type ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { QrCode, LogOut, ShieldCheck, LogIn } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { AiAssistantWidget } from './AiAssistantWidget'

export function Layout({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const {
    user,
    profile,
    effectiveRole,
    canAccessAdmin,
    activeIndustry,
    signOut,
  } = useAuth()

  const isOperator = effectiveRole === 'operator'

  const portalLinkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
      isActive
        ? 'bg-[#0F766E] text-white'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`

  const handleSignOut = async () => {
    await signOut()
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <header className="no-print sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand */}
          <NavLink
            to={isOperator ? '/scan' : '/me'}
            className="flex shrink-0 items-center gap-2.5"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0F766E] text-white">
              <QrCode className="h-4 w-4" />
            </div>
            <span className="text-base font-bold tracking-tight text-slate-900">
              KodaKey
            </span>
          </NavLink>

          {/* Role-Based Navigation */}
          {user && (
            <nav className="flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1">
              {!isOperator && (
                <NavLink to="/me" className={portalLinkClass}>
                  My Portal
                </NavLink>
              )}
              <NavLink
                to={`/industry/${encodeURIComponent(activeIndustry)}`}
                className={portalLinkClass}
              >
                My Industry
              </NavLink>
              {!isOperator && (
                <NavLink to="/studio" className={portalLinkClass}>
                  Studio
                </NavLink>
              )}
              <NavLink to="/scan" className={portalLinkClass}>
                Scan
              </NavLink>
              {canAccessAdmin && (
                <NavLink to="/admin" className={portalLinkClass}>
                  Admin
                </NavLink>
              )}
            </nav>
          )}

          {/* Account Status */}
          <div className="flex shrink-0 items-center gap-2">
            {user ? (
              <>
                <span className="hidden items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-xs font-medium text-slate-700 md:inline-flex">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#0F766E]" />
                  {profile?.full_name || user.email?.split('@')[0] || 'Account'}
                </span>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </>
            ) : (
              <NavLink
                to="/login"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <LogIn className="h-3.5 w-3.5 text-[#0F766E]" />
                Sign In
              </NavLink>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
      {user && <AiAssistantWidget />}
    </div>
  )
}
