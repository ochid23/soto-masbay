import { cn } from '../../lib/utils'

const variants = {
  default: 'bg-brand-orange-soft text-brand-orange border-brand-orange/20',
  yellow: 'bg-brand-yellow text-brand-ink border-brand-yellow',
  green: 'bg-brand-green-soft text-brand-green border-brand-green/25',
  orange: 'bg-brand-orange text-white border-brand-orange',
  destructive: 'bg-red-100 text-red-700 border-red-200',
  amber: 'bg-amber-100 text-amber-800 border-amber-300',
  muted: 'bg-stone-100 text-stone-600 border-stone-200',
  outline: 'bg-white text-brand-ink border-brand-border',
}

export function Badge({ className, variant = 'default', ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold whitespace-nowrap',
        variants[variant] || variants.default,
        className,
      )}
      {...props}
    />
  )
}
