import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'
import { extractKodaCode } from './codes'

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats: string[] }) => BarcodeDetectorLike
  }
}

const SUPPORTED_FORMATS = ['qr_code', 'code_128', 'ean_13', 'code_39', 'upc_a']

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not read the selected image file.'))
    }
    img.src = url
  })
}

function buildEnhancedCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const minWidth = 1000
  const scale = img.naturalWidth < minWidth ? minWidth / Math.max(1, img.naturalWidth) : 1
  const width = Math.round(img.naturalWidth * scale)
  const height = Math.round(img.naturalHeight * scale)

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.filter = 'grayscale(100%) contrast(165%)'
  ctx.drawImage(img, 0, 0, width, height)
  return canvas
}

export async function decodeBarcodeFromFile(file: File): Promise<string> {
  const img = await loadImageElement(file)

  // 1. Native BarcodeDetector on raw image & contrast-enhanced canvas
  if (window.BarcodeDetector) {
    const detector = new window.BarcodeDetector({ formats: SUPPORTED_FORMATS })
    try {
      const direct = await detector.detect(img)
      if (direct.length > 0 && direct[0].rawValue) {
        const extracted = extractKodaCode(direct[0].rawValue)
        if (extracted) return extracted
      }
    } catch {
      // Try enhanced canvas next
    }

    try {
      const canvas = buildEnhancedCanvas(img)
      const enhanced = await detector.detect(canvas)
      if (enhanced.length > 0 && enhanced[0].rawValue) {
        const extracted = extractKodaCode(enhanced[0].rawValue)
        if (extracted) return extracted
      }
    } catch {
      // Fall through to Html5Qrcode
    }
  }

  // 2. Fallback: Html5Qrcode.scanFile on dedicated hidden element
  const reader = new Html5Qrcode('kodakey-file-reader', {
    formatsToSupport: [
      Html5QrcodeSupportedFormats.QR_CODE,
      Html5QrcodeSupportedFormats.CODE_128,
      Html5QrcodeSupportedFormats.EAN_13,
      Html5QrcodeSupportedFormats.CODE_39,
      Html5QrcodeSupportedFormats.UPC_A,
    ],
    verbose: false,
  })

  try {
    const rawText = await reader.scanFile(file, false)
    const extracted = extractKodaCode(rawText)
    if (extracted) return extracted
  } finally {
    try {
      reader.clear()
    } catch {
      // Ignore cleanup errors
    }
  }

  throw new Error(
    'No readable QR code or Code 128 barcode found in this photo. Try a sharper, well-lit image.'
  )
}
