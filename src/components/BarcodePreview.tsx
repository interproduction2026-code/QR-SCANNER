import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import JsBarcode from 'jsbarcode'
import { Download, Printer, QrCode, Barcode, ExternalLink, AlertTriangle } from 'lucide-react'
import { getPortalUrl } from '../lib/codes'

export type BarcodeFrameStyle = 'classic' | 'teal' | 'indigo' | 'muted'

const FRAME_STYLES: Record<
  BarcodeFrameStyle,
  {
    label: string
    dark: string
    light: string
    wrapperClass: string
    lowContrastWarning?: string
  }
> = {
  classic: {
    label: 'Scan-Safe Classic (Default)',
    dark: '#0f172a',
    light: '#ffffff',
    wrapperClass: 'border-[#E2E8F0] bg-white',
  },
  teal: {
    label: 'Teal Studio Frame',
    dark: '#0f766e',
    light: '#ffffff',
    wrapperClass: 'border-[#0F766E]/40 bg-teal-50/30',
  },
  indigo: {
    label: 'Indigo Editorial Frame',
    dark: '#312e81',
    light: '#ffffff',
    wrapperClass: 'border-indigo-300 bg-indigo-50/30',
  },
  muted: {
    label: 'GenAI Stylized (Soft Contrast)',
    dark: '#64748b',
    light: '#f1f5f9',
    wrapperClass: 'border-slate-300 bg-slate-100',
    lowContrastWarning:
      'Low foreground-to-background contrast may reduce camera and gallery scan reliability.',
  },
}

interface BarcodePreviewProps {
  code: string
  title: string
  subtitle?: string
  purpose?: string
  compact?: boolean
  frameStyle?: BarcodeFrameStyle
}

export function BarcodePreview({
  code,
  title,
  subtitle,
  purpose,
  compact = false,
  frameStyle = 'classic',
}: BarcodePreviewProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('')
  const [barcodeError, setBarcodeError] = useState<string>('')
  const barcodeCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const printBarcodeCanvasRef = useRef<HTMLCanvasElement | null>(null)

  const cleanCode = code.trim() || 'KK-NEW-001'
  const portalUrl = getPortalUrl(cleanCode)
  const activeStyle = FRAME_STYLES[frameStyle] ?? FRAME_STYLES.classic

  useEffect(() => {
    let active = true
    QRCode.toDataURL(portalUrl, {
      width: 512,
      margin: 2,
      color: {
        dark: activeStyle.dark,
        light: activeStyle.light,
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url)
      })
      .catch(() => {
        if (active) setQrDataUrl('')
      })

    return () => {
      active = false
    }
  }, [portalUrl, activeStyle.dark, activeStyle.light])

  useEffect(() => {
    const renderBarcode = (
      canvas: HTMLCanvasElement | null,
      dark: string,
      light: string
    ) => {
      if (!canvas) return
      try {
        JsBarcode(canvas, cleanCode, {
          format: 'CODE128',
          lineColor: dark,
          background: light,
          width: 2,
          height: 64,
          displayValue: true,
          font: 'JetBrains Mono, monospace',
          fontSize: 13,
          margin: 10,
        })
        setBarcodeError('')
      } catch {
        setBarcodeError('Code contains unsupported characters for Code 128.')
      }
    }

    renderBarcode(barcodeCanvasRef.current, activeStyle.dark, activeStyle.light)
    renderBarcode(printBarcodeCanvasRef.current, '#0f172a', '#ffffff')
  }, [cleanCode, activeStyle.dark, activeStyle.light])

  const downloadDataUrl = (dataUrl: string, filename: string) => {
    const link = document.createElement('a')
    link.href = dataUrl
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const handleDownloadQr = () => {
    if (!qrDataUrl) return
    downloadDataUrl(qrDataUrl, `${cleanCode}-qr.png`)
  }

  const handleDownloadBarcode = () => {
    const canvas = barcodeCanvasRef.current
    if (!canvas) return
    downloadDataUrl(canvas.toDataURL('image/png'), `${cleanCode}-barcode.png`)
  }

  const handlePrint = () => {
    window.print()
  }

  return (
    <>
      <div className="no-print rounded-2xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
          <div className="min-w-0">
            <span className="inline-flex items-center rounded-full bg-teal-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-[#0F766E]">
              {cleanCode}
            </span>
            <h3 className="mt-1.5 truncate text-base font-semibold text-slate-900">
              {title.trim() || 'Untitled KodaKey'}
            </h3>
            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-slate-500">{subtitle}</p>
            )}
          </div>
          <a
            href={`/q/${encodeURIComponent(cleanCode)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
            title="Open live public portal"
          >
            Portal
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        {activeStyle.lowContrastWarning && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{activeStyle.lowContrastWarning}</span>
          </div>
        )}

        <div className={`mt-4 grid gap-4 ${compact ? 'grid-cols-1' : 'sm:grid-cols-2'}`}>
          {/* 2D QR Code */}
          <div className="flex flex-col items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div className="flex w-full items-center justify-between text-xs font-medium text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <QrCode className="h-3.5 w-3.5 text-[#0F766E]" />
                2D QR Code
              </span>
              <span>URL</span>
            </div>
            <div
              className={`my-3 flex h-40 w-40 items-center justify-center rounded-xl border p-2 ${activeStyle.wrapperClass}`}
            >
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR code for ${cleanCode}`}
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="text-xs text-slate-400">Generating…</span>
              )}
            </div>
            <button
              type="button"
              onClick={handleDownloadQr}
              disabled={!qrDataUrl}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Download QR (PNG)
            </button>
          </div>

          {/* 1D Barcode */}
          <div className="flex flex-col items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div className="flex w-full items-center justify-between text-xs font-medium text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <Barcode className="h-3.5 w-3.5 text-[#0F766E]" />
                1D Barcode
              </span>
              <span>Code 128</span>
            </div>
            <div
              className={`my-3 flex h-40 w-full items-center justify-center overflow-hidden rounded-xl border p-2 ${activeStyle.wrapperClass}`}
            >
              {barcodeError ? (
                <span className="px-2 text-center text-xs text-rose-600">{barcodeError}</span>
              ) : (
                <canvas
                  ref={barcodeCanvasRef}
                  className="max-h-full max-w-full object-contain"
                />
              )}
            </div>
            <button
              type="button"
              onClick={handleDownloadBarcode}
              disabled={Boolean(barcodeError)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Download Barcode (PNG)
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="truncate font-mono text-[11px] text-slate-400" title={portalUrl}>
            {portalUrl}
          </p>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Label
          </button>
        </div>
      </div>

      {/* Thermal / A4-ready Print Label */}
      <div className="print-only hidden">
        <div className="mx-auto max-w-[92mm] rounded-xl border-2 border-slate-900 bg-white p-4 text-slate-900">
          <div className="flex items-center justify-between border-b border-slate-300 pb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
              KodaKey Label
            </span>
            <span className="font-mono text-sm font-bold">{cleanCode}</span>
          </div>
          <h2 className="mt-2 text-base font-bold leading-snug">
            {title.trim() || 'Untitled KodaKey'}
          </h2>
          {purpose && (
            <p className="mt-0.5 text-xs font-medium text-slate-700">
              Purpose: {purpose}
            </p>
          )}
          {subtitle && <p className="mt-0.5 text-xs text-slate-600">{subtitle}</p>}
          <div className="mt-3 flex items-center justify-between gap-3">
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt={`QR ${cleanCode}`}
                className="h-28 w-28 shrink-0 border border-slate-200 p-1"
              />
            )}
            <div className="flex min-w-0 flex-1 flex-col items-center">
              <canvas ref={printBarcodeCanvasRef} className="max-w-full" />
            </div>
          </div>
          <p className="mt-2 truncate border-t border-slate-200 pt-1.5 font-mono text-[10px] text-slate-500">
            {portalUrl}
          </p>
        </div>
      </div>
    </>
  )
}
