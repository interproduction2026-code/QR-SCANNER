import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Check,
  ArrowRight,
  ArrowLeft,
  Search,
  Sparkles,
  ScanLine,
  Loader2,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { INDUSTRIES, PRIMARY_INDUSTRY_SLUGS, getIndustryBySlug } from '../data/industries'
import type { UserRole } from '../types/kodakey'

const ROLE_OPTIONS: Array<{
  role: UserRole
  title: string
  description: string
  icon: typeof Sparkles
}> = [
  {
    role: 'creator',
    title: 'Creator / Manager',
    description: 'Create, edit, and print live QR & 1D barcodes, run OCR, and bulk import.',
    icon: Sparkles,
  },
  {
    role: 'operator',
    title: 'Warehouse / Floor Operator',
    description: 'Focused Scan-Only workspace for rack lookup, status checks, and gallery scans.',
    icon: ScanLine,
  },
]

const USE_CASE_OPTIONS = [
  'Inventory & Rack Tracking',
  'Patient Invoices & PIN Docs',
  'WhatsApp Support Bot',
  'Bulk Excel / CSV Labeling',
  'Packaging & Batch Manifests',
  'Digital Staff & Visitor IDs',
]

export function OnboardingPage() {
  const navigate = useNavigate()
  const { user, profile, activeIndustry, completeOnboarding } = useAuth()

  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [fullName, setFullName] = useState<string>(
    profile?.full_name || user?.email?.split('@')[0] || 'Creator'
  )
  const [role, setRole] = useState<UserRole>('creator')
  const [industry, setIndustry] = useState<string>(activeIndustry || 'warehousing-storage')
  const [industryQuery, setIndustryQuery] = useState('')
  const [useCases, setUseCases] = useState<string[]>(['Inventory & Rack Tracking'])
  const [saving, setSaving] = useState(false)

  const primaryIndustries = useMemo(
    () =>
      PRIMARY_INDUSTRY_SLUGS.map((s) => getIndustryBySlug(s)).filter(
        (i): i is NonNullable<typeof i> => Boolean(i)
      ),
    []
  )

  const filteredIndustries = useMemo(() => {
    const q = industryQuery.trim().toLowerCase()
    if (!q) return INDUSTRIES.slice(0, 12)
    return INDUSTRIES.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.group_name.toLowerCase().includes(q)
    ).slice(0, 12)
  }, [industryQuery])

  const toggleUseCase = (label: string) => {
    setUseCases((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    )
  }

  const handleFinish = async () => {
    setSaving(true)
    try {
      await completeOnboarding({
        fullName: fullName.trim() || 'Creator',
        role,
        industry,
        useCases,
      })
      navigate('/me')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-4 py-12">
      <div className="w-full max-w-2xl space-y-6">
        {/* Progress Header */}
        <div className="flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
              Step {step} of 3
            </span>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              {step === 1 && 'Choose your workspace role'}
              {step === 2 && 'Select your primary industry'}
              {step === 3 && 'Pick your key workflows'}
            </h1>
          </div>
          <div className="flex gap-1.5">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={`h-2 w-8 rounded-full transition ${
                  n <= step ? 'bg-[#0F766E]' : 'bg-[#E2E8F0]'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-7">
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Your Name
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aarav Mehta"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 outline-hidden focus:border-[#0F766E] focus:bg-white"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {ROLE_OPTIONS.map((opt) => {
                  const Icon = opt.icon
                  const selected = role === opt.role
                  return (
                    <button
                      key={opt.role}
                      type="button"
                      onClick={() => setRole(opt.role)}
                      className={`flex flex-col items-start rounded-2xl border p-4 text-left transition ${
                        selected
                          ? 'border-[#0F766E] bg-teal-50/50 ring-2 ring-[#0F766E]/15'
                          : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                          selected
                            ? 'bg-[#0F766E] text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="mt-3 text-sm font-semibold text-slate-900">
                        {opt.title}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500">
                        {opt.description}
                      </p>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Primary Portals
                </p>
                <div className="flex flex-wrap gap-2">
                  {primaryIndustries.map((ind) => (
                    <button
                      key={ind.slug}
                      type="button"
                      onClick={() => setIndustry(ind.slug)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        industry === ind.slug
                          ? 'border-[#0F766E] bg-[#0F766E] text-white'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-slate-700 hover:bg-white'
                      }`}
                    >
                      {ind.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={industryQuery}
                  onChange={(e) => setIndustryQuery(e.target.value)}
                  placeholder="Search all 40 industries…"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2 pr-3 pl-9 text-sm text-slate-900 outline-hidden focus:border-[#0F766E] focus:bg-white"
                />
              </div>

              <div className="grid max-h-60 gap-2 overflow-y-auto sm:grid-cols-2">
                {filteredIndustries.map((ind) => {
                  const selected = industry === ind.slug
                  return (
                    <button
                      key={ind.slug}
                      type="button"
                      onClick={() => setIndustry(ind.slug)}
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                        selected
                          ? 'border-[#0F766E] bg-teal-50/50'
                          : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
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
          )}

          {step === 3 && (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {USE_CASE_OPTIONS.map((item) => {
                const selected = useCases.includes(item)
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleUseCase(item)}
                    className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left text-xs font-semibold transition ${
                      selected
                        ? 'border-[#0F766E] bg-teal-50/60 text-[#0F766E]'
                        : 'border-[#E2E8F0] bg-white text-slate-700 hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <span>{item}</span>
                    {selected && <Check className="h-4 w-4 shrink-0" />}
                  </button>
                )
              })}
            </div>
          )}

          {/* Footer Navigation */}
          <div className="mt-7 flex items-center justify-between border-t border-[#E2E8F0] pt-5">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
            ) : (
              <span />
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0D655E]"
              >
                Continue
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleFinish()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0D655E] disabled:opacity-60"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Enter Workspace
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
