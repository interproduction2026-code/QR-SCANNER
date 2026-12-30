import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Search,
  Pencil,
  Copy,
  Check,
  Printer,
  ExternalLink,
  Trash2,
  Activity,
  Lock,
  Loader2,
  Plus,
  X,
} from 'lucide-react'
import { BarcodePreview } from '../components/BarcodePreview'
import { useAuth } from '../contexts/AuthContext'
import { getPortalUrl } from '../lib/codes'
import { deleteEntity, listEntities } from '../lib/kodakeyApi'
import { getTemplateByType, TEMPLATES } from '../lib/templates'
import type { EntityType, EntityWithStats } from '../types/kodakey'

export function LibraryPage() {
  const navigate = useNavigate()
  const { session } = useAuth()
  const isAuthenticated = Boolean(session)

  const [entities, setEntities] = useState<EntityWithStats[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<EntityType | 'all'>('all')
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const [printTarget, setPrintTarget] = useState<EntityWithStats | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const data = await listEntities(isAuthenticated)
      setEntities(data)
    } finally {
      setLoading(false)
    }
  }, [isAuthenticated])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return entities.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false
      if (!q) return true
      const metaText = Object.values(item.metadata ?? {})
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return (
        item.code.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.public_summary.toLowerCase().includes(q) ||
        metaText.includes(q)
      )
    })
  }, [entities, search, typeFilter])

  const handleCopyLink = async (code: string) => {
    const url = getPortalUrl(code)
    try {
      await navigator.clipboard.writeText(url)
      setCopiedCode(code)
      setTimeout(() => setCopiedCode((curr) => (curr === code ? null : curr)), 1800)
    } catch {
      // Fallback ignored
    }
  }

  const handleDelete = async (item: EntityWithStats) => {
    try {
      await deleteEntity(item.id, isAuthenticated)
      setEntities((prev) => prev.filter((e) => e.id !== item.id))
    } catch {
      // Ignore delete error
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            KodaKey Library
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Search, edit, print labels, and monitor scan counts for all your smart codes.
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          New KodaKey
        </Link>
      </div>

      {/* Search & Filter Bar */}
      <div className="no-print flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by code, title, contents, person, batch…"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pr-3 pl-9 text-sm text-slate-900 outline-hidden transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as EntityType | 'all')}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 outline-hidden focus:border-indigo-500"
        >
          <option value="all">All Types</option>
          {TEMPLATES.map((t) => (
            <option key={t.type} value={t.type}>
              {t.shortLabel}
            </option>
          ))}
        </select>
      </div>

      {/* List */}
      {loading ? (
        <div className="flex min-h-[240px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
            Loading KodaKey library…
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="no-print rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-700">No matching codes found.</p>
          <p className="mt-1 text-xs text-slate-500">
            Try clearing your search or create a new KodaKey in Studio.
          </p>
        </div>
      ) : (
        <div className="no-print grid gap-4 md:grid-cols-2">
          {filtered.map((item) => {
            const tpl = getTemplateByType(item.type)
            const isCopied = copiedCode === item.code
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-semibold text-white">
                        {item.code}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${tpl.badgeClass}`}
                      >
                        {tpl.shortLabel}
                      </span>
                      {item.is_private && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          <Lock className="h-3 w-3" />
                          Private
                        </span>
                      )}
                      {item.status === 'revoked' && (
                        <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                          Revoked
                        </span>
                      )}
                    </div>

                    <span
                      className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700"
                      title="Total scans"
                    >
                      <Activity className="h-3.5 w-3.5" />
                      {item.scan_count} {item.scan_count === 1 ? 'scan' : 'scans'}
                    </span>
                  </div>

                  <h3 className="mt-3 text-base font-semibold text-slate-900">
                    {item.title}
                  </h3>
                  {item.public_summary && (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                      {item.public_summary}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => navigate(`/edit/${encodeURIComponent(item.code)}`)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5 text-indigo-600" />
                    Edit
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyLink(item.code)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    {isCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-slate-500" />
                        Copy Link
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setPrintTarget(item)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5 text-slate-500" />
                    Print Label
                  </button>

                  <Link
                    to={`/q/${encodeURIComponent(item.code)}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
                  >
                    Portal
                    <ExternalLink className="h-3 w-3" />
                  </Link>

                  <button
                    type="button"
                    onClick={() => void handleDelete(item)}
                    className="ml-auto inline-flex items-center rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                    title="Delete code"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Print Label Modal */}
      {printTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs print:static print:bg-transparent print:p-0">
          <div className="w-full max-w-lg rounded-2xl bg-white p-4 shadow-xl print:shadow-none">
            <div className="no-print mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900">
                Print Label — {printTarget.code}
              </span>
              <button
                type="button"
                onClick={() => setPrintTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <BarcodePreview
              code={printTarget.code}
              title={printTarget.title}
              subtitle={printTarget.public_summary}
            />
          </div>
        </div>
      )}
    </div>
  )
}
