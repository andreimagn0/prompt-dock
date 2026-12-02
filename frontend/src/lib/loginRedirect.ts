export function loginHref(path: string): string {
  return path === "/" ? "/login" : `/login?next=${encodeURIComponent(path)}`
}

export function currentLoginHref(): string {
  return loginHref(window.location.pathname + window.location.search)
}

export function safeNext(search: string): string {
  const next = new URLSearchParams(search).get("next")
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return "/"
  }
  return next
}
