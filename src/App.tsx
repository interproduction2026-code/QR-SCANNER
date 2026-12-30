import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { AdminPortalPage } from './pages/AdminPortalPage'
import { CreatorPortalPage } from './pages/CreatorPortalPage'
import { IndustryPortalPage } from './pages/IndustryPortalPage'
import { LibraryPage } from './pages/LibraryPage'
import { LoginPage } from './pages/LoginPage'
import { OnboardingPage } from './pages/OnboardingPage'
import { PortalPage } from './pages/PortalPage'
import { ScanPage } from './pages/ScanPage'
import { StudioPage } from './pages/StudioPage'

function RequireEntry({ children }: { children: ReactNode }) {
  const { hasEnteredApp, onboarded, loading } = useAuth()
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-sm text-slate-500">
        Loading KodaKey…
      </div>
    )
  }
  if (!hasEnteredApp) {
    return <Navigate to="/login" replace />
  }
  if (!onboarded) {
    return <Navigate to="/onboarding" replace />
  }
  return <Layout>{children}</Layout>
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route
            path="/"
            element={
              <RequireEntry>
                <CreatorPortalPage />
              </RequireEntry>
            }
          />
          <Route
            path="/me"
            element={
              <RequireEntry>
                <CreatorPortalPage />
              </RequireEntry>
            }
          />
          <Route
            path="/industry/:slug"
            element={
              <RequireEntry>
                <IndustryPortalPage />
              </RequireEntry>
            }
          />
          <Route
            path="/admin"
            element={
              <RequireEntry>
                <AdminPortalPage />
              </RequireEntry>
            }
          />
          <Route
            path="/studio"
            element={
              <RequireEntry>
                <StudioPage />
              </RequireEntry>
            }
          />
          <Route
            path="/create"
            element={
              <RequireEntry>
                <StudioPage />
              </RequireEntry>
            }
          />
          <Route
            path="/edit/:code"
            element={
              <RequireEntry>
                <StudioPage />
              </RequireEntry>
            }
          />
          <Route
            path="/library"
            element={
              <RequireEntry>
                <LibraryPage />
              </RequireEntry>
            }
          />
          {/* Publicly accessible Scan & Resolver routes */}
          <Route
            path="/scan"
            element={
              <Layout>
                <ScanPage />
              </Layout>
            }
          />
          <Route
            path="/q/:code"
            element={
              <Layout>
                <PortalPage />
              </Layout>
            }
          />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
