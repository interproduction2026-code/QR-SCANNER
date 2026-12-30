import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  Plus,
  ScanLine,
  MessageCircle,
  FileText,
  Package,
  ShieldCheck,
  Receipt,
  Sparkles,
  ExternalLink,
  Lock,
  ChevronDown,
} from 'lucide-react'
import { IndustrySwitcherModal } from '../components/IndustrySwitcherModal'
import { useAuth } from '../contexts/AuthContext'
import { getIndustryBySlug } from '../data/industries'
import { extractKodaCode } from '../lib/codes'
import { listMyEntities } from '../lib/kodakeyApi'
import type { EntityType, EntityWithStats } from '../types/kodakey'

interface PresetCard {
  id: string
  title: string
  description: string
  type: EntityType
  purpose: string
  pinProtected?: boolean
  icon: typeof Package
}

function getIndustryPresets(slug: string): PresetCard[] {
  if (slug === 'dental-clinic') {
    return [
      {
        id: 'dental-whatsapp',
        title: 'WhatsApp Bot QR',
        description: 'Patient booking, post-op care, and clinic triage bot.',
        type: 'whatsapp',
        purpose: 'Patient WhatsApp appointment & triage',
        icon: MessageCircle,
      },
      {
        id: 'dental-invoice',
        title: 'Patient Invoice QR',
        description: 'Invoice #, balance, due date, receipt PDF, and PIN lock.',
        type: 'document',
        purpose: 'PIN-protected patient invoice & receipt',
        pinProtected: true,
        icon: Receipt,
      },
      {
        id: 'dental-chair',
        title: 'Chair / Sterilisation QR',
        description: 'Log autoclave cycle, chair readiness, and compliance sheet.',
        type: 'id_pass',
        purpose: 'Operatory chair sterilisation log',
        icon: ShieldCheck,
      },
    ]
  }

  if (slug === 'packaging-manufacturing') {
    return [
      {
        id: 'pkg-manifest',
        title: 'Package Manifest QR',
        description: 'SKU, unit count, gross weight, batch, and parent pallet link.',
        type: 'box',
        purpose: 'Carton manifest & parent pallet traceability',
        icon: Package,
      },
      {
        id: 'pkg-qa',
        title: 'Batch QA & Spec Sheet QR',
        description: 'Production line sign-off, test certificate, and spec PDF.',
        type: 'warranty',
        purpose: 'Manufacturing batch QA verification',
        icon: ShieldCheck,
      },
    ]
  }

  if (slug === 'warehousing-storage') {
    return [
      {
        id: 'wh-box',
        title: 'Rack / Box Inventory QR',
        description: 'Track carton contents, quantity, batch, and rack location.',
        type: 'box',
        purpose: 'Godown rack & box inventory tracking',
        icon: Package,
      },
      {
        id: 'wh-doc',
        title: 'Dispatch Manifest / Packing List',
        description: 'Attach live packing list PDFs and delivery receipts.',
        type: 'document',
        purpose: 'Warehouse dispatch manifest vault',
        icon: FileText,
      },
    ]
  }

  if (slug === 'documents-media') {
    return [
      {
        id: 'doc-vault',
        title: 'Multi-PDF / Media Vault QR',
        description: 'Bundle manuals, SOPs, and reference images behind one live QR.',
        type: 'document',
        purpose: 'Multi-PDF & digital media vault',
        icon: FileText,
      },
    ]
  }

  return []
}

export function IndustryPortalPage() {
  const { slug } = useParams<{ slug?: string }>()
  const navigate = useNavigate()
  const { user, activeIndustry, effectiveRole } = useAuth()

  const resolvedSlug = slug || activeIndustry || 'warehousing-storage'
  const currentIndustry =
    getIndustryBySlug(resolvedSlug) ?? getIndustryBySlug('warehousing-storage')!
  const isScanOnlyMode =
    effectiveRole === 'operator' || currentIndustry.scan_only_default

  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [scanLookup, setScanLookup] = useState('')
  const [entities, setEntities] = useState<EntityWithStats[]>([])

  useEffect(() => {
    if (!user?.id) return
    let active = true
    listMyEntities(user.id).then((rows) => {
      if (active) setEntities(rows)
    })
    return () => {
      active = false
    }
  }, [user?.id])

  const industryEntities = useMemo(
    () =>
      entities.filter(
        (e) =>
          (e.industry_slug || 'warehousing-storage') === currentIndustry.slug
      ),
    [entities, currentIndustry.slug]
  )

  const presets = getIndustryPresets(currentIndustry.slug)

  const handleLookupSubmit = (e: FormEvent) => {
    e.preventDefault()
    const code = extractKodaCode(scanLookup)
    if (!code) return
    navigate(`/q/${encodeURIComponent(code)}`)
  }

  return (
    <div className="space-y-8">
      {/* Clean Single-Industry Header with Collapsed Switcher Trigger */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                {currentIndustry.group_name}
              </span>
              {isScanOnlyMode && (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                  Scan-Only Mode
                </span>
              )}
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              {currentIndustry.name}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSwitcherOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-white"
            >
              Switch Industry
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>
            <Link
              to="/scan"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <ScanLine className="h-4 w-4 text-[#0F766E]" />
              Scan
            </Link>
            {!isScanOnlyMode && (
              <Link
                to={`/studio?industry=${encodeURIComponent(currentIndustry.slug)}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#0D655E]"
              >
                <Plus className="h-4 w-4" />
                Create QR
              </Link>
            )}
          </div>
        </div>

        {isScanOnlyMode && (
          <form
            onSubmit={handleLookupSubmit}
            className="mt-5 flex flex-col gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:flex-row"
          >
            <input
              type="text"
              value={scanLookup}
              onChange={(e) => setScanLookup(e.target.value)}
              placeholder="Scan rack/box barcode or type code (e.g. KK-BOX-101)…"
              className="flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 font-mono text-sm text-slate-900 outline-hidden focus:border-[#0F766E]"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#0F766E] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#0D655E]"
            >
              Lookup Status
            </button>
          </form>
        )}
      </section>

      {/* Relevant Presets (2-3) or Generic Vertical Actions */}
      {!isScanOnlyMode && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {presets.length > 0 ? 'Recommended Presets' : 'Available Card Types'}
          </h2>

          {presets.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {presets.map((preset) => {
                const Icon = preset.icon
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      navigate(
                        `/studio?industry=${encodeURIComponent(
                          currentIndustry.slug
                        )}&preset=${encodeURIComponent(preset.id)}`
                      )
                    }
                    className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 text-left transition hover:border-[#0F766E]"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-[#0F766E]">
                          <Icon className="h-5 w-5" />
                        </div>
                        {preset.pinProtected && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            <Lock className="h-3 w-3" />
                            PIN Lock
                          </span>
                        )}
                      </div>
                      <h3 className="mt-4 text-sm font-semibold text-slate-900">
                        {preset.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500">
                        {preset.description}
                      </p>
                    </div>
                    <span className="mt-4 text-xs font-semibold text-[#0F766E]">
                      Open in Studio →
                    </span>
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Sparkles className="h-4 w-4 text-[#0F766E]" />
                  {currentIndustry.name} Templates
                </div>
                <div className="flex flex-wrap gap-2">
                  {currentIndustry.enabled_types.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() =>
                        navigate(
                          `/studio?industry=${encodeURIComponent(
                            currentIndustry.slug
                          )}&type=${encodeURIComponent(t)}`
                        )
                      }
                      className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold uppercase text-slate-700 transition hover:border-[#0F766E] hover:text-[#0F766E]"
                    >
                      + {t.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* User's Industry-Scoped QRs */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            My Codes in {currentIndustry.name}
          </h2>
          <span className="font-mono text-xs font-semibold tabular-nums text-slate-500">
            {industryEntities.length} items
          </span>
        </div>
        {industryEntities.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            You have no codes in this industry yet.
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {industryEntities.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#0F766E]">
                      {item.code}
                    </span>
                    <span className="truncate text-sm font-medium text-slate-900">
                      {item.title}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    {item.scan_count} scans
                  </span>
                  <Link
                    to={`/q/${encodeURIComponent(item.code)}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Open
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <IndustrySwitcherModal open={switcherOpen} onClose={() => setSwitcherOpen(false)} />
    </div>
  )
}
