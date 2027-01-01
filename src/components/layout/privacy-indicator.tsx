import { ShieldCheck } from 'lucide-react'

export function PrivacyIndicator() {
  return (
    <div className="flex gap-2.5 border-t border-sidebar-border px-2.5 pt-4 pb-2">
      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-sidebar-primary" aria-hidden />
      <p className="text-[0.8125rem] leading-snug">
        <span className="block font-medium text-foreground">You are in control</span>
        Nothing is deleted until you confirm it. Your computer's files are never uploaded.
      </p>
    </div>
  )
}
