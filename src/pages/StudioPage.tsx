import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Package,
  BadgeCheck,
  ShieldCheck,
  MessageCircle,
  Link2,
  FileText,
  RefreshCw,
  Save,
  Upload,
  Trash2,
  Lock,
  CheckCircle2,
  Loader2,
  Plus,
  ScanText,
  FileSpreadsheet,
  Palette,
  Mic,
  MicOff,
  Pencil,
  ArrowRight,
  ArrowLeft,
  Sparkles,
} from 'lucide-react'
import { BarcodePreview, type BarcodeFrameStyle } from '../components/BarcodePreview'
import { BulkImportWizard } from '../components/BulkImportWizard'
import { useAuth } from '../contexts/AuthContext'
import { INDUSTRIES } from '../data/industries'
import { normalizeCode, sha256Hex } from '../lib/codes'
import {
  deleteEntityFile,
  getEntityByCode,
  uploadEntityFile,
  upsertEntity,
} from '../lib/kodakeyApi'
import { runOcrIntake } from '../lib/ocrEngine'
import { generateCodeForType, getTemplateByType, TEMPLATES } from '../lib/templates'
import {
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
  parseVoiceOrTextCommand,
  type SpeechRecognitionLike,
  type VoiceLanguage,
  type VoiceParsedDraft,
} from '../lib/voiceAiParser'
import type {
  EntityFileRecord,
  EntityMetadata,
  EntityStatus,
  EntityType,
  EntityVisibility,
} from '../types/kodakey'

const TEMPLATE_ICONS: Record<EntityType, typeof Package> = {
  box: Package,
  id_pass: BadgeCheck,
  warranty: ShieldCheck,
  whatsapp: MessageCircle,
  link: Link2,
  document: FileText,
}

type StudioStep = 1 | 2 | 3 | 4
type InputMethod = 'manual' | 'voice' | 'ocr' | 'bulk'

interface StudioLocationState {
  aiDraft?: VoiceParsedDraft
  targetStep?: StudioStep
}

export function StudioPage() {
  const { code: editCodeParam } = useParams<{ code?: string }>()
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { user, profile, session, activeIndustry } = useAuth()
  const isAuthenticated = Boolean(session)

  const queryIndustry = searchParams.get('industry') || activeIndustry
  const queryPreset = searchParams.get('preset')
  const queryType = searchParams.get('type') as EntityType | null
  const locationState = (location.state as StudioLocationState | null) ?? null

  const initialType: EntityType =
    locationState?.aiDraft?.type ??
    (queryPreset === 'dental-whatsapp'
      ? 'whatsapp'
      : queryPreset === 'dental-invoice' || queryPreset === 'doc-vault' || queryPreset === 'wh-doc'
      ? 'document'
      : queryPreset === 'dental-chair'
      ? 'id_pass'
      : queryPreset === 'pkg-qa'
      ? 'warranty'
      : queryPreset === 'pkg-manifest' || queryPreset === 'wh-box'
      ? 'box'
      : queryType || 'box')

  const [step, setStep] = useState<StudioStep>(() => {
    if (editCodeParam) return 3
    if (locationState?.targetStep) return locationState.targetStep
    if (queryPreset || queryType) return 3
    return 1
  })
  const [inputMethod, setInputMethod] = useState<InputMethod>('manual')

  const [entityId, setEntityId] = useState<string | undefined>(undefined)
  const [type, setType] = useState<EntityType>(initialType)
  const [industrySlug, setIndustrySlug] = useState<string>(
    locationState?.aiDraft?.industry_slug || queryIndustry
  )
  const [code, setCode] = useState<string>(
    () => locationState?.aiDraft?.code || generateCodeForType(initialType)
  )
  const [title, setTitle] = useState<string>(
    () =>
      locationState?.aiDraft?.title ||
      (queryPreset === 'dental-invoice'
        ? 'Patient Invoice & Receipt'
        : queryPreset === 'pkg-manifest'
        ? 'Package Manifest'
        : queryPreset === 'dental-chair'
        ? 'Operatory Chair Sterilisation Log'
        : '')
  )
  const [purpose, setPurpose] = useState<string>(
    () =>
      locationState?.aiDraft?.purpose ||
      (queryPreset === 'dental-invoice'
        ? 'PIN-protected patient invoice & receipt'
        : queryPreset === 'pkg-manifest'
        ? 'Carton manifest & parent pallet traceability'
        : '')
  )
  const [publicSummary, setPublicSummary] = useState<string>(
    () => locationState?.aiDraft?.public_summary || ''
  )
  const [targetUrl, setTargetUrl] = useState<string>(
    () => locationState?.aiDraft?.target_url || ''
  )
  const [whatsappNumber, setWhatsappNumber] = useState<string>(
    () => locationState?.aiDraft?.whatsapp_number || ''
  )
  const [whatsappMessage, setWhatsappMessage] = useState<string>(
    () => locationState?.aiDraft?.whatsapp_message || ''
  )
  const [visibility, setVisibility] = useState<EntityVisibility>(
    locationState?.aiDraft?.visibility ||
      (queryPreset === 'dental-invoice' ? 'pin_protected' : 'public_summary')
  )
  const [pinInput, setPinInput] = useState<string>(
    () => locationState?.aiDraft?.access_pin || ''
  )
  const [existingPinHash, setExistingPinHash] = useState<string | null>(null)
  const [isPrivate, setIsPrivate] = useState<boolean>(
    locationState?.aiDraft?.visibility === 'private'
  )
  const [status, setStatus] = useState<EntityStatus>('active')
  const [metadata, setMetadata] = useState<EntityMetadata>(
    () => locationState?.aiDraft?.metadata ?? {}
  )
  const [files, setFiles] = useState<EntityFileRecord[]>([])
  const [pendingFiles, setPendingFiles] = useState<File[]>([])

  const [loadingEdit, setLoadingEdit] = useState<boolean>(false)
  const [saving, setSaving] = useState<boolean>(false)
  const [saveNotice, setSaveNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [frameStyle, setFrameStyle] = useState<BarcodeFrameStyle>('classic')

  // OCR state
  const [ocrProgress, setOcrProgress] = useState<number | null>(null)
  const [ocrStatus, setOcrStatus] = useState<string>('')
  const [ocrConfidence, setOcrConfidence] = useState<number | null>(null)

  // Voice AI state
  const [voiceLang, setVoiceLang] = useState<VoiceLanguage>('en-IN')
  const [voiceText, setVoiceText] = useState<string>('')
  const [voiceInterim, setVoiceInterim] = useState<string>('')
  const [listening, setListening] = useState<boolean>(false)
  const [parsingVoice, setParsingVoice] = useState<boolean>(false)
  const [voiceError, setVoiceError] = useState<string | null>(null)
  const [highlightedFields, setHighlightedFields] = useState<Set<string>>(
    () => new Set(locationState?.aiDraft?.filledFields ?? [])
  )

  const recognizerRef = useRef<SpeechRecognitionLike | null>(null)
  const activeTemplate = getTemplateByType(type)
  const speechSupported = isSpeechRecognitionSupported()

  const flashHighlightedFields = useCallback((fields: string[]) => {
    setHighlightedFields(new Set(fields))
    setTimeout(() => {
      setHighlightedFields(new Set())
    }, 3500)
  }, [])

  const applyDraft = useCallback(
    (draft: VoiceParsedDraft, advanceToStep?: StudioStep) => {
      if (draft.type) setType(draft.type)
      if (draft.industry_slug) setIndustrySlug(draft.industry_slug)
      if (draft.code && !entityId) setCode(normalizeCode(draft.code))
      if (draft.title) setTitle(draft.title)
      if (draft.purpose) setPurpose(draft.purpose)
      if (draft.public_summary) setPublicSummary(draft.public_summary)
      if (draft.target_url) setTargetUrl(draft.target_url)
      if (draft.whatsapp_number) setWhatsappNumber(draft.whatsapp_number)
      if (draft.whatsapp_message) setWhatsappMessage(draft.whatsapp_message)
      if (draft.visibility) {
        setVisibility(draft.visibility)
        setIsPrivate(draft.visibility === 'private')
      }
      if (draft.access_pin) setPinInput(draft.access_pin)
      if (Object.keys(draft.metadata).length > 0) {
        setMetadata((prev) => ({ ...prev, ...draft.metadata }))
      }
      flashHighlightedFields(draft.filledFields)
      if (advanceToStep) setStep(advanceToStep)
    },
    [entityId, flashHighlightedFields]
  )

  useEffect(() => {
    if (!editCodeParam) return
    let cancelled = false
    setLoadingEdit(true)
    setError(null)

    getEntityByCode(editCodeParam)
      .then(({ entity }) => {
        if (cancelled) return
        if (!entity) {
          setError(`Code "${editCodeParam}" was not found.`)
          return
        }
        setEntityId(entity.id)
        setType(entity.type)
        setIndustrySlug(entity.industry_slug ?? activeIndustry)
        setCode(entity.code)
        setTitle(entity.title)
        setPurpose(entity.purpose ?? '')
        setPublicSummary(entity.public_summary)
        setTargetUrl(entity.target_url ?? '')
        setWhatsappNumber(entity.whatsapp_number ?? '')
        setWhatsappMessage(entity.whatsapp_message ?? '')
        setVisibility(entity.visibility ?? (entity.is_private ? 'private' : 'public_summary'))
        setExistingPinHash(entity.access_pin_hash ?? null)
        setIsPrivate(entity.is_private)
        setStatus(entity.status)
        setMetadata(entity.metadata ?? {})
        setFiles(entity.files ?? [])
        setStep(3)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load code.')
      })
      .finally(() => {
        if (!cancelled) setLoadingEdit(false)
      })

    return () => {
      cancelled = true
    }
  }, [editCodeParam, activeIndustry])

  useEffect(() => {
    return () => {
      try {
        recognizerRef.current?.abort()
      } catch {
        // Ignore cleanup errors
      }
    }
  }, [])

  const stopVoice = () => {
    try {
      recognizerRef.current?.stop()
    } catch {
      // Ignore stop errors
    }
    recognizerRef.current = null
    setListening(false)
    setVoiceInterim('')
  }

  const runVoiceFill = async (textToParse: string, moveStep?: StudioStep) => {
    const clean = textToParse.trim()
    if (!clean) return
    setParsingVoice(true)
    setVoiceError(null)
    try {
      const draft = await parseVoiceOrTextCommand(clean)
      applyDraft(draft, moveStep)
    } finally {
      setParsingVoice(false)
    }
  }

  const toggleVoiceMic = (autoAdvanceToStep?: StudioStep) => {
    setVoiceError(null)
    if (listening) {
      stopVoice()
      if (voiceText.trim()) {
        void runVoiceFill(voiceText, autoAdvanceToStep)
      }
      return
    }
    if (!speechSupported) {
      setVoiceError(
        'Speech recognition is not supported in this browser (e.g. Firefox). Type or paste a sentence below instead.'
      )
      return
    }

    const rec = createSpeechRecognizer(voiceLang)
    if (!rec) return
    recognizerRef.current = rec
    setListening(true)

    let accumulated = voiceText ? `${voiceText.trim()} ` : ''
    rec.onresult = (event) => {
      let interim = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i]
        const transcript = res[0]?.transcript ?? ''
        if (res.isFinal) {
          accumulated += `${transcript} `
          setVoiceText(accumulated.trim())
        } else {
          interim += transcript
        }
      }
      setVoiceInterim(interim)
    }

    rec.onerror = (ev) => {
      setVoiceError(
        ev.error === 'not-allowed'
          ? 'Microphone permission was denied. Allow mic access or type your prompt below.'
          : `Voice error: ${ev.error}`
      )
      stopVoice()
    }

    rec.onend = () => {
      setListening(false)
      setVoiceInterim('')
      if (accumulated.trim()) {
        void runVoiceFill(accumulated, autoAdvanceToStep)
      }
    }

    try {
      rec.start()
    } catch {
      setVoiceError('Could not start microphone.')
      stopVoice()
    }
  }

  const handleSelectTemplate = (nextType: EntityType) => {
    setType(nextType)
    if (!entityId) {
      const nextCode = generateCodeForType(nextType)
      setCode(nextCode)
      if (nextType === 'whatsapp' && !whatsappMessage) {
        setWhatsappMessage(`Hi! I scanned code ${nextCode} and need assistance.`)
      }
    }
  }

  const handleMetadataChange = (key: string, value: string) => {
    setMetadata((prev) => ({ ...prev, [key]: value }))
  }

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? [])
    if (selected.length === 0) return
    setPendingFiles((prev) => [...prev, ...selected])
    e.target.value = ''
  }

  const handleRemovePendingFile = (idx: number) => {
    setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleRemoveExistingFile = async (fileId: string) => {
    try {
      await deleteEntityFile(fileId, isAuthenticated)
      setFiles((prev) => prev.filter((f) => f.id !== fileId))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete file.')
    }
  }

  const handleOcrFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setError(null)
    setOcrConfidence(null)
    setOcrProgress(5)
    setOcrStatus('Starting OCR…')

    try {
      const res = await runOcrIntake(file, (pct, msg) => {
        setOcrProgress(pct)
        setOcrStatus(msg)
      })
      setOcrConfidence(res.confidence)
      const filled: string[] = []
      if (res.title) {
        setTitle(res.title)
        filled.push('title')
      }
      if (res.code && !entityId) {
        setCode(normalizeCode(res.code))
        filled.push('code')
      }
      if (res.purpose) {
        setPurpose(res.purpose)
        filled.push('purpose')
      }
      if (res.whatsappNumber) {
        setWhatsappNumber(res.whatsappNumber)
        filled.push('whatsapp_number')
      }
      if (res.targetUrl) {
        setTargetUrl(res.targetUrl)
        filled.push('target_url')
      }
      if (Object.keys(res.metadata).length > 0) {
        setMetadata((prev) => ({ ...res.metadata, ...prev }))
        filled.push(...Object.keys(res.metadata))
      }
      if (!publicSummary && res.rawText) {
        setPublicSummary(res.rawText.replace(/\s+/g, ' ').trim().slice(0, 180))
      }
      flashHighlightedFields(filled)
      setStep(3)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OCR failed to read image.')
    } finally {
      setOcrProgress(null)
    }
  }

  const handleResetNew = () => {
    const nextCode = generateCodeForType(type)
    setEntityId(undefined)
    setCode(nextCode)
    setTitle('')
    setPurpose('')
    setPublicSummary('')
    setTargetUrl('')
    setWhatsappNumber('')
    setWhatsappMessage(
      type === 'whatsapp' ? `Hi! I scanned code ${nextCode} and need assistance.` : ''
    )
    setVisibility('public_summary')
    setPinInput('')
    setExistingPinHash(null)
    setIsPrivate(false)
    setStatus('active')
    setMetadata({})
    setFiles([])
    setPendingFiles([])
    setSaveNotice(null)
    setError(null)
    setStep(1)
    if (editCodeParam) navigate('/studio')
  }

  const handleSave = async (e?: FormEvent) => {
    e?.preventDefault()
    setError(null)
    setSaveNotice(null)

    const cleanCode = normalizeCode(code)
    if (!cleanCode) {
      setError('Please enter a valid KodaKey code.')
      return
    }
    if (!title.trim()) {
      setError('Please enter a title for this item.')
      return
    }
    if (!purpose.trim()) {
      setError('Please enter a purpose for the audit log.')
      return
    }
    if (visibility === 'pin_protected') {
      const trimmedPin = pinInput.trim()
      if (!existingPinHash && !/^\d{4,6}$/.test(trimmedPin)) {
        setError('Please enter a 4 to 6 digit numeric PIN for PIN-protected cards.')
        return
      }
      if (trimmedPin && !/^\d{4,6}$/.test(trimmedPin)) {
        setError('PIN must be 4 to 6 digits.')
        return
      }
    }

    setSaving(true)
    try {
      const computedPinHash =
        visibility === 'pin_protected'
          ? pinInput.trim()
            ? await sha256Hex(pinInput.trim())
            : existingPinHash
          : null

      const { entity } = await upsertEntity(
        {
          id: entityId,
          code: cleanCode,
          type,
          title: title.trim(),
          public_summary: publicSummary.trim(),
          target_url: targetUrl.trim() || null,
          whatsapp_number: whatsappNumber.trim() || null,
          whatsapp_message: whatsappMessage.trim() || null,
          is_private: isPrivate || visibility === 'private',
          metadata,
          status,
          org_id: profile?.org_id ?? null,
          industry_slug: industrySlug,
          created_by: user?.id ?? null,
          created_by_name:
            profile?.full_name || user?.email?.split('@')[0] || 'Creator',
          purpose: purpose.trim(),
          visibility,
          access_pin_hash: computedPinHash,
        },
        isAuthenticated
      )

      setEntityId(entity.id)
      setCode(entity.code)

      if (pendingFiles.length > 0) {
        const uploaded: EntityFileRecord[] = []
        for (const file of pendingFiles) {
          const fileRow = await uploadEntityFile(entity.id, file, isAuthenticated)
          uploaded.push(fileRow)
        }
        setFiles((prev) => [...uploaded, ...prev])
        setPendingFiles([])
      }

      setSaveNotice(`Saved "${entity.code}" cleanly. Live portal is ready.`)
      setStep(4)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save KodaKey.')
    } finally {
      setSaving(false)
    }
  }

  const fieldRing = (key: string) =>
    highlightedFields.has(key)
      ? 'border-[#0F766E] bg-teal-50/40 ring-2 ring-[#0F766E]/20'
      : 'border-[#E2E8F0] bg-[#F8FAFC]'

  if (loadingEdit) {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white">
        <div className="flex items-center gap-2.5 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-[#0F766E]" />
          Loading KodaKey…
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Studio Header + 4-Step Progress */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {entityId ? `Edit ${code}` : 'KodaKey Studio'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            4-step wizard with Voice AI auto-fill, OCR photo intake, and Bulk Excel export.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!entityId && (
            <div className="flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white p-1">
              {[
                { n: 1 as StudioStep, label: '1. Template' },
                { n: 2 as StudioStep, label: '2. Method' },
                { n: 3 as StudioStep, label: '3. Details' },
                { n: 4 as StudioStep, label: '4. QR & Print' },
              ].map((s) => (
                <button
                  key={s.n}
                  type="button"
                  onClick={() => setStep(s.n)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    step === s.n
                      ? 'bg-[#0F766E] text-white'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}

          {entityId && (
            <button
              type="button"
              onClick={handleResetNew}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-4 w-4 text-[#0F766E]" />
              New Code
            </button>
          )}
        </div>
      </div>

      {/* STEP 1: Template & Industry */}
      {step === 1 && (
        <section className="no-print space-y-5 rounded-2xl border border-[#E2E8F0] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Step 1 — Choose Template &amp; Industry
              </h2>
              <p className="text-xs text-slate-500">
                Pick the card format that best fits your item or workflow.
              </p>
            </div>
            <select
              value={industrySlug}
              onChange={(e) => setIndustrySlug(e.target.value)}
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-slate-700 outline-hidden focus:border-[#0F766E]"
            >
              {INDUSTRIES.map((ind) => (
                <option key={ind.slug} value={ind.slug}>
                  {ind.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {TEMPLATES.map((tpl) => {
              const Icon = TEMPLATE_ICONS[tpl.type]
              const selected = type === tpl.type
              return (
                <button
                  key={tpl.type}
                  type="button"
                  onClick={() => handleSelectTemplate(tpl.type)}
                  className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                    selected
                      ? 'border-[#0F766E] bg-teal-50/50 ring-2 ring-[#0F766E]/15'
                      : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      selected ? 'bg-[#0F766E] text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900">{tpl.label}</div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                      {tpl.description}
                    </p>
                  </div>
                </button>
              )
            })}
          </div>

          <div className="flex justify-end border-t border-[#E2E8F0] pt-4">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0D655E]"
            >
              Next: Input Method
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 2: Choose Input Method (4 cards) */}
      {step === 2 && (
        <section className="no-print space-y-6 rounded-2xl border border-[#E2E8F0] bg-white p-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Step 2 — Choose Input Method
            </h2>
            <p className="text-xs text-slate-500">
              Fill manually, speak with Voice AI, scan a photo via OCR, or batch-import Excel/CSV.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setInputMethod('manual')
                setStep(3)
              }}
              className="flex flex-col items-start rounded-2xl border border-[#E2E8F0] bg-white p-5 text-left transition hover:border-[#0F766E]"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <Pencil className="h-5 w-5" />
              </div>
              <div className="mt-4 text-sm font-semibold text-slate-900">
                Fill Manually
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Enter title, purpose, metadata, and scan triggers directly.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setInputMethod('voice')}
              className={`flex flex-col items-start rounded-2xl border p-5 text-left transition ${
                inputMethod === 'voice'
                  ? 'border-[#0F766E] bg-teal-50/50 ring-2 ring-[#0F766E]/15'
                  : 'border-[#E2E8F0] bg-white hover:border-[#0F766E]'
              }`}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-[#0F766E]">
                <Mic className="h-5 w-5" />
              </div>
              <div className="mt-4 text-sm font-semibold text-slate-900">
                Speak with AI (Voice Auto-Fill)
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Speak in English or Tamil to auto-fill all fields in 1 click.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setInputMethod('ocr')}
              className={`flex flex-col items-start rounded-2xl border p-5 text-left transition ${
                inputMethod === 'ocr'
                  ? 'border-[#0F766E] bg-teal-50/50 ring-2 ring-[#0F766E]/15'
                  : 'border-[#E2E8F0] bg-white hover:border-[#0F766E]'
              }`}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-[#0F766E]">
                <ScanText className="h-5 w-5" />
              </div>
              <div className="mt-4 text-sm font-semibold text-slate-900">
                OCR Photo
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Extract invoice, SKU, quantity, and batch from a photo.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setInputMethod('bulk')}
              className={`flex flex-col items-start rounded-2xl border p-5 text-left transition ${
                inputMethod === 'bulk'
                  ? 'border-[#0F766E] bg-teal-50/50 ring-2 ring-[#0F766E]/15'
                  : 'border-[#E2E8F0] bg-white hover:border-[#0F766E]'
              }`}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-[#0F766E]">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div className="mt-4 text-sm font-semibold text-slate-900">
                Bulk Excel / CSV
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Upload spreadsheets and export bulk QR/Barcode ZIP + A4 sheet.
              </p>
            </button>
          </div>

          {/* Voice AI Panel in Step 2 */}
          {inputMethod === 'voice' && (
            <div className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#0F766E]" />
                  <span className="text-xs font-semibold text-slate-900">
                    Speak or type your item details
                  </span>
                </div>
                <select
                  value={voiceLang}
                  onChange={(e) => setVoiceLang(e.target.value as VoiceLanguage)}
                  className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <option value="en-IN">English (en-IN)</option>
                  <option value="ta-IN">Tamil (ta-IN)</option>
                </select>
              </div>

              {!speechSupported && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Live browser voice recognition is unavailable here (e.g. Firefox desktop). Paste or type your sentence below and click Auto-Fill.
                </p>
              )}

              <textarea
                rows={2}
                value={voiceText}
                onChange={(e) => setVoiceText(e.target.value)}
                placeholder='Example: "Fill a dental invoice for Arjun, ₹4500, PIN 4821" or "Warehouse carton SKU VLV-100, 24 pcs, Rack A3"'
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-hidden focus:border-[#0F766E]"
              />

              {voiceInterim && (
                <p className="text-xs italic text-slate-500">Listening: “{voiceInterim}”</p>
              )}
              {voiceError && (
                <p className="text-xs text-rose-600">{voiceError}</p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleVoiceMic(3)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                    listening
                      ? 'bg-rose-600 text-white'
                      : 'bg-[#0F766E] text-white hover:bg-[#0D655E]'
                  }`}
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  {listening ? 'Stop & Auto-Fill' : 'Start Speaking'}
                </button>
                <button
                  type="button"
                  disabled={!voiceText.trim() || parsingVoice}
                  onClick={() => void runVoiceFill(voiceText, 3)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {parsingVoice && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Auto-Fill &amp; Review →
                </button>
              </div>
            </div>
          )}

          {/* OCR Panel in Step 2 */}
          {inputMethod === 'ocr' && (
            <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-600">
                  Upload a photo of an invoice, carton label, or spec sheet to extract fields automatically.
                </p>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D655E]">
                  <Upload className="h-3.5 w-3.5" />
                  {ocrProgress !== null ? 'Running OCR…' : 'Upload Photo for OCR'}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={ocrProgress !== null}
                    onChange={(e) => void handleOcrFile(e)}
                    className="hidden"
                  />
                </label>
              </div>
              {ocrProgress !== null && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>{ocrStatus}</span>
                    <span className="font-mono tabular-nums">{ocrProgress}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full bg-[#0F766E]" style={{ width: `${ocrProgress}%` }} />
                  </div>
                </div>
              )}
              {ocrConfidence !== null && ocrProgress === null && (
                <p className="text-xs font-medium text-[#0F766E]">
                  OCR complete (confidence: {ocrConfidence}%).
                </p>
              )}
            </div>
          )}

          {/* Bulk Excel/CSV Panel in Step 2 */}
          {inputMethod === 'bulk' && <BulkImportWizard />}

          <div className="flex justify-between border-t border-[#E2E8F0] pt-4">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
          </div>
        </section>
      )}

      {/* STEP 3 & STEP 4: Details Form + Live Preview */}
      {(step === 3 || step === 4) && (
        <div className="grid items-start gap-6 lg:grid-cols-12">
          {/* Form Column */}
          <form
            onSubmit={(e) => void handleSave(e)}
            className="no-print space-y-5 rounded-2xl border border-[#E2E8F0] bg-white p-6 lg:col-span-7"
          >
            {/* Compact Voice Fill Bar at top of Step 3 */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#0F766E]" />
                <span className="text-xs font-semibold text-slate-800">
                  {listening
                    ? `Listening (${voiceLang}): ${voiceInterim || 'speak now…'}`
                    : 'Voice Fill'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={voiceLang}
                  onChange={(e) => setVoiceLang(e.target.value as VoiceLanguage)}
                  className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-semibold text-slate-700"
                >
                  <option value="en-IN">en-IN</option>
                  <option value="ta-IN">ta-IN</option>
                </select>
                <button
                  type="button"
                  onClick={() => toggleVoiceMic()}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    listening
                      ? 'bg-rose-600 text-white'
                      : 'bg-[#0F766E] text-white hover:bg-[#0D655E]'
                  }`}
                >
                  {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  {listening ? 'Stop' : 'Mic Fill'}
                </button>
              </div>
            </div>

            {voiceError && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                {voiceError}
              </p>
            )}

            {highlightedFields.size > 0 && (
              <div className="flex items-center gap-2 rounded-xl border border-[#0F766E]/30 bg-teal-50/60 px-3 py-2 text-xs font-medium text-[#0F766E]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                AI populated {highlightedFields.size} fields — verify below and click Next → Generate QR.
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Godown Box #14 — Brass Valves"
                  className={`w-full rounded-xl border px-3 py-2 text-sm text-slate-900 outline-hidden transition focus:border-[#0F766E] focus:bg-white ${fieldRing('title')}`}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  KodaKey Code *
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    required
                    disabled={Boolean(entityId)}
                    value={code}
                    onChange={(e) => setCode(normalizeCode(e.target.value))}
                    placeholder="KK-BOX-101"
                    className={`w-full rounded-xl border px-3 py-2 font-mono text-sm font-semibold text-slate-900 outline-hidden transition focus:border-[#0F766E] focus:bg-white disabled:cursor-not-allowed disabled:opacity-70 ${fieldRing('code')}`}
                  />
                  {!entityId && (
                    <button
                      type="button"
                      onClick={() => setCode(generateCodeForType(type))}
                      className="inline-flex shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-slate-600 hover:bg-slate-50"
                      title="Generate new code"
                    >
                      <RefreshCw className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Industry Portal
                </label>
                <select
                  value={industrySlug}
                  onChange={(e) => setIndustrySlug(e.target.value)}
                  className={`w-full rounded-xl border px-3 py-2 text-sm text-slate-900 outline-hidden transition focus:border-[#0F766E] focus:bg-white ${fieldRing('industry_slug')}`}
                >
                  {INDUSTRIES.map((ind) => (
                    <option key={ind.slug} value={ind.slug}>
                      {ind.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Purpose (Audit Log) *
                </label>
                <input
                  type="text"
                  required
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="e.g. Rack A3 inventory or Patient receipt"
                  className={`w-full rounded-xl border px-3 py-2 text-sm text-slate-900 outline-hidden transition focus:border-[#0F766E] focus:bg-white ${fieldRing('purpose')}`}
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Public Summary
              </label>
              <textarea
                rows={2}
                value={publicSummary}
                onChange={(e) => setPublicSummary(e.target.value)}
                placeholder="Short description shown immediately when someone scans this code…"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-slate-900 outline-hidden transition focus:border-[#0F766E] focus:bg-white"
              />
            </div>

            {/* Template-specific structured metadata */}
            {activeTemplate.fields.length > 0 && (
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {activeTemplate.shortLabel} Details
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {activeTemplate.fields.map((field) => {
                    const keyStr = String(field.key)
                    return (
                      <div key={keyStr}>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          {field.label}
                        </label>
                        <input
                          type={field.type ?? 'text'}
                          value={metadata[field.key] ?? ''}
                          onChange={(e) => handleMetadataChange(keyStr, e.target.value)}
                          placeholder={field.placeholder}
                          className={`w-full rounded-xl border px-3 py-2 text-sm text-slate-900 outline-hidden transition focus:border-[#0F766E] focus:bg-white ${fieldRing(keyStr)}`}
                        />
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Scan Triggers: URL & WhatsApp */}
            <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Scan Triggers (Optional)
              </p>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  App / Web Redirect URL
                </label>
                <input
                  type="text"
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  placeholder="https://example.com or myapp://item/123"
                  className={`w-full rounded-xl border px-3 py-2 text-sm text-slate-900 outline-hidden focus:border-[#0F766E] focus:bg-white ${fieldRing('target_url')}`}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    WhatsApp Bot Number
                  </label>
                  <input
                    type="text"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    placeholder="919876543210"
                    className={`w-full rounded-xl border px-3 py-2 text-sm text-slate-900 outline-hidden focus:border-[#0F766E] focus:bg-white ${fieldRing('whatsapp_number')}`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Pre-filled Bot Message
                  </label>
                  <input
                    type="text"
                    value={whatsappMessage}
                    onChange={(e) => setWhatsappMessage(e.target.value)}
                    placeholder={`Hi! I scanned ${code}`}
                    className={`w-full rounded-xl border px-3 py-2 text-sm text-slate-900 outline-hidden focus:border-[#0F766E] focus:bg-white ${fieldRing('whatsapp_message')}`}
                  />
                </div>
              </div>
            </div>

            {/* Document / Image Attachments */}
            {(activeTemplate.showFiles || files.length > 0 || pendingFiles.length > 0) && (
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-800">
                      Attached PDFs &amp; Images
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Update files anytime without reprinting the QR code.
                    </p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    <Upload className="h-3.5 w-3.5 text-[#0F766E]" />
                    Add File
                    <input
                      type="file"
                      multiple
                      accept=".pdf,image/*"
                      onChange={handleFileSelect}
                      className="hidden"
                    />
                  </label>
                </div>

                {(files.length > 0 || pendingFiles.length > 0) && (
                  <ul className="mt-3 space-y-2">
                    {files.map((f) => (
                      <li
                        key={f.id}
                        className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                      >
                        <span className="truncate font-medium text-slate-700">
                          {f.file_name}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveExistingFile(f.id)}
                          className="ml-2 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                    {pendingFiles.map((f, idx) => (
                      <li
                        key={`${f.name}-${idx}`}
                        className="flex items-center justify-between rounded-lg border border-[#0F766E]/30 bg-teal-50/50 px-3 py-2 text-xs"
                      >
                        <span className="truncate font-medium text-[#0F766E]">
                          {f.name} (ready to upload)
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemovePendingFile(idx)}
                          className="ml-2 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Visibility, PIN & Status */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E2E8F0] pt-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 text-slate-400" />
                  <select
                    value={visibility}
                    onChange={(e) => {
                      const nextVis = e.target.value as EntityVisibility
                      setVisibility(nextVis)
                      setIsPrivate(nextVis === 'private')
                    }}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold text-slate-700 outline-hidden focus:border-[#0F766E] ${fieldRing('visibility')}`}
                  >
                    <option value="public_summary">Public Summary</option>
                    <option value="pin_protected">PIN Protected</option>
                    <option value="private">Private (Login Required)</option>
                  </select>
                </div>

                {visibility === 'pin_protected' && (
                  <input
                    type="password"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder={existingPinHash ? 'New PIN (optional)' : '4–6 digit PIN'}
                    className={`w-36 rounded-xl border px-3 py-1.5 font-mono text-xs text-slate-900 outline-hidden focus:border-[#0F766E] ${fieldRing('access_pin')}`}
                  />
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-500">Status:</span>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as EntityStatus)}
                  className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-hidden focus:border-[#0F766E]"
                >
                  <option value="active">Active</option>
                  <option value="revoked">Revoked</option>
                </select>
              </div>
            </div>

            {/* Optional Stylized / GenAI Frame */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <Palette className="h-3.5 w-3.5 text-[#0F766E]" />
                QR / Barcode Frame Style
              </span>
              <select
                value={frameStyle}
                onChange={(e) => setFrameStyle(e.target.value as BarcodeFrameStyle)}
                className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-hidden focus:border-[#0F766E]"
              >
                <option value="classic">Scan-Safe Classic (Default)</option>
                <option value="teal">Teal Studio Frame</option>
                <option value="indigo">Indigo Editorial Frame</option>
                <option value="muted">GenAI Stylized (Soft Contrast)</option>
              </select>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                {error}
              </div>
            )}

            {saveNotice && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{saveNotice}</span>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              {!entityId ? (
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back
                </button>
              ) : (
                <span />
              )}

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0D655E] disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {entityId ? 'Save Live Updates' : 'Next → Generate QR'}
              </button>
            </div>
          </form>

          {/* Live Preview Column */}
          <div className="lg:sticky lg:top-24 lg:col-span-5">
            <p className="no-print mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Live Scannable Preview
            </p>
            <BarcodePreview
              code={code}
              title={title || activeTemplate.label}
              subtitle={publicSummary || activeTemplate.description}
              purpose={purpose}
              frameStyle={frameStyle}
            />
          </div>
        </div>
      )}
    </div>
  )
}
