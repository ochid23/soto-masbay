import { AppError } from '../utils/errors.js'

export function validateBody(schema) {
  return (req, _res, next) => {
    const { error, value } = schema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    })
    if (error) {
      const details = error.details.map((d) => d.message)
      return next(new AppError(400, 'VALIDATION_ERROR', details[0] || 'Input tidak valid', details))
    }
    req.body = value
    return next()
  }
}

export function validateQuery(schema) {
  return (req, _res, next) => {
    const { error, value } = schema.validate(req.query, {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    })
    if (error) {
      const details = error.details.map((d) => d.message)
      return next(new AppError(400, 'VALIDATION_ERROR', details[0] || 'Parameter query tidak valid', details))
    }
    req.validatedQuery = value
    return next()
  }
}
