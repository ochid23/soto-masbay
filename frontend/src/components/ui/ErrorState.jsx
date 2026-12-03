import { AlertCircle, RefreshCw } from 'lucide-react'
import { Button } from './Button'
import { Card, CardContent } from './Card'

export function ErrorState({
  title = 'Gagal memuat data',
  message = 'Terjadi kesalahan saat menghubungi server.',
  onRetry,
  retryLabel = 'Coba lagi',
  className = '',
}) {
  return (
    <Card className={`border-red-200 bg-red-50/70 ${className}`}>
      <CardContent className="flex flex-col items-center gap-3 py-6 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-100 text-red-600">
          <AlertCircle className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-bold text-red-900">{title}</p>
          <p className="text-xs text-red-700 leading-relaxed max-w-md">{message}</p>
        </div>
        {onRetry && (
          <Button variant="outlineMuted" size="sm" onClick={onRetry} className="mt-1">
            <RefreshCw className="h-3.5 w-3.5" />
            {retryLabel}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
