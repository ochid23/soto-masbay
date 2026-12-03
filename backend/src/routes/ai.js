import { Router } from 'express'
import Joi from 'joi'
import { validateBody, validateQuery } from '../middleware/validate.js'
import { requireRole } from '../middleware/auth.js'
import { dbTimeToIsoWib } from '../utils/time.js'

const predictSchema = Joi.object({
  text: Joi.string().trim().min(1).max(1000).required().messages({
    'any.required': 'Teks ulasan wajib diisi',
    'string.empty': 'Teks ulasan tidak boleh kosong',
    'string.max': 'Teks ulasan maksimal 1000 karakter',
  }),
})

const chatbotSchema = Joi.object({
  message: Joi.string().trim().min(1).max(500).required().messages({
    'any.required': 'Pesan wajib diisi',
    'string.empty': 'Pesan tidak boleh kosong',
    'string.max': 'Pesan maksimal 500 karakter',
  }),
  history: Joi.array()
    .max(10)
    .items(
      Joi.object({
        role: Joi.string().valid('user', 'assistant').required(),
        content: Joi.string().min(1).max(2000).required(),
      }),
    )
    .default([]),
})

const historyQuerySchema = Joi.object({
  type: Joi.string().valid('chatbot', 'sentiment').optional(),
  limit: Joi.number().integer().min(1).max(100).default(20),
})

export function createAiRouter(db, aiClient, requireAuth) {
  const router = Router()
  const onlyOwner = requireRole('owner')

  router.get('/sentiment/reviews', requireAuth, onlyOwner, async (req, res, next) => {
    try {
      const result = await aiClient.getSentimentReviews(req.user.username)
      return res.json(result)
    } catch (err) {
      return next(err)
    }
  })

  router.post('/sentiment/predict', requireAuth, onlyOwner, validateBody(predictSchema), async (req, res, next) => {
    try {
      const result = await aiClient.predictSentiment(req.body.text, req.user.username)
      return res.json(result)
    } catch (err) {
      return next(err)
    }
  })

  router.post('/chatbot', requireAuth, onlyOwner, validateBody(chatbotSchema), async (req, res, next) => {
    try {
      const result = await aiClient.askChatbot(req.body, req.user.username)
      return res.json(result)
    } catch (err) {
      return next(err)
    }
  })

  router.get('/history', requireAuth, onlyOwner, validateQuery(historyQuerySchema), async (req, res, next) => {
    try {
      const { type, limit } = req.validatedQuery
      let q = db('ai_logs').orderBy('id', 'desc').limit(limit)
      if (type) q = q.where({ type })
      const rows = await q
      const data = rows.map((r) => {
        let parsedInput = r.input
        let parsedOutput = r.output
        try { parsedInput = JSON.parse(r.input) } catch { /* keep raw */ }
        try { parsedOutput = JSON.parse(r.output) } catch { /* keep raw */ }
        return {
          id: Number(r.id),
          type: r.type,
          input: parsedInput,
          output: parsedOutput,
          status: r.status,
          durationMs: Number(r.duration_ms || 0),
          username: r.username,
          createdAt: dbTimeToIsoWib(r.created_at),
        }
      })
      return res.json({ data })
    } catch (err) {
      return next(err)
    }
  })

  return router
}
