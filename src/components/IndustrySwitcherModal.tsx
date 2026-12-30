import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, X, Check, Star } from 'lucide-react'
import { INDUSTRIES, PRIMARY_INDUSTRY_SLUGS, getIndustryBySlug } from '../data/industries'
import { useAuth } from '../contexts/AuthContext'

interface IndustrySwitcherModalProps {
  open: boolean
  onClose: () => void
}

export function IndustrySwitcherModal({ open, onClose }: IndustrySwitcherModalProps) {
  const navigate = useNavigate()
  const { activeIndustry, setActiveIndustry } = useAuth()
  const [query, setQuery] = useState('')

  const primaryIndustries = useMemo(
    () =>
      PRIMARY_INDUSTRY_SLUGS.map((slug) => getIndustryBySlug(slug)).filter(
        (item): item is NonNullable<typeof item> => Boolean(item)
      ),
    []
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return INDUSTRIES
    return INDUSTRIES.filter(
      (ind) =>
        ind.name.toLowerCase().includes(q) ||
        ind.group_name.toLowerCase().includes(q) ||
        ind.slug.toLowerCase().includes(q)
    )
  }, [query])

  if (!open) return null

  const handlePick = async (slug: string) => {
    await setActiveIndustry(slug)
    onClose()
    navigate(`/industry/${encodeURIComponent(slug)}`)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 p-4 pt-16 backdrop-blur-xs">
      <div className="flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Switch Industry Portal
            </h2>
            <p className="text-xs text-slate-500">
              40 industry verticals — tailored QR presets &amp; workflows
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3">
          <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <Star className="h-3 w-3 text-[#0F766E]" />
            Primary Portals
          </p>
          <div className="flex flex-wrap gap-2">
            {primaryIndustries.map((ind) => {
              const selected = activeIndustry === ind.slug
              return (
                <button
                  key={ind.slug}
                  type="button"
                  onClick={() => void handlePick(ind.slug)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    selected
                      ? 'border-[#0F766E] bg-[#0F766E] text-white'
                      : 'border-[#E2E8F0] bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  {ind.name}
                </button>
              )
            })}
          </div>
        </div>

        <div className="border-b border-[#E2E8F0] px-5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search all 40 industries (e.g. Dental, Packaging, Hotel, Legal)…"
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2 pr-3 pl-9 text-sm text-slate-900 outline-hidden transition focus:border-[#0F766E] focus:bg-white"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          <div className="grid gap-1.5 sm:grid-cols-2">
            {filtered.map((ind) => {
              const selected = activeIndustry === ind.slug
              return (
                <button
                  key={ind.slug}
                  type="button"
                  onClick={() => void handlePick(ind.slug)}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                    selected
                      ? 'border-[#0F766E] bg-teal-50/60'
                      : 'border-transparent hover:border-[#E2E8F0] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-900">
                      {ind.name}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {ind.group_name}
                    </div>
                  </div>
                  {selected && <Check className="h-4 w-4 shrink-0 text-[#0F766E]" />}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
