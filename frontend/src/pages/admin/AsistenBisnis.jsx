import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Bot,
  Send,
  User,
  History,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  AlertCircle,
  Info,
  Sparkles,
} from 'lucide-react'
import api, { CHATBOT_TIMEOUT, getErrorMessage } from '../../lib/api'
import { formatDateTimeWIB } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'

const SUGGESTED_QUESTIONS = [
  'Berapa total penjualan hari ini?',
  'Menu apa yang paling laris bulan Oktober 2026?',
  'Jam berapa paling ramai?',
  'Perbandingan QRIS dan tunai bulan Oktober 2026?',
]

function AsistenBisnis() {
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Halo! Saya Asisten Bisnis Soto MasBay. Tanyakan omzet, menu terlaris, jam ramai, atau perbandingan metode pembayaran.',
    },
  ])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)

  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyList, setHistoryList] = useState([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState('')

  const bottomRef = useRef(null)
  const msgSeqRef = useRef(1)

  function nextMsgId(prefix) {
    msgSeqRef.current += 1
    return `${prefix}-${msgSeqRef.current}`
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, sending])

  const fetchHistory = useCallback(async () => {
    setHistoryLoading(true)
    setHistoryError('')
    try {
      const res = await api.get('/ai/history', {
        params: { type: 'chatbot', limit: 20 },
      })
      setHistoryList(Array.isArray(res.data?.data) ? res.data.data : [])
    } catch (err) {
      setHistoryError(getErrorMessage(err))
    } finally {
      setHistoryLoading(false)
    }
  }, [])

  function handleToggleHistory() {
    const next = !historyOpen
    setHistoryOpen(next)
    if (next) {
      fetchHistory()
    }
  }

  async function sendMessage(textToSend) {
    const trimmed = String(textToSend || '').trim()
    if (!trimmed || sending) return

    const userMsg = {
      id: nextMsgId('user'),
      role: 'user',
      content: trimmed,
    }

    // Build last 10 turns from valid non-error conversation messages (excluding welcome)
    const historyPayload = messages
      .filter((m) => m.id !== 'welcome' && !m.isError)
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }))

    setMessages((prev) => [...prev, userMsg])
    setInput('')
    setSending(true)

    try {
      const res = await api.post(
        '/ai/chatbot',
        { message: trimmed, history: historyPayload },
        { timeout: CHATBOT_TIMEOUT },
      )
      const data = res.data?.data || {}
      setMessages((prev) => [
        ...prev,
        {
          id: nextMsgId('bot'),
          role: 'assistant',
          content: data.answer || 'Maaf, tidak ada jawaban dari asisten.',
          toolsUsed: Array.isArray(data.toolsUsed) ? data.toolsUsed : [],
          offTopic: Boolean(data.offTopic),
        },
      ])
    } catch (err) {
      const msg = getErrorMessage(err)
      setMessages((prev) => [
        ...prev,
        {
          id: nextMsgId('err'),
          role: 'assistant',
          content: msg,
          isError: true,
          retryPrompt: trimmed,
        },
      ])
    } finally {
      setSending(false)
    }
  }

  function handleSubmit(e) {
    e.preventDefault()
    sendMessage(input)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-brand-ink sm:text-2xl">Asisten Bisnis AI</h1>
          <p className="text-xs text-brand-muted sm:text-sm">
            Tanya data penjualan, menu terlaris, jam ramai, dan transaksi langsung dari database.
          </p>
        </div>
        <Button
          variant="outlineMuted"
          size="sm"
          onClick={handleToggleHistory}
        >
          <History className="h-4 w-4" />
          Riwayat
          {historyOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </Button>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <span>
          Jawaban asisten membaca data transaksi di database, yang dapat mencakup{' '}
          <strong>data dummy Oktober 2026</strong> untuk keperluan simulasi dan analisis.
        </span>
      </div>

      {/* Collapsible History Panel */}
      {historyOpen && (
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <strong className="text-sm font-bold text-brand-ink">
              Riwayat Percakapan Terakhir
            </strong>
            <Button
              variant="ghost"
              size="sm"
              onClick={fetchHistory}
              disabled={historyLoading}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${historyLoading ? 'animate-spin' : ''}`} />
              Segarkan
            </Button>
          </div>
          {historyLoading ? (
            <p className="py-4 text-center text-xs text-brand-muted">Memuat riwayat...</p>
          ) : historyError ? (
            <p className="py-3 text-xs text-red-600">{historyError}</p>
          ) : historyList.length === 0 ? (
            <p className="py-4 text-center text-xs text-brand-muted">
              Belum ada riwayat pertanyaan chatbot.
            </p>
          ) : (
            <div className="max-h-60 space-y-2.5 overflow-y-auto pr-1">
              {historyList.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-brand-border/70 bg-brand-cream/40 p-3 text-xs"
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <Badge variant={item.status === 'ok' || item.status === 'success' ? 'green' : 'muted'}>
                      {item.status || 'selesai'}
                    </Badge>
                    <span className="text-[11px] text-brand-muted">
                      {formatDateTimeWIB(item.createdAt)}
                      {item.durationMs ? ` · ${(item.durationMs / 1000).toFixed(1)}d` : ''}
                    </span>
                  </div>
                  <p className="font-bold text-brand-ink">
                    Q: {typeof item.input === 'string' ? item.input : JSON.stringify(item.input)}
                  </p>
                  <p className="mt-1 line-clamp-3 text-brand-muted">
                    A: {typeof item.output === 'string' ? item.output : JSON.stringify(item.output)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Chat Container */}
      <Card className="flex h-[540px] flex-col overflow-hidden">
        {/* Suggested chips */}
        <div className="flex flex-wrap gap-1.5 border-b border-brand-border/70 bg-brand-cream/40 p-3">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-muted mr-1">
            <Sparkles className="h-3 w-3 text-brand-orange" />
            Contoh:
          </span>
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={sending}
              onClick={() => sendMessage(q)}
              className="rounded-full border border-brand-border bg-white px-2.5 py-1 text-xs font-semibold text-brand-ink transition-colors hover:border-brand-orange hover:bg-brand-orange-soft/50 disabled:opacity-50 cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Messages */}
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.map((msg) => {
            const isUser = msg.role === 'user'
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-2.5 ${isUser ? 'flex-row-reverse' : ''}`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                    isUser
                      ? 'bg-brand-orange text-white'
                      : msg.isError
                        ? 'bg-red-100 text-red-600'
                        : 'bg-brand-green text-white'
                  }`}
                >
                  {isUser ? (
                    <User className="h-4 w-4" />
                  ) : msg.isError ? (
                    <AlertCircle className="h-4 w-4" />
                  ) : (
                    <Bot className="h-4 w-4" />
                  )}
                </div>

                <div
                  className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    isUser
                      ? 'bg-brand-orange text-white'
                      : msg.isError
                        ? 'border border-red-200 bg-red-50 text-red-800'
                        : 'border border-brand-border bg-brand-cream/60 text-brand-ink'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.content}</p>

                  {msg.toolsUsed?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {msg.toolsUsed.map((tool, i) => (
                        <span
                          key={`${tool}-${i}`}
                          className="rounded-md bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold text-brand-muted"
                        >
                          {tool}
                        </span>
                      ))}
                    </div>
                  )}

                  {msg.isError && msg.retryPrompt && (
                    <Button
                      variant="outlineMuted"
                      size="sm"
                      className="mt-2"
                      disabled={sending}
                      onClick={() => sendMessage(msg.retryPrompt)}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Coba lagi
                    </Button>
                  )}
                </div>
              </div>
            )
          })}

          {sending && (
            <div className="flex items-start gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-green text-white">
                <Bot className="h-4 w-4" />
              </div>
              <div className="rounded-2xl border border-brand-border bg-brand-cream/60 px-4 py-3">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-brand-green [animation-delay:-0.2s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-brand-green [animation-delay:-0.1s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-brand-green" />
                  <span className="ml-2 text-xs text-brand-muted">
                    Sedang menanyakan data...
                  </span>
                </div>
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input bar */}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-brand-border bg-white p-3"
        >
          <Input
            maxLength={500}
            placeholder="Ketik pertanyaan bisnis Anda... (maks 500 karakter)"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={sending}
          />
          <Button type="submit" disabled={sending || !input.trim()} className="shrink-0">
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Kirim</span>
          </Button>
        </form>
      </Card>
    </div>
  )
}

export default AsistenBisnis
