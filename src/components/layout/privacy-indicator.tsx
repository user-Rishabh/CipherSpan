import { ShieldCheck } from 'lucide-react'

export function PrivacyIndicator() {
  return (
    <div className="flex gap-2.5 border-t border-sidebar-border px-2 pt-4 pb-2">
      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
      <p className="text-[0.8125rem] leading-snug">
        <span className="block font-medium text-foreground">Private by design</span>
        Your files are never uploaded to CipherSpan.
      </p>
    </div>
  )
}
