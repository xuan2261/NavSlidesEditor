import { cn } from '../../lib/utils'

export default function RibbonSection({ label, popupId, children, className }) {
  return (
    <div
      data-ribbon-section
      data-ribbon-section-id={popupId || undefined}
      className={cn('flex flex-col justify-between px-3 py-1.5 shrink-0', className)}
    >
      <div className="flex items-center justify-center gap-1 flex-1">{children}</div>
      {label && (
        <span
          data-ribbon-section-label
          className="text-[10px] text-text-muted leading-none select-none text-center"
        >
          {label}
        </span>
      )}
    </div>
  )
}
