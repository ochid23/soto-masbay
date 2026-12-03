import { Slot } from '@radix-ui/react-slot'
import { cn } from '../../lib/utils'

const variants = {
  default: 'bg-brand-orange text-white hover:bg-brand-orange-dark shadow-xs',
  secondary: 'bg-brand-green text-white hover:bg-brand-green-dark shadow-xs',
  yellow: 'bg-brand-yellow text-brand-ink hover:brightness-95 shadow-xs',
  outline:
    'border-2 border-brand-orange bg-white text-brand-orange hover:bg-brand-orange-soft/50',
  outlineMuted:
    'border border-brand-border bg-white text-brand-ink hover:bg-brand-cream/70',
  ghost: 'text-brand-ink hover:bg-brand-cream',
  destructive: 'bg-red-600 text-white hover:bg-red-700 shadow-xs',
}

const sizes = {
  sm: 'h-8 px-3 text-xs rounded-lg',
  default: 'h-11 px-4 text-sm rounded-xl',
  lg: 'h-12 px-5 text-base rounded-xl',
  icon: 'h-9 w-9 rounded-lg',
}

export function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  type = 'button',
  ...props
}) {
  const Comp = asChild ? Slot : 'button'
  return (
    <Comp
      type={asChild ? undefined : type}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-bold transition-colors cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange disabled:pointer-events-none disabled:opacity-50',
        variants[variant] || variants.default,
        sizes[size] || sizes.default,
        className,
      )}
      {...props}
    />
  )
}
