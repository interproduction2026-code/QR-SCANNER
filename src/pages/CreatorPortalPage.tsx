import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus, ScanLine, Pencil, Copy, Check, ExternalLink } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { getPortalUrl } from '../lib/codes'
import { listMyEntities } from '../lib/kodakeyApi'
import type { EntityWithStats } from '../types/kodakey'

export function CreatorPortalPage() {
  const navigate = useNavigate()
  const { user, profile, effectiveRole, activeIndustry } = useAuth()

  const [entities, setEntities] = useState<EntityWithStats[]>([])
  const [loading, setLoading] = useState(true)
  const [copiedCode, setCopiedCode] = useState<string | null>(null)

  useEffect(() => {
    if (!user?.id) return
    let active = true
    listMyEntities(user.id)
      .then((rows) => {
        if (active) setEntities(rows)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [user?.id])

  const displayName =
    profile?.full_name || user?.email?.split('@')[0] || 'Creator'
  const isOperator = effectiveRole === 'operator'
  const totalScans = useMemo(
    () => entities.reduce((sum, item) => sum + item.scan_count, 0),
    [entities]
  )

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(getPortalUrl(code))
      setCopiedCode(code)
      setTimeout(() => setCopiedCode((c) => (c === code ? null : c)), 1800)
    } catch {
      // Ignore clipboard errors
    }
  }

  return (
    <div className="space-y-8">
      {/* Greeting + 2 Compact Stats + Entry Actions */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Welcome back, {displayName}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Your personal QR &amp; barcode workspace.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-3">
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-right">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  My QRs
                </div>
                <div className="mt-0.5 text-xl font-bold tabular-nums text-slate-900">
                  {loading ? '—' : entities.length}
                </div>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-right">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Total Scans
                </div>
                <div className="mt-0.5 text-xl font-bold tabular-nums text-slate-900">
                  {loading ? '—' : totalScans}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {!isOperator && (
                <Link
                  to={`/studio?industry=${encodeURIComponent(activeIndustry)}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#0D655E]"
                >
                  <Plus className="h-4 w-4" />
                  Create QR
                </Link>
              )}
              <Link
                to="/scan"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <ScanLine className="h-4 w-4 text-[#0F766E]" />
                Scan
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* My QRs Only Table */}
      <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
        <div className="border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">My QRs</h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading your QRs…
          </div>
        ) : entities.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">
              You haven&apos;t created any QRs yet.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Click Create QR to generate your first live QR &amp; Code 128 barcode.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Code</th>
                  <th className="px-5 py-3">Title</th>
                  <th className="px-5 py-3">Purpose</th>
                  <th className="px-5 py-3 text-right">Scans</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {entities.map((item) => {
                  const isCopied = copiedCode === item.code
                  return (
                    <tr key={item.id} className="transition hover:bg-[#F8FAFC]/70">
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-semibold tabular-nums text-slate-900">
                        {item.code}
                      </td>
                      <td className="max-w-[240px] truncate px-5 py-3.5 font-medium text-slate-900">
                        {item.title}
                      </td>
                      <td className="max-w-[240px] truncate px-5 py-3.5 text-xs text-slate-500">
                        {item.purpose || item.public_summary || '—'}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                        {item.scan_count}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            item.status === 'active'
                              ? 'bg-teal-50 text-[#0F766E]'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {!isOperator && (
                            <button
                              type="button"
                              onClick={() =>
                                navigate(`/edit/${encodeURIComponent(item.code)}`)
                              }
                              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                              title="Edit"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <Link
                            to={`/q/${encodeURIComponent(item.code)}`}
                            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                            title="Open Portal"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => void handleCopy(item.code)}
                            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                            title="Copy Portal Link"
                          >
                            {isCopied ? (
                              <Check className="h-3.5 w-3.5 text-[#0F766E]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
