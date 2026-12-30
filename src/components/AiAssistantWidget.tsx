import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Sparkles,
  X,
  Mic,
  MicOff,
  Send,
  ArrowRight,
  Loader2,
} from 'lucide-react'
import {
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
  parseVoiceOrTextCommand,
  type SpeechRecognitionLike,
  type VoiceLanguage,
  type VoiceParsedDraft,
} from '../lib/voiceAiParser'

interface ChatMessage {
  id: string
  sender: 'user' | 'assistant'
  text: string
  draft?: VoiceParsedDraft
}

function buildHelpReply(query: string): string {
  const q = query.toLowerCase()
  if (/pin|lock|private|invoice/.test(q)) {
    return 'You can protect any card with a 4–6 digit PIN in Studio (Visibility → PIN Protected). Try saying: "Fill a dental invoice for Arjun, ₹4500, PIN 4821".'
  }
  if (/ocr|photo|image/.test(q)) {
    return 'In Studio Step 2, pick "OCR Photo" to extract Title, Code, SKU, Quantity, and Invoice fields from any photo.'
  }
  if (/bulk|excel|csv|zip/.test(q)) {
    return 'In Studio Step 2, choose "Bulk Excel / CSV" to upload spreadsheets, auto-generate KK codes, and export a ZIP + A4 label sheet.'
  }
  if (/scan|camera|gallery/.test(q)) {
    return 'Open the Scan tab to scan 2D QR & Code 128 barcodes with your rear camera or upload a phone photo via "Scan from Photo / Gallery".'
  }
  return 'Ask me anything about KodaKey, or speak/type a creation command like: "Fill a dental invoice for Arjun, ₹4500, PIN 4821" or "Warehouse carton SKU VLV-100, 24 pcs, Rack A3".'
}

export function AiAssistantWidget() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [interim, setInterim] = useState('')
  const [lang, setLang] = useState<VoiceLanguage>('en-IN')
  const [listening, setListening] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [micError, setMicError] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text: 'Hi! Speak or type what you want to create (e.g. "Fill a dental invoice for Arjun, ₹4500, PIN 4821") or ask a KodaKey question.',
    },
  ])

  const recognizerRef = useRef<SpeechRecognitionLike | null>(null)

  useEffect(() => {
    return () => {
      try {
        recognizerRef.current?.abort()
      } catch {
        // Ignore cleanup errors
      }
    }
  }, [])

  const stopListening = () => {
    try {
      recognizerRef.current?.stop()
    } catch {
      // Ignore stop errors
    }
    recognizerRef.current = null
    setListening(false)
    setInterim('')
  }

  const toggleMic = () => {
    setMicError(null)
    if (listening) {
      stopListening()
      return
    }
    if (!isSpeechRecognitionSupported()) {
      setMicError(
        'Voice input is not supported in this browser. Type or paste your command below.'
      )
      return
    }

    const rec = createSpeechRecognizer(lang)
    if (!rec) return
    recognizerRef.current = rec
    setListening(true)

    let finalAccum = input ? `${input.trim()} ` : ''
    rec.onresult = (event) => {
      let interimText = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i]
        const transcript = res[0]?.transcript ?? ''
        if (res.isFinal) {
          finalAccum += `${transcript} `
          setInput(finalAccum.trim())
        } else {
          interimText += transcript
        }
      }
      setInterim(interimText)
    }

    rec.onerror = (ev) => {
      setMicError(
        ev.error === 'not-allowed'
          ? 'Microphone permission was denied.'
          : `Voice error: ${ev.error}`
      )
      stopListening()
    }

    rec.onend = () => {
      setListening(false)
      setInterim('')
    }

    try {
      rec.start()
    } catch {
      setMicError('Could not start microphone.')
      stopListening()
    }
  }

  const handleSend = async (e: FormEvent) => {
    e.preventDefault()
    const text = input.trim()
    if (!text) return
    if (listening) stopListening()

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text,
    }
    setMessages((prev) => [...prev, userMsg])
    setInput('')
    setProcessing(true)

    try {
      const parsed = await parseVoiceOrTextCommand(text)
      if (parsed.hasCreateIntent) {
        const summaryParts = [
          parsed.title ? `Title: ${parsed.title}` : null,
          parsed.industry_slug ? `Industry: ${parsed.industry_slug}` : null,
          parsed.metadata.balanceDue ? `Amount: ${parsed.metadata.balanceDue}` : null,
          parsed.access_pin ? `PIN: ${parsed.access_pin}` : null,
          parsed.metadata.sku ? `SKU: ${parsed.metadata.sku}` : null,
          parsed.metadata.quantity ? `Qty: ${parsed.metadata.quantity}` : null,
        ].filter(Boolean)

        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            sender: 'assistant',
            text: `I extracted ${parsed.filledFields.length} fields (${summaryParts.join(' · ')}). Click below to apply directly to Studio.`,
            draft: parsed,
          },
        ])
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            sender: 'assistant',
            text: buildHelpReply(text),
          },
        ])
      }
    } finally {
      setProcessing(false)
    }
  }

  const applyDraftToStudio = (draft: VoiceParsedDraft) => {
    const readyForPreview = Boolean(draft.title && draft.purpose && draft.code)
    setOpen(false)
    navigate('/studio', {
      state: {
        aiDraft: draft,
        targetStep: readyForPreview ? 4 : 3,
      },
    })
  }

  return (
    <div className="no-print fixed right-5 bottom-5 z-40">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-full bg-[#0F766E] px-4 py-3 text-xs font-semibold text-white shadow-lg transition hover:bg-[#0D655E]"
        >
          <Sparkles className="h-4 w-4" />
          Ask KodaKey AI
        </button>
      ) : (
        <div className="flex h-[460px] w-[350px] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#0F766E] px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4" />
              <span className="text-xs font-semibold">Ask KodaKey AI</span>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={lang}
                onChange={(e) => setLang(e.target.value as VoiceLanguage)}
                className="rounded-lg bg-white/15 px-2 py-1 text-[11px] font-semibold text-white outline-hidden"
                title="Voice language"
              >
                <option value="en-IN" className="text-slate-900">
                  EN (India)
                </option>
                <option value="ta-IN" className="text-slate-900">
                  TA (தமிழ்)
                </option>
              </select>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-white/80 hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-[#F8FAFC] p-3.5">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.sender === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.sender === 'user'
                      ? 'bg-[#0F766E] text-white'
                      : 'border border-[#E2E8F0] bg-white text-slate-800'
                  }`}
                >
                  {msg.text}
                </div>
                {msg.draft && (
                  <button
                    type="button"
                    onClick={() => applyDraftToStudio(msg.draft!)}
                    className="mt-1.5 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-slate-800"
                  >
                    Apply to Studio Form
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
            {interim && (
              <div className="text-[11px] italic text-slate-400">
                Listening: “{interim}”
              </div>
            )}
          </div>

          {micError && (
            <div className="border-t border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-800">
              {micError}
            </div>
          )}

          {/* Input + Mic */}
          <form
            onSubmit={(e) => void handleSend(e)}
            className="flex items-center gap-1.5 border-t border-[#E2E8F0] bg-white p-2.5"
          >
            <button
              type="button"
              onClick={toggleMic}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
                listening
                  ? 'border-rose-300 bg-rose-50 text-rose-600'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-slate-600 hover:bg-slate-100'
              }`}
              title={listening ? 'Stop voice input' : 'Speak to KodaKey AI'}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Speak or type command…"
              className="flex-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-slate-900 outline-hidden focus:border-[#0F766E] focus:bg-white"
            />
            <button
              type="submit"
              disabled={processing || !input.trim()}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F766E] text-white transition hover:bg-[#0D655E] disabled:opacity-40"
            >
              {processing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
