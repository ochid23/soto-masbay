import { Router } from 'express'
import Joi from 'joi'
import { validateBody } from '../middleware/validate.js'
import { requireRole } from '../middleware/auth.js'
import { AppError } from '../utils/errors.js'
import { serializeMenu } from '../services/orderSerializer.js'

const createMenuSchema = Joi.object({
  name: Joi.string().trim().min(2).max(120).required().messages({
    'any.required': 'Nama menu wajib diisi',
    'string.empty': 'Nama menu wajib diisi',
    'string.min': 'Nama menu minimal 2 karakter',
  }),
  category: Joi.string().valid('Makanan', 'Tambahan', 'Minuman').required().messages({
    'any.required': 'Kategori menu wajib dipilih',
    'any.only': 'Kategori harus Makanan, Tambahan, atau Minuman',
  }),
  variant: Joi.string().trim().max(40).allow('', null).default('-'),
  description: Joi.string().trim().max(255).allow('', null).default(''),
  price: Joi.number().integer().min(500).max(1000000).required().messages({
    'any.required': 'Harga menu wajib diisi',
    'number.base': 'Harga harus berupa angka bulat Rupiah',
    'number.min': 'Harga minimal Rp500',
  }),
  isAvailable: Joi.boolean().default(true),
  temperatureOptions: Joi.array()
    .items(Joi.string().valid('panas', 'dingin'))
    .unique()
    .default([]),
})

const patchMenuSchema = Joi.object({
  name: Joi.string().trim().min(2).max(120).optional(),
  category: Joi.string().valid('Makanan', 'Tambahan', 'Minuman').optional(),
  variant: Joi.string().trim().max(40).allow('', null).optional(),
  description: Joi.string().trim().max(255).allow('', null).optional(),
  price: Joi.number().integer().min(500).max(1000000).optional(),
  isAvailable: Joi.boolean().optional(),
  temperatureOptions: Joi.array().items(Joi.string().valid('panas', 'dingin')).unique().optional(),
})
  .min(1)
  .messages({
    'object.min': 'Minimal satu field harus diubah',
  })

export function createMenuRouter(db, requireAuth) {
  const router = Router()
  const onlyOwner = requireRole('owner')

  // GET /api/v1/menu (publik)
  router.get('/', async (_req, res, next) => {
    try {
      const rows = await db('menu_items').orderBy('id', 'asc')
      res.json({ data: rows.map(serializeMenu) })
    } catch (err) {
      next(err)
    }
  })

  // POST /api/v1/menu (khusus owner)
  router.post('/', requireAuth, onlyOwner, validateBody(createMenuSchema), async (req, res, next) => {
    try {
      const { name, category, variant, description, price, isAvailable, temperatureOptions } = req.body
      const maxRow = await db('menu_items').max('id as maxId').first()
      const nextId = Number(maxRow?.maxId || 0) + 1
      const code = `M${String(nextId).padStart(2, '0')}`

      const row = {
        id: nextId,
        code,
        name,
        category,
        variant: variant || '-',
        description: description || '',
        price,
        is_available: isAvailable,
        temperature_options: JSON.stringify(category === 'Minuman' ? temperatureOptions : []),
      }

      await db('menu_items').insert(row)
      const created = await db('menu_items').where({ id: nextId }).first()
      return res.status(201).json({ data: serializeMenu(created) })
    } catch (err) {
      return next(err)
    }
  })

  // PATCH /api/v1/menu/:id (kasir: hanya isAvailable; owner: semua field)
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

      const bodyKeys = Object.keys(req.body)
      const editsMetadata = bodyKeys.some((k) => k !== 'isAvailable')
      if (editsMetadata && req.user.role !== 'owner') {
        return next(
          new AppError(403, 'FORBIDDEN', 'Hanya Owner yang dapat mengubah detail atau harga menu.'),
        )
      }

      const updates = {}
      if (req.body.name !== undefined) updates.name = req.body.name
      if (req.body.category !== undefined) updates.category = req.body.category
      if (req.body.variant !== undefined) updates.variant = req.body.variant || '-'
      if (req.body.description !== undefined) updates.description = req.body.description || ''
      if (req.body.price !== undefined) updates.price = req.body.price
      if (req.body.isAvailable !== undefined) updates.is_available = req.body.isAvailable
      if (req.body.temperatureOptions !== undefined) {
        const finalCat = req.body.category ?? existing.category
        updates.temperature_options = JSON.stringify(
          finalCat === 'Minuman' ? req.body.temperatureOptions : [],
        )
      }

      await db('menu_items').where({ id }).update(updates)
      const updated = await db('menu_items').where({ id }).first()
      return res.json({ data: serializeMenu(updated) })
    } catch (err) {
      return next(err)
    }
  })

  // DELETE /api/v1/menu/:id (khusus owner)
  router.delete('/:id', requireAuth, onlyOwner, async (req, res, next) => {
    try {
      const id = Number.parseInt(req.params.id, 10)
      if (!Number.isInteger(id) || id < 1) {
        return next(new AppError(400, 'VALIDATION_ERROR', 'ID menu tidak valid'))
      }
      const existing = await db('menu_items').where({ id }).first()
      if (!existing) {
        return next(new AppError(404, 'NOT_FOUND', 'Menu tidak ditemukan'))
      }
      await db('menu_items').where({ id }).del()
      return res.json({ data: { deleted: true, id } })
    } catch (err) {
      return next(err)
    }
  })

  return router
}
