import type { EntityMetadata, EntityType, EntityVisibility } from '../types/kodakey'

export type VoiceLanguage = 'en-IN' | 'ta-IN'

export interface SpeechRecognitionAlternativeLike {
  transcript: string
  confidence: number
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean
  length: number
  [index: number]: SpeechRecognitionAlternativeLike
}

export interface SpeechRecognitionEventLike {
  resultIndex: number
  results: {
    length: number
    [index: number]: SpeechRecognitionResultLike
  }
}

export interface SpeechRecognitionErrorEventLike {
  error: string
  message?: string
}

export interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor
    webkitSpeechRecognition?: SpeechRecognitionCtor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null
}

export function createSpeechRecognizer(lang: VoiceLanguage): SpeechRecognitionLike | null {
  const Ctor = getSpeechRecognitionCtor()
  if (!Ctor) return null
  const recognition = new Ctor()
  recognition.lang = lang
  recognition.continuous = true
  recognition.interimResults = true
  return recognition
}

export interface VoiceParsedDraft {
  type?: EntityType
  industry_slug?: string
  title?: string
  purpose?: string
  code?: string
  public_summary?: string
  whatsapp_number?: string
  whatsapp_message?: string
  target_url?: string
  visibility?: EntityVisibility
  access_pin?: string
  metadata: EntityMetadata
  filledFields: string[]
  hasCreateIntent: boolean
}

function detectTypeAndIndustry(text: string): {
  type?: EntityType
  industry_slug?: string
} {
  const lower = text.toLowerCase()

  if (/dental|clinic|patient|tooth|root canal|orthodont/.test(lower)) {
    if (/whatsapp|bot|booking|appointment/.test(lower)) {
      return { type: 'whatsapp', industry_slug: 'dental-clinic' }
    }
    if (/chair|sterilis|autoclave/.test(lower)) {
      return { type: 'id_pass', industry_slug: 'dental-clinic' }
    }
    return { type: 'document', industry_slug: 'dental-clinic' }
  }

  if (/pack|carton|pallet|manifest|manufactur|sku/.test(lower)) {
    return { type: 'box', industry_slug: 'packaging-manufacturing' }
  }

  if (/warehouse|godown|rack|shelf|bay|inventory/.test(lower)) {
    return { type: 'box', industry_slug: 'warehousing-storage' }
  }

  if (/student|visitor|staff|employee|badge|id pass|id card/.test(lower)) {
    return {
      type: 'id_pass',
      industry_slug: /student|school|college|campus/.test(lower)
        ? 'school-university'
        : 'hr-onboarding',
    }
  }

  if (/warranty|serial|repair|service/.test(lower)) {
    return { type: 'warranty', industry_slug: 'appliances-service' }
  }

  if (/whatsapp|wa\.me|bot/.test(lower)) {
    return { type: 'whatsapp' }
  }

  if (/https?:\/\/|link|url|website|app/.test(lower)) {
    return { type: 'link' }
  }

  if (/invoice|receipt|pdf|manual|document|vault/.test(lower)) {
    return { type: 'document', industry_slug: 'documents-media' }
  }

  return {}
}

export function parseVoiceCommandLocally(rawText: string): VoiceParsedDraft {
  const text = rawText.trim()
  const lower = text.toLowerCase()
  const filledFields: string[] = []
  const metadata: EntityMetadata = {}

  const { type, industry_slug } = detectTypeAndIndustry(text)
  if (type) filledFields.push('type')
  if (industry_slug) filledFields.push('industry_slug')

  // Code: KK-...
  const codeMatch = text.match(/\bKK-[A-Z0-9]{2,6}-[A-Z0-9]{2,8}\b/i)
  const code = codeMatch?.[0]?.toUpperCase()
  if (code) filledFields.push('code')

  // URL
  const urlMatch = text.match(/https?:\/\/[^\s,]+/i)
  const target_url = urlMatch?.[0]
  if (target_url) filledFields.push('target_url')

  // WhatsApp number (8-15 digits)
  const phoneMatch = text.match(/(?:whatsapp|phone|mobile|number|call)?\s*[:\-]?\s*(\+?\d[\d\s-]{8,14}\d)/i)
  const whatsapp_number = phoneMatch?.[1]?.replace(/[^\d]/g, '')
  if (whatsapp_number && whatsapp_number.length >= 8) {
    filledFields.push('whatsapp_number')
  }

  // PIN detection
  const pinMatch = text.match(/(?:pin|passcode|lock(?:\s*code)?)\s*(?:is|of|:|#|-)?\s*(\d{4,6})\b/i)
  const access_pin = pinMatch?.[1]
  let visibility: EntityVisibility | undefined
  if (access_pin || /\bpin\b/i.test(lower)) {
    visibility = 'pin_protected'
    filledFields.push('visibility')
    if (access_pin) filledFields.push('access_pin')
  } else if (/\bprivate\b/i.test(lower)) {
    visibility = 'private'
    filledFields.push('visibility')
  }

  // Patient / Person name: "for Arjun", "patient Arjun", "name Arjun"
  const personMatch = text.match(/(?:for|patient|name|person)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/)
  if (personMatch?.[1]) {
    if (industry_slug === 'dental-clinic') {
      metadata.patientName = personMatch[1].trim()
      filledFields.push('patientName')
    } else if (type === 'id_pass') {
      metadata.personName = personMatch[1].trim()
      filledFields.push('personName')
    }
  }

  // Amount / Balance due: ₹4500, Rs 4500, $240, balance 4500
  const amountMatch = text.match(/([₹$€£]\s?\d[\d,]*(?:\.\d{1,2})?|(?:rs\.?|inr|usd)\s*\d[\d,]*(?:\.\d{1,2})?)/i)
  if (amountMatch?.[1]) {
    metadata.balanceDue = amountMatch[1].trim()
    filledFields.push('balanceDue')
  }

  // Invoice number
  const invMatch = text.match(/(?:invoice|inv)\s*(?:#|no\.?|number)?\s*[:#-]?\s*([A-Z0-9-]{3,20})/i)
  if (invMatch?.[1] && !/^(for|is|with|pin)$/i.test(invMatch[1])) {
    metadata.invoiceNumber = invMatch[1].trim()
    filledFields.push('invoiceNumber')
  }

  // Due date
  const dueMatch = text.match(/(?:due(?:\s*date)?|by|on)\s*(\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})/i)
  if (dueMatch?.[1]) {
    metadata.dueDate = dueMatch[1].trim()
    filledFields.push('dueDate')
  }

  // SKU, Quantity, Batch, Weight, Location
  const skuMatch = text.match(/(?:sku|item\s*code)\s*[:\-]?\s*([A-Z0-9-]{3,24})/i)
  if (skuMatch?.[1]) {
    metadata.sku = skuMatch[1].trim()
    filledFields.push('sku')
  }

  const qtyMatch = text.match(/(\d+\s*(?:pcs|pieces|units|boxes|cartons|packs|kg))/i)
  if (qtyMatch?.[1]) {
    if (/kg/i.test(qtyMatch[1])) {
      metadata.weight = qtyMatch[1].trim()
      filledFields.push('weight')
    } else {
      metadata.quantity = qtyMatch[1].trim()
      filledFields.push('quantity')
    }
  }

  const weightMatch = text.match(/(?:weight|wt)\s*[:\-]?\s*(\d+(?:\.\d+)?\s*(?:kg|g|lbs|lb))/i)
  if (weightMatch?.[1]) {
    metadata.weight = weightMatch[1].trim()
    filledFields.push('weight')
  }

  const batchMatch = text.match(/(?:batch|lot)\s*[:\-]?\s*([A-Z0-9-]{2,20})/i)
  if (batchMatch?.[1]) {
    metadata.batch = batchMatch[1].trim()
    filledFields.push('batch')
  }

  const locMatch = text.match(/(?:rack|shelf|bay|location|godown)\s*[:\-]?\s*([A-Z0-9-]{1,12}(?:\s+[A-Z0-9-]{1,12})?)/i)
  if (locMatch?.[1]) {
    metadata.location = locMatch[0].trim()
    filledFields.push('location')
  }

  // Build smart title & purpose
  let title = ''
  let purpose = ''
  const personLabel = metadata.patientName || metadata.personName
  if (industry_slug === 'dental-clinic' && /invoice|bill|receipt|₹|\$/i.test(lower)) {
    title = personLabel ? `Dental Invoice — ${personLabel}` : 'Patient Dental Invoice'
    purpose = access_pin
      ? `PIN-protected patient invoice (${metadata.balanceDue || 'billing'})`
      : 'Patient invoice & receipt'
  } else if (type === 'box') {
    title = metadata.sku
      ? `Carton ${metadata.sku}${metadata.quantity ? ` (${metadata.quantity})` : ''}`
      : metadata.location
      ? `Inventory — ${metadata.location}`
      : text.slice(0, 56)
    purpose =
      industry_slug === 'packaging-manufacturing'
        ? 'Carton manifest & batch tracking'
        : 'Warehouse rack & inventory tracking'
  } else if (type === 'id_pass') {
    title = personLabel ? `ID Pass — ${personLabel}` : 'Digital ID Pass'
    purpose = 'Verified identity & access pass'
  } else if (type === 'whatsapp') {
    title = 'WhatsApp Support Bot'
    purpose = 'Instant WhatsApp bot trigger'
  } else if (type === 'warranty') {
    title = metadata.sku ? `Warranty — ${metadata.sku}` : 'Product Warranty Card'
    purpose = 'Product warranty & service record'
  } else if (text.length > 0) {
    title = text.slice(0, 60)
    purpose = 'Smart QR & barcode digital card'
  }

  if (title) filledFields.push('title')
  if (purpose) filledFields.push('purpose')

  const whatsapp_message = whatsapp_number
    ? `Hi! I scanned ${code || 'this KodaKey'} regarding ${title || 'my item'}.`
    : undefined
  if (whatsapp_message) filledFields.push('whatsapp_message')

  const hasCreateIntent =
    /\b(create|make|fill|generate|new|add|build|invoice|carton|box|rack|pass|warranty|whatsapp|qr|barcode)\b/i.test(
      lower
    ) && filledFields.length >= 2

  return {
    type,
    industry_slug,
    title: title || undefined,
    purpose: purpose || undefined,
    code,
    public_summary: text.slice(0, 180),
    whatsapp_number: whatsapp_number && whatsapp_number.length >= 8 ? whatsapp_number : undefined,
    whatsapp_message,
    target_url,
    visibility,
    access_pin,
    metadata,
    filledFields: Array.from(new Set(filledFields)),
    hasCreateIntent,
  }
}

export async function parseVoiceOrTextCommand(text: string): Promise<VoiceParsedDraft> {
  const endpoint = import.meta.env.VITE_AI_PARSER_URL as string | undefined
  if (endpoint) {
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      if (resp.ok) {
        const data = (await resp.json()) as Partial<VoiceParsedDraft>
        const fallback = parseVoiceCommandLocally(text)
        return {
          ...fallback,
          ...data,
          metadata: { ...fallback.metadata, ...(data.metadata ?? {}) },
          filledFields: data.filledFields ?? fallback.filledFields,
          hasCreateIntent: data.hasCreateIntent ?? fallback.hasCreateIntent,
        }
      }
    } catch {
      // Fall back cleanly to local deterministic parser
    }
  }
  return parseVoiceCommandLocally(text)
}
