import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'
import {
  Camera,
  CameraOff,
  Keyboard,
  ArrowRight,
  Sparkles,
  ImagePlus,
  Loader2,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { extractKodaCode } from '../lib/codes'
import { decodeBarcodeFromFile } from '../lib/imageScanner'

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats: string[] }) => BarcodeDetectorLike
  }
}

const QUICK_TEST_CODES = [
  'KK-DEN-401',
  'KK-PKG-501',
  'KK-RACK-601',
  'KK-BOX-101',
  'KK-WA-202',
]

function formatCameraError(err: unknown): string {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return 'Camera access requires HTTPS (or localhost). Use manual/USB barcode input below.'
  }
  const name = err instanceof Error ? err.name : ''
  const msg = err instanceof Error ? err.message : ''
  if (name === 'NotAllowedError' || /permission|denied/i.test(msg)) {
    return 'Camera permission was blocked. Allow camera access in your browser settings and try again.'
  }
  if (name === 'NotFoundError' || /requested device not found/i.test(msg)) {
    return 'No camera was found on this device. Use manual or USB barcode input below.'
  }
  if (name === 'NotReadableError' || /in use|could not start/i.test(msg)) {
    return 'Camera is currently in use by another application.'
  }
  return (
    msg ||
    'Unable to access camera. You can still type or scan with a USB barcode reader below.'
  )
}

export function ScanPage() {
  const navigate = useNavigate()
  const { effectiveRole } = useAuth()
  const isScanOnlyOperator = effectiveRole === 'operator'

  const [manualInput, setManualInput] = useState('')
  const [scanning, setScanning] = useState(false)
  const [scannerEngine, setScannerEngine] = useState<'native' | 'html5' | null>(null)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [decodingPhoto, setDecodingPhoto] = useState(false)
  const [photoError, setPhotoError] = useState<string | null>(null)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const rafRef = useRef<number | null>(null)
  const html5Ref = useRef<Html5Qrcode | null>(null)
  const navigatedRef = useRef<boolean>(false)

  const stopScanner = useCallback(async () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    if (html5Ref.current) {
      try {
        if (html5Ref.current.isScanning) {
          await html5Ref.current.stop()
        }
        html5Ref.current.clear()
      } catch {
        // Ignore stop errors if already stopped
      }
      html5Ref.current = null
    }
    setScanning(false)
    setScannerEngine(null)
  }, [])

  const handleDetected = useCallback(
    (raw: string) => {
      if (navigatedRef.current) return
      const code = extractKodaCode(raw)
      if (!code) return
      navigatedRef.current = true
      void stopScanner()
      navigate(`/q/${encodeURIComponent(code)}`)
    },
    [navigate, stopScanner]
  )

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) {
        void stopScanner()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      void stopScanner()
    }
  }, [stopScanner])

  const getRearCameraStream = async (): Promise<MediaStream> => {
    try {
      return await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
    } catch (err) {
      const name = err instanceof Error ? err.name : ''
      if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
        return navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      }
      throw err
    }
  }

  const startScanner = async () => {
    setCameraError(null)
    navigatedRef.current = false

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(formatCameraError(new Error('Camera API unavailable')))
      return
    }

    // Prefer native BarcodeDetector when supported
    if (window.BarcodeDetector) {
      try {
        const stream = await getRearCameraStream()
        streamRef.current = stream
        setScanning(true)
        setScannerEngine('native')

        const detector = new window.BarcodeDetector({
          formats: ['qr_code', 'code_128', 'ean_13', 'code_39', 'upc_a'],
        })

        requestAnimationFrame(() => {
          const video = videoRef.current
          if (!video) return
          video.srcObject = stream
          void video.play().catch(() => {})

          const tick = async () => {
            if (!streamRef.current || navigatedRef.current) return
            if (video.readyState >= 2) {
              try {
                const barcodes = await detector.detect(video)
                if (barcodes.length > 0 && barcodes[0].rawValue) {
                  handleDetected(barcodes[0].rawValue)
                  return
                }
              } catch {
                // Ignore transient frame decode errors
              }
            }
            rafRef.current = requestAnimationFrame(tick)
          }
          rafRef.current = requestAnimationFrame(tick)
        })
        return
      } catch (err) {
        await stopScanner()
        const name = err instanceof Error ? err.name : ''
        if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'NotFoundError') {
          setCameraError(formatCameraError(err))
          return
        }
        // Otherwise fall through to html5-qrcode fallback
      }
    }

    // Fallback: html5-qrcode (#kodakey-html5-reader is always mounted in DOM)
    try {
      setScanning(true)
      setScannerEngine('html5')
      const qr = new Html5Qrcode('kodakey-html5-reader', {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.UPC_A,
        ],
        verbose: false,
      })
      html5Ref.current = qr

      try {
        await qr.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (decodedText) => handleDetected(decodedText),
          () => {}
        )
      } catch {
        // Fallback to first available camera ID if facingMode constraint fails
        const cameras = await Html5Qrcode.getCameras()
        if (cameras.length === 0) {
          throw new Error('No camera was found on this device.')
        }
        await qr.start(
          cameras[cameras.length - 1].id,
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (decodedText) => handleDetected(decodedText),
          () => {}
        )
      }
    } catch (err) {
      await stopScanner()
      setCameraError(formatCameraError(err))
    }
  }

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault()
    const code = extractKodaCode(manualInput)
    if (!code) return
    navigate(`/q/${encodeURIComponent(code)}`)
  }

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setPhotoError(null)
    setDecodingPhoto(true)
    try {
      const code = await decodeBarcodeFromFile(file)
      void stopScanner()
      navigate(`/q/${encodeURIComponent(code)}`)
    } catch (err) {
      setPhotoError(
        err instanceof Error
          ? err.message
          : 'Could not decode a QR or 1D barcode from this image.'
      )
    } finally {
      setDecodingPhoto(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Scan QR or 1D Barcode
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Point your camera at any KodaKey QR or Code 128 barcode, or use a USB hardware scanner.
          </p>
        </div>
        {isScanOnlyOperator && (
          <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
            Scan-Only Warehouse Mode
          </span>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Camera Scanner Card */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Camera className="h-4 w-4 text-[#0F766E]" />
                Live Camera Scanner
              </span>
              {scannerEngine && (
                <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-[#0F766E]">
                  {scannerEngine === 'native' ? 'BarcodeDetector' : 'Html5Qrcode'}
                </span>
              )}
            </div>

            <div className="mt-4 overflow-hidden rounded-xl border border-[#E2E8F0] bg-slate-900">
              <video
                ref={videoRef}
                muted
                playsInline
                className={
                  scanning && scannerEngine === 'native'
                    ? 'aspect-square w-full object-cover'
                    : 'hidden'
                }
              />
              <div
                id="kodakey-html5-reader"
                className={scanning && scannerEngine === 'html5' ? 'w-full' : 'hidden'}
              />
              {!scanning && (
                <div className="flex aspect-square flex-col items-center justify-center gap-2 bg-[#F8FAFC] p-6 text-center">
                  <Camera className="h-8 w-8 text-slate-300" />
                  <p className="text-xs text-slate-500">
                    Camera is idle. Click below to start scanning 2D QR &amp; 1D barcodes.
                  </p>
                </div>
              )}
            </div>

            {cameraError && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                {cameraError}
              </div>
            )}
          </div>

            <div className="mt-4">
              {scanning ? (
                <button
                  type="button"
                  onClick={() => void stopScanner()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <CameraOff className="h-4 w-4" />
                  Stop Camera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startScanner()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0D655E]"
                >
                  <Camera className="h-4 w-4" />
                  Start Camera Scan
                </button>
              )}
            </div>

          {/* Scan from Photo / Gallery */}
          <div className="mt-4 border-t border-[#E2E8F0] pt-4">
            <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100">
              {decodingPhoto ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#0F766E]" />
              ) : (
                <ImagePlus className="h-4 w-4 text-[#0F766E]" />
              )}
              {decodingPhoto ? 'Decoding Photo…' : 'Scan from Photo / Gallery'}
              <input
                type="file"
                accept="image/*"
                disabled={decodingPhoto}
                onChange={(e) => void handlePhotoUpload(e)}
                className="hidden"
              />
            </label>
            {photoError && (
              <p className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {photoError}
              </p>
            )}
            <div id="kodakey-file-reader" className="hidden" />
          </div>
        </div>

        {/* Manual / USB Scanner Card */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div>
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Keyboard className="h-4 w-4 text-[#0F766E]" />
              Manual or USB Barcode Input
            </span>
            <p className="mt-1.5 text-xs text-slate-500">
              Type a KodaKey code (e.g. <code className="font-mono text-slate-700">KK-BOX-101</code>),
              paste a <code className="font-mono text-slate-700">/q/...</code> URL, or scan with a
              USB barcode gun and press Enter.
            </p>

            <form onSubmit={handleManualSubmit} className="mt-4 space-y-3">
              <input
                type="text"
                autoFocus
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="KK-BOX-101 or https://.../q/KK-BOX-101"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 font-mono text-sm text-slate-900 outline-hidden transition focus:border-[#0F766E] focus:bg-white"
              />
              <button
                type="submit"
                disabled={!manualInput.trim()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-40"
              >
                Open Live Portal
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>

          <div className="mt-6 border-t border-[#E2E8F0] pt-4">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Sparkles className="h-3.5 w-3.5 text-[#0F766E]" />
              Try Sample Seeded Codes
            </p>
            <div className="flex flex-wrap gap-2">
              {QUICK_TEST_CODES.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => navigate(`/q/${encodeURIComponent(sample)}`)}
                  className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-700 transition hover:border-[#0F766E] hover:text-[#0F766E]"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
