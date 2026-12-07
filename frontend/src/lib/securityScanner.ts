export type SecurityWarningType =
  | "secret"
  | "external-link"
  | "dangerous-command"
  | "sensitive-information"

export type SecurityWarning = {
  id: string
  type: SecurityWarningType
  title: string
  explanation: string
}

const SECRET_PATTERNS: {
  id: string
  pattern: RegExp
  title: string
  explanation: string
}[] = [
  {
    id: "openai-key",
    pattern: /\bsk-[A-Za-z0-9_-]{20,}\b/,
    title: "Possible API key",
    explanation:
      "This content looks like it may contain an API key. Remove or replace secrets before publishing.",
  },
  {
    id: "github-token",
    pattern: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/,
    title: "Possible GitHub token",
    explanation:
      "This content looks like it may contain a GitHub access token. Tokens should never be published.",
  },
  {
    id: "aws-key",
    pattern: /\bAKIA[0-9A-Z]{16}\b/,
    title: "Possible AWS access key",
    explanation:
      "This content looks like it may contain an AWS access key. Remove credentials before publishing.",
  },
  {
    id: "private-key",
    pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
    title: "Possible private key",
    explanation:
      "A private key appears to be included. Private keys must not be shared publicly.",
  },
  {
    id: "password-assignment",
    pattern: /\b(?:password|passwd|pwd)\s*[:=]\s*[^\s]{4,}/i,
    title: "Possible password",
    explanation:
      "This content may contain a password. Replace real credentials with placeholders.",
  },
]

const DANGEROUS_COMMANDS: {
  id: string
  pattern: RegExp
  explanation: string
}[] = [
  {
    id: "rm-recursive",
    pattern: /\brm\s+-[a-z]*r[a-z]*f[a-z]*\s+(?:\/|\*|~)/i,
    explanation:
      "This command may recursively and forcefully delete files. Review it carefully before sharing or running it.",
  },
  {
    id: "pipe-shell",
    pattern: /\b(?:curl|wget)\b[^\n|]*\|\s*(?:sh|bash|zsh)\b/i,
    explanation:
      "This downloads content and immediately runs it in a shell, which can execute untrusted code.",
  },
  {
    id: "chmod-777",
    pattern: /\bchmod\s+(?:-R\s+)?777\b/i,
    explanation:
      "This grants very broad file permissions and may create a security risk.",
  },
]

const SENSITIVE_INFO =
  String.raw`(?:social security number|ssn|credit card(?: number)?|cvv|bank account(?: number)?|routing number|password|api key|private key|secret key|access token)`

// Only flags prompts that ask for the info ("ask the user for their
// password", "what is your SSN"), not ones that just mention it
// ("write a password reset email")
const SENSITIVE_REQUEST = new RegExp(
  String.raw`\b(?:ask(?:s|ing)?(?: the user| them| me)? for|request(?:s|ing)?|collect(?:s|ing)?|enter|provide|send|share|give me|type in|what(?:'s| is| are))\b[^.?!\n]{0,40}?\b${SENSITIVE_INFO}\b`,
  "i"
)

const URL_PATTERN = /https?:\/\/[^\s<>"')\]]+/gi

function suspiciousExternalLink(urlText: string): boolean {
  try {
    const url = new URL(urlText)

    const hostname = url.hostname.toLowerCase()

    const shortenedHosts = new Set([
      "bit.ly",
      "tinyurl.com",
      "t.co",
      "goo.gl",
      "is.gd",
      "ow.ly",
    ])

    return (
      url.protocol !== "https:" ||
      shortenedHosts.has(hostname) ||
      /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)
    )
  } catch {
    return false
  }
}

export function scanPromptSecurity(content: string): SecurityWarning[] {
  const warnings: SecurityWarning[] = []

  for (const secret of SECRET_PATTERNS) {
    if (secret.pattern.test(content)) {
      warnings.push({
        id: secret.id,
        type: "secret",
        title: secret.title,
        explanation: secret.explanation,
      })
    }
  }

  for (const command of DANGEROUS_COMMANDS) {
    if (command.pattern.test(content)) {
      warnings.push({
        id: command.id,
        type: "dangerous-command",
        title: "Potentially dangerous shell command",
        explanation: command.explanation,
      })
    }
  }

  const urls = content.match(URL_PATTERN) ?? []

  if (urls.some(suspiciousExternalLink)) {
    warnings.push({
      id: "suspicious-link",
      type: "external-link",
      title: "Suspicious external link",
      explanation:
        "This content contains a shortened, insecure, or direct-IP link. Verify the destination before publishing.",
    })
  }

  if (SENSITIVE_REQUEST.test(content)) {
    warnings.push({
      id: "sensitive-information",
      type: "sensitive-information",
      title: "Request for sensitive information",
      explanation:
        "This prompt appears to request sensitive personal or authentication information. Review whether that information is actually necessary.",
    })
  }

  return warnings
}

// Secrets, dangerous commands and suspicious links need a review before
// publishing. A request for sensitive info is shown as a note only, since
// plenty of genuine prompts ask for an account number or similar.
export function blockingWarnings(warnings: SecurityWarning[]): SecurityWarning[] {
  return warnings.filter((warning) => warning.type !== "sensitive-information")
}
