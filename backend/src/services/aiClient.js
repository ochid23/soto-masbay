import axios from 'axios'
import { AppError } from '../utils/errors.js'
import { formatSqlWib } from '../utils/time.js'

export function createAiClient(config, db) {
  function buildClient() {
    if (!config.aiServiceUrl) {
      throw new AppError(
        503,
        'AI_UNAVAILABLE',
        'Layanan AI belum dikonfigurasi pada server back-end.',
      )
    }
    const headers = { 'Content-Type': 'application/json' }
    if (config.aiServiceKey) {
      headers['X-API-Key'] = config.aiServiceKey
    }
    return axios.create({
      baseURL: config.aiServiceUrl,
      timeout: config.aiTimeoutMs,
      headers,
    })
  }

  async function recordLog({ type, input, output, status, durationMs, username }) {
    try {
      await db('ai_logs').insert({
        type,
        input: typeof input === 'string' ? input : JSON.stringify(input),
        output: typeof output === 'string' ? output : JSON.stringify(output),
        status,
        duration_ms: durationMs,
        created_at: formatSqlWib(),
        username: username || 'owner',
      })
    } catch (err) {
      console.error('[AI_LOG_ERROR]', err.message)
    }
  }

  function mapAxiosError(err, fallbackMsg) {
    if (err instanceof AppError) return err

    if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') {
      return new AppError(
        504,
        'AI_TIMEOUT',
        'Layanan AI terlalu lama merespons. Silakan coba lagi beberapa saat lagi.',
      )
    }

    const status = err?.response?.status
    const remoteMsg = err?.response?.data?.error?.message || err?.response?.data?.message

    if (status === 400) {
      return new AppError(400, 'VALIDATION_ERROR', remoteMsg || 'Input untuk layanan AI tidak valid.')
    }
    if (status === 429) {
      return new AppError(
        429,
        'AI_QUOTA_EXCEEDED',
        remoteMsg || 'Kuota gratis layanan AI sedang habis. Silakan coba lagi beberapa saat lagi.',
      )
    }
    if (status === 504) {
      return new AppError(
        504,
        'AI_TIMEOUT',
        remoteMsg || 'Layanan AI terlalu lama merespons. Silakan coba lagi beberapa saat lagi.',
      )
    }

    return new AppError(503, 'AI_UNAVAILABLE', remoteMsg || fallbackMsg)
  }

  async function getSentimentReviews(username) {
    const started = Date.now()
    try {
      const client = buildClient()
      const { data } = await client.get('/api/v1/sentiment/reviews')
      return data
    } catch (err) {
      const mapped = mapAxiosError(
        err,
        'Layanan analisis sentimen sedang tidak dapat diakses. Silakan coba lagi nanti.',
      )
      await recordLog({
        type: 'sentiment',
        input: { action: 'list_reviews' },
        output: { error: mapped.code, message: mapped.message },
        status: 'error',
        durationMs: Date.now() - started,
        username,
      })
      throw mapped
    }
  }

  async function predictSentiment(text, username) {
    const started = Date.now()
    try {
      const client = buildClient()
      const { data } = await client.post('/api/v1/sentiment/predict', { text })
      await recordLog({
        type: 'sentiment',
        input: { text },
        output: data,
        status: 'success',
        durationMs: Date.now() - started,
        username,
      })
      return data
    } catch (err) {
      const mapped = mapAxiosError(
        err,
        'Layanan analisis sentimen sedang tidak dapat diakses. Silakan coba lagi nanti.',
      )
      await recordLog({
        type: 'sentiment',
        input: { text },
        output: { error: mapped.code, message: mapped.message },
        status: 'error',
        durationMs: Date.now() - started,
        username,
      })
      throw mapped
    }
  }

  async function askChatbot({ message, history = [] }, username) {
    const started = Date.now()
    try {
      const client = buildClient()
      const { data } = await client.post('/api/v1/chatbot/ask', { message, history })
      const normalized = {
        answer: data.answer,
        toolsUsed: data.tools_used || data.toolsUsed || [],
        offTopic: Boolean(data.off_topic ?? data.offTopic ?? false),
      }
      await recordLog({
        type: 'chatbot',
        input: { message },
        output: normalized,
        status: 'success',
        durationMs: Date.now() - started,
        username,
      })
      return { data: normalized }
    } catch (err) {
      const mapped = mapAxiosError(
        err,
        'Asisten bisnis sedang tidak tersedia. Silakan coba lagi beberapa saat lagi.',
      )
      await recordLog({
        type: 'chatbot',
        input: { message },
        output: { error: mapped.code, message: mapped.message },
        status: 'error',
        durationMs: Date.now() - started,
        username,
      })
      throw mapped
    }
  }

  return {
    getSentimentReviews,
    predictSentiment,
    askChatbot,
  }
}
