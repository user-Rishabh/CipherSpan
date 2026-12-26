import { useState } from 'react'

import { QUESTIONS, TOPICS } from '@/components/help/help-content'
import { Illustration } from '@/components/help/illustrations'
import { WelcomeGuide } from '@/components/help/welcome-guide'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export function HelpPage() {
  const [isGuideOpen, setIsGuideOpen] = useState(false)

  return (
    <>
      <PageHeader
        title="Help"
        description="How CipherSpan works, in short."
        action={
          <Button variant="outline" onClick={() => setIsGuideOpen(true)}>
            Show Introduction
          </Button>
        }
      />
      <div className="mt-8 max-w-4xl space-y-10">
        <Card>
          <ul className="divide-y">
            {TOPICS.map(({ id, step, title, points }) => (
              <li
                key={id}
                id={id}
                className={cn(
                  'grid scroll-mt-20 gap-x-8 gap-y-4 p-5 sm:p-6',
                  step && 'md:grid-cols-[minmax(0,1fr)_13rem]',
                )}
              >
                <div>
                  <h2 className="font-semibold">{title}</h2>
                  <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm leading-relaxed text-muted-foreground">
                    {points.map((point) => (
                      <li key={point}>{point}</li>
                    ))}
                  </ul>
                </div>
                {step && (
                  <div className="self-center max-md:hidden">
                    <Illustration step={step} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
        <section aria-labelledby="questions-heading">
          <h2 id="questions-heading" className="font-semibold">
            Common questions
          </h2>
          <Card className="mt-3 divide-y overflow-hidden">
            {QUESTIONS.map(({ question, answer }) => (
              <details key={question}>
                <summary className="cursor-pointer px-5 py-4 text-sm font-medium outline-none hover:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:ring-inset">
                  {question}
                </summary>
                <p className="max-w-prose px-5 pb-5 text-sm leading-relaxed text-muted-foreground">
                  {answer}
                </p>
              </details>
            ))}
          </Card>
        </section>
      </div>
      <WelcomeGuide
        key={String(isGuideOpen)}
        open={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
      />
    </>
  )
}
