import Tesseract from 'tesseract.js'
import type { EntityMetadata } from '../types/kodakey'

export interface OcrIntakeResult {
  rawText: string
  confidence: number
  title?: string
  code?: string
  purpose?: string
  whatsappNumber?: string
  targetUrl?: string
  metadata: EntityMetadata
}

function preprocessImageForOcr(file: File): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const targetWidth = Math.max(img.naturalWidth, 1200)
      const scale = targetWidth / Math.max(1, img.naturalWidth)
      const width = Math.round(img.naturalWidth * scale)
      const height = Math.round(img.naturalHeight * scale)

      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(canvas)
        return
      }
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, width, height)
      ctx.filter = 'grayscale(100%) contrast(150%)'
      ctx.drawImage(img, 0, 0, width, height)
      resolve(canvas)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not load image for OCR.'))
    }
    img.src = url
  })
}

export function parseOcrText(rawText: string): Omit<OcrIntakeResult, 'rawText' | 'confidence'> {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 2)

  const codeMatch = rawText.match(/\bKK-[A-Z0-9]{2,6}-[A-Z0-9]{2,8}\b/i)
  const urlMatch = rawText.match(/https?:\/\/[^\s)]+/i)
  const phoneMatch = rawText.match(/(?:\+?\d[\d\s-]{8,14}\d)/)

  const invoiceMatch = rawText.match(/(?:inv(?:oice)?\s*(?:#|no\.?|number)?\s*[:#-]?\s*)([A-Z0-9-]{3,20})/i)
  const amountMatch = rawText.match(/(?:total|balance|amount|due)\s*[:\-]?\s*([$₹€£]?\s?\d[\d,]*(?:\.\d{1,2})?)/i)
  const dueDateMatch = rawText.match(/(?:due(?:\s*date)?|expiry|exp)\s*[:\-]?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})/i)
  const skuMatch = rawText.match(/(?:sku|item\s*code|part\s*no\.?)\s*[:\-]?\s*([A-Z0-9-]{3,24})/i)
  const qtyMatch = rawText.match(/(?:qty|quantity|count|pcs)\s*[:\-]?\s*(\d+(?:\s*(?:pcs|units|boxes|cartons))?)/i)
  const weightMatch = rawText.match(/(?:weight|wt)\s*[:\-]?\s*(\d+(?:\.\d+)?\s*(?:kg|g|lbs|lb))/i)
  const batchMatch = rawText.match(/(?:batch|lot)\s*[:\-]?\s*([A-Z0-9-]{2,20})/i)

  const metadata: EntityMetadata = {}
  if (invoiceMatch?.[1]) metadata.invoiceNumber = invoiceMatch[1].trim()
  if (amountMatch?.[1]) metadata.balanceDue = amountMatch[1].trim()
  if (dueDateMatch?.[1]) metadata.dueDate = dueDateMatch[1].trim()
  if (skuMatch?.[1]) metadata.sku = skuMatch[1].trim()
  if (qtyMatch?.[1]) metadata.quantity = qtyMatch[1].trim()
  if (weightMatch?.[1]) metadata.weight = weightMatch[1].trim()
  if (batchMatch?.[1]) metadata.batch = batchMatch[1].trim()

  let purpose = ''
  if (/invoice|receipt|billing/i.test(rawText)) {
    purpose = 'Scanned invoice & receipt record'
  } else if (/manifest|packing|carton|pallet|sku/i.test(rawText)) {
    purpose = 'Scanned carton manifest & inventory'
  } else if (/warranty|serial/i.test(rawText)) {
    purpose = 'Scanned product warranty record'
  }

  return {
    title: lines[0]?.slice(0, 80),
    code: codeMatch?.[0]?.toUpperCase(),
    purpose: purpose || undefined,
    whatsappNumber: phoneMatch?.[0]?.replace(/[^\d]/g, ''),
    targetUrl: urlMatch?.[0],
    metadata,
  }
}

export async function runOcrIntake(
  file: File,
  onProgress?: (pct: number, status: string) => void
): Promise<OcrIntakeResult> {
  onProgress?.(5, 'Pre-processing image…')
  const canvas = await preprocessImageForOcr(file)

  const result = await Tesseract.recognize(canvas, 'eng', {
    logger: (m) => {
      if (typeof m.progress === 'number') {
        onProgress?.(Math.round(10 + m.progress * 90), m.status || 'Reading text…')
      }
    },
  })

  const rawText = result.data.text || ''
  const confidence = Math.round(result.data.confidence || 0)
  const parsed = parseOcrText(rawText)

  return {
    rawText,
    confidence,
    ...parsed,
  }
}
