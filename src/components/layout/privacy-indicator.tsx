import { ShieldCheck } from 'lucide-react'

export function PrivacyIndicator() {
  return (
    <div className="flex gap-2.5 rounded-lg border border-white/[0.08] bg-white/[0.035] p-3">
      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-sidebar-primary" aria-hidden />
      <p className="text-[0.75rem] leading-relaxed text-sidebar-foreground">
        <span className="block font-medium text-white">You are in control</span>
        Nothing is deleted until you confirm it. Your computer&apos;s files are never uploaded.
      </p>
    </div>
  )
}
