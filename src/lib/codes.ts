export function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '-')
}

export function extractKodaCode(rawInput: string): string {
  const trimmed = rawInput.trim()
  if (!trimmed) return ''

  // Handle full URLs like https://domain.com/q/KK-BOX-101 or /q/KK-BOX-101
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed)
      const match = url.pathname.match(/\/q\/([^/?#]+)/i)
      if (match?.[1]) {
        return decodeURIComponent(match[1]).trim()
      }
    }
  } catch {
    // Fallback to regex extraction below
  }

  const pathMatch = trimmed.match(/\/q\/([^/?#\s]+)/i)
  if (pathMatch?.[1]) {
    return decodeURIComponent(pathMatch[1]).trim()
  }

  return trimmed
}

export function getPortalUrl(code: string): string {
  const safeCode = encodeURIComponent(code.trim() || 'KK-NEW-001')
  if (typeof window === 'undefined') {
    return `/q/${safeCode}`
  }
  return `${window.location.origin}/q/${safeCode}`
}

export function getWhatsAppUrl(number: string, message?: string | null): string {
  const digits = number.replace(/[^\d]/g, '')
  const base = `https://wa.me/${digits}`
  if (!message || !message.trim()) return base
  return `${base}?text=${encodeURIComponent(message.trim())}`
}

export function detectDeviceType(): string {
  if (typeof navigator === 'undefined') return 'web'
  const ua = navigator.userAgent.toLowerCase()
  if (/ipad|tablet|playbook|silk/.test(ua)) return 'tablet'
  if (/mobi|android|iphone|ipod|blackberry|opera mini/.test(ua)) return 'mobile'
  return 'desktop'
}

export async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value.trim())
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}
