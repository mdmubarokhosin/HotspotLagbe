'use client'

// MFS / payment gateway brand mark.
// Uses the real Bd-MFS-Logo repo artwork when available
// (/assets/img/mfs/*.png), otherwise a clean brand-colored badge.

const SIZES = { sm: 'h-6 min-w-10', md: 'h-9 min-w-14', lg: 'h-11 min-w-20' } as const

export default function PayLogo({
  logo,
  label,
  color,
  size = 'md',
}: {
  logo: string | null
  label: string
  color: string
  size?: keyof typeof SIZES
}) {
  const cls = SIZES[size]
  if (logo) {
    return (
      <span className={`${cls} inline-flex items-center justify-center overflow-hidden rounded-lg border border-stone-200 bg-white px-1.5`}>
        <img src={logo} alt={label + ' logo'} className="max-h-full max-w-full object-contain" />
      </span>
    )
  }
  return (
    <span
      className={`${cls} inline-flex items-center justify-center rounded-lg px-1.5 text-[10px] font-extrabold tracking-tight text-white`}
      style={{ backgroundColor: color }}
    >
      {label}
    </span>
  )
}
