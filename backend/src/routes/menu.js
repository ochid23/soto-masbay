import { Router } from 'express'
import Joi from 'joi'
import { validateBody } from '../middleware/validate.js'
import { AppError } from '../utils/errors.js'
import { serializeMenu } from '../services/orderSerializer.js'

const patchMenuSchema = Joi.object({
  isAvailable: Joi.boolean().required().messages({
    'any.required': 'isAvailable wajib diisi',
    'boolean.base': 'isAvailable harus berupa boolean (true/false)',
  }),
})

export function createMenuRouter(db, requireAuth) {
  const router = Router()

  router.get('/', async (_req, res, next) => {
    try {
      const rows = await db('menu_items').orderBy('id', 'asc')
      res.json({ data: rows.map(serializeMenu) })
    } catch (err) {
      next(err)
    }
  })

  router.patch('/:id', requireAuth, validateBody(patchMenuSchema), async (req, res, next) => {
    try {
      const id = Number.parseInt(req.params.id, 10)
      if (!Number.isInteger(id) || id < 1) {
        return next(new AppError(400, 'VALIDATION_ERROR', 'ID menu tidak valid'))
      }
      const existing = await db('menu_items').where({ id }).first()
      if (!existing) {
        return next(new AppError(404, 'NOT_FOUND', 'Menu tidak ditemukan'))
      }
      await db('menu_items').where({ id }).update({ is_available: req.body.isAvailable })
      const updated = await db('menu_items').where({ id }).first()
      return res.json({ data: serializeMenu(updated) })
    } catch (err) {
      return next(err)
    }
  })

  return router
}
