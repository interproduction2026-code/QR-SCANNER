import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ExternalLink,
  MessageCircle,
  FileText,
  Image as ImageIcon,
  Pencil,
  Lock,
  AlertTriangle,
  Download,
  X,
  Loader2,
  QrCode,
  ArrowLeft,
} from 'lucide-react'
import { AuthModal } from '../components/AuthModal'
import { useAuth } from '../contexts/AuthContext'
import { getIndustryBySlug } from '../data/industries'
import { getWhatsAppUrl, sha256Hex } from '../lib/codes'
import {
  getEntityByCode,
  getEntityRelationships,
  logEntityScan,
  type LinkedEntitySummary,
} from '../lib/kodakeyApi'
import { getTemplateByType, METADATA_LABELS } from '../lib/templates'
import type { EntityFileRecord, EntityWithStats } from '../types/kodakey'

export function PortalPage() {
  const { code = '' } = useParams<{ code: string }>()
  const navigate = useNavigate()
  const { session } = useAuth()
  const isAuthenticated = Boolean(session)

  const [entity, setEntity] = useState<EntityWithStats | null>(null)
  const [linkedEntities, setLinkedEntities] = useState<LinkedEntitySummary[]>([])
  const [loading, setLoading] = useState(true)
  const [previewFile, setPreviewFile] = useState<EntityFileRecord | null>(null)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [authReason, setAuthReason] = useState<string | undefined>(undefined)
  const [pinEntry, setPinEntry] = useState('')
  const [pinError, setPinError] = useState<string | null>(null)
  const [pinUnlocked, setPinUnlocked] = useState(false)

  const loggedCodeRef = useRef<string | null>(null)

  useEffect(() => {
    let cancelled = false

    getEntityByCode(code)
      .then(async ({ entity: found }) => {
        if (cancelled) return
        setEntity(found)
        setLoading(false)
        if (found) {
          if (loggedCodeRef.current !== found.code) {
            loggedCodeRef.current = found.code
            void logEntityScan(found).then((freshCount) => {
              if (!cancelled && freshCount !== null) {
                setEntity((curr) =>
                  curr && curr.id === found.id
                    ? { ...curr, scan_count: freshCount }
                    : curr
                )
              }
            })
          }
          const rels = await getEntityRelationships(found.id, found.parent_entity_id)
          if (!cancelled) setLinkedEntities(rels)
        } else {
          setLinkedEntities([])
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [code])

  const handleEditClick = () => {
    if (!entity) return
    if (entity.is_private && !isAuthenticated) {
      setAuthReason('This item is marked Private. Sign in to edit its live card.')
      setAuthModalOpen(true)
      return
    }
    navigate(`/edit/${encodeURIComponent(entity.code)}`)
  }

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[360px] max-w-lg items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
          Opening KodaKey Portal…
        </div>
      </div>
    )
  }

  if (!entity) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          <QrCode className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-slate-900">KodaKey Not Found</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          No active card matches code{' '}
          <span className="font-mono font-semibold text-slate-700">{code}</span>.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            to="/scan"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Scan Another
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Create in Studio
          </Link>
        </div>
      </div>
    )
  }

  if (entity.status === 'revoked') {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <span className="mt-4 inline-block rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-semibold text-white">
          {entity.code}
        </span>
        <h1 className="mt-3 text-xl font-bold text-slate-900">Code Revoked</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          This KodaKey ({entity.title}) has been revoked by its owner and is no longer active.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            to="/scan"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Scan Another Code
          </Link>
        </div>
      </div>
    )
  }

  const tpl = getTemplateByType(entity.type)
  const metadataEntries = Object.entries(entity.metadata ?? {}).filter(
    ([, value]) => typeof value === 'string' && value.trim().length > 0
  )

  const showPrivateGate =
    (entity.is_private || entity.visibility === 'private') && !isAuthenticated
  const showPinGate =
    entity.visibility === 'pin_protected' &&
    Boolean(entity.access_pin_hash) &&
    !pinUnlocked &&
    !isAuthenticated

  const handlePinUnlock = async () => {
    setPinError(null)
    if (!entity.access_pin_hash) {
      setPinUnlocked(true)
      return
    }
    const enteredHash = await sha256Hex(pinEntry)
    if (enteredHash === entity.access_pin_hash) {
      setPinUnlocked(true)
    } else {
      setPinError('Incorrect PIN. Please try again.')
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
        {/* Top Accent Banner */}
        <div className="border-b border-[#E2E8F0] bg-[#0F766E] px-6 py-4 text-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-lg bg-white/20 px-2.5 py-1 font-mono text-xs font-semibold backdrop-blur-xs">
              {entity.code}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {entity.industry_slug && (
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-xs">
                  {getIndustryBySlug(entity.industry_slug)?.name ?? entity.industry_slug}
                </span>
              )}
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-medium backdrop-blur-xs">
                {tpl.label}
              </span>
            </div>
          </div>
          <h1 className="mt-3 text-xl font-bold leading-snug">{entity.title}</h1>
          {entity.purpose && (
            <p className="mt-1 text-xs text-teal-100">{entity.purpose}</p>
          )}
        </div>

        <div className="space-y-5 p-6">
          {entity.public_summary && (
            <p className="text-sm leading-relaxed text-slate-600">
              {entity.public_summary}
            </p>
          )}

          {/* Structured Metadata & Actions (hidden behind PIN when pin_protected) */}
          {!showPinGate && (
            <>
              {metadataEntries.length > 0 && (
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:grid-cols-2">
                  {metadataEntries.map(([key, value]) => (
                    <div key={key}>
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        {METADATA_LABELS[key] ?? key}
                      </dt>
                      <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                        {value}
                      </dd>
                    </div>
                  ))}
                </div>
              )}

              {linkedEntities.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Linked Items
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {linkedEntities.map((rel) => (
                      <Link
                        key={`${rel.relation}-${rel.id}`}
                        to={`/q/${encodeURIComponent(rel.code)}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-[#0F766E] hover:text-[#0F766E]"
                      >
                        <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                          {rel.relation}
                        </span>
                        <span className="font-mono font-semibold">{rel.code}</span>
                        <span className="max-w-[140px] truncate text-slate-500">
                          {rel.title}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                {entity.target_url && (
                  <a
                    href={entity.target_url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#0D655E]"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Open App / Link
                  </a>
                )}

                {entity.whatsapp_number && (
                  <a
                    href={getWhatsAppUrl(entity.whatsapp_number, entity.whatsapp_message)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#0D655E]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Open WhatsApp Bot
                  </a>
                )}
              </div>
            </>
          )}

          {/* Attached Files (PDF / Images) */}
          {showPinGate ? (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-center">
              <Lock className="mx-auto h-5 w-5 text-[#0F766E]" />
              <p className="mt-1.5 text-xs font-semibold text-slate-800">
                PIN-Protected Details &amp; Documents
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Enter the access PIN to unlock attached files.
              </p>
              <div className="mx-auto mt-3 flex max-w-xs gap-2">
                <input
                  type="password"
                  value={pinEntry}
                  onChange={(e) => setPinEntry(e.target.value)}
                  placeholder="Enter PIN"
                  className="flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 font-mono text-xs text-slate-900 outline-hidden focus:border-[#0F766E]"
                />
                <button
                  type="button"
                  onClick={() => void handlePinUnlock()}
                  className="rounded-xl bg-[#0F766E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0D655E]"
                >
                  Unlock
                </button>
              </div>
              {pinError && (
                <p className="mt-2 text-xs text-rose-600">{pinError}</p>
              )}
            </div>
          ) : showPrivateGate ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
              <Lock className="mx-auto h-5 w-5 text-slate-400" />
              <p className="mt-1.5 text-xs font-semibold text-slate-700">
                Private Documents Protected
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Sign in to view attached files or edit this KodaKey.
              </p>
              <button
                type="button"
                onClick={() => {
                  setAuthReason('Sign in to access private files and edit this item.')
                  setAuthModalOpen(true)
                }}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Lock className="h-3.5 w-3.5" />
                Sign In to Unlock
              </button>
            </div>
          ) : (
            entity.files.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Documents &amp; Media
                </p>
                {entity.files.map((file) => (
                  <div
                    key={file.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                        {file.file_type === 'pdf' ? (
                          <FileText className="h-4 w-4" />
                        ) : (
                          <ImageIcon className="h-4 w-4" />
                        )}
                      </div>
                      <span className="truncate text-xs font-semibold text-slate-800">
                        {file.file_name}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewFile(file)}
                        className="rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                      >
                        View {file.file_type === 'pdf' ? 'PDF' : 'Image'}
                      </button>
                      <a
                        href={file.file_url}
                        download={file.file_name}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                        title="Download"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}

          {/* Footer Action: Edit Item */}
          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            <span className="text-xs text-slate-400">
              {entity.scan_count} {entity.scan_count === 1 ? 'scan' : 'scans'} recorded
            </span>
            <button
              type="button"
              onClick={handleEditClick}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
            >
              {entity.is_private && !isAuthenticated ? (
                <Lock className="h-3.5 w-3.5 text-slate-500" />
              ) : (
                <Pencil className="h-3.5 w-3.5 text-indigo-600" />
              )}
              Edit Item
            </button>
          </div>
        </div>
      </div>

      {/* In-Page PDF / Image Preview Modal */}
      {previewFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <span className="truncate text-sm font-semibold text-slate-900">
                {previewFile.file_name}
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={previewFile.file_url}
                  download={previewFile.file_name}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-100 p-4">
              {previewFile.file_type === 'pdf' ? (
                <iframe
                  src={previewFile.file_url}
                  title={previewFile.file_name}
                  className="h-[70vh] w-full rounded-xl border border-slate-200 bg-white"
                />
              ) : (
                <img
                  src={previewFile.file_url}
                  alt={previewFile.file_name}
                  className="mx-auto max-h-[70vh] rounded-xl object-contain shadow-sm"
                />
              )}
            </div>
          </div>
        </div>
      )}

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        reason={authReason}
      />
    </div>
  )
}
