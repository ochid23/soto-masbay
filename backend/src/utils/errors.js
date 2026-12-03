export class AppError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: 'NOT_FOUND',
    message: 'Alamat tidak ditemukan',
  })
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    const body = { error: err.code, message: err.message }
    if (err.details) body.details = err.details
    return res.status(err.status).json(body)
  }

  // JSON body tidak valid dari express.json()
  if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Format JSON tidak valid',
    })
  }

  console.error('[SERVER_ERROR]', err)
  return res.status(500).json({
    error: 'SERVER_ERROR',
    message: 'Terjadi kesalahan di server',
  })
}
