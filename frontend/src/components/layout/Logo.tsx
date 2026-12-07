// Two stacked prompt cards: the Prompt-Dock mark.
// The front card is ink, and flips to cream in dark mode so it stays visible.
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect x="9" y="3" width="20" height="22" rx="5" fill="#ffc9b6" transform="rotate(8 19 14)" />
      <rect x="3" y="7" width="20" height="22" rx="5" className="fill-[#22263a] dark:fill-[#eef0f4]" />
      <rect x="8" y="13" width="10" height="2.5" rx="1.25" className="fill-[#fff8f1] dark:fill-[#17181c]" />
      <rect x="8" y="19" width="7" height="2.5" rx="1.25" className="fill-[#fff8f1] dark:fill-[#17181c]" />
    </svg>
  )
}
