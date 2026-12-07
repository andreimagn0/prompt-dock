import { cn } from "@/lib/utils"
import { splitVariables } from "@/lib/promptVariables"

// Shows a prompt in plain reading text, with each {blank} highlighted so
// people can see what they're meant to fill in.
export function PromptText({ text, className }: { text: string; className?: string }) {
  const parts = splitVariables(text)

  return (
    <p className={cn("text-base leading-relaxed break-words whitespace-pre-wrap", className)}>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span
            key={i}
            data-slot="prompt-variable"
            className="rounded-md bg-[#fff1bf] px-1.5 py-0.5 font-semibold text-[#22263a] dark:bg-[oklch(0.4_0.08_90)] dark:text-[oklch(0.94_0.07_95)]"
          >
            {part}
          </span>
        ) : (
          part
        )
      )}
    </p>
  )
}
