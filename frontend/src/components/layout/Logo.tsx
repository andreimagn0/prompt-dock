import Image from "next/image"

// The Prompt-Dock mark: a prompt bubble with an anchor.
export function Logo({ className }: { className?: string }) {
  return <Image src="/logo-icon.png" alt="" width={28} height={28} className={`rounded-md ${className ?? ""}`} />
}
