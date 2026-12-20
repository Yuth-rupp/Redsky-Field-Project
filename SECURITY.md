# Security Policy

## Reporting a Vulnerability

Please report suspected security issues privately to the repository maintainers via GitHub Security Advisories rather than opening a public issue.

## Security Posture

- **Secrets:** `GEMINI_API_KEY` is read strictly server-side inside `server.ts` and is never bundled into `dist/`.
- **HTTP Hardening:** `server.ts` enables `helmet` security headers, caps JSON payloads at `1 MB`, validates `/api/copilot` requests with `zod`, and applies sliding-window rate limiting (`30 req/min` per IP).
- **Prompt-Injection Hygiene:** User queries to `/api/copilot` are delimited inside `<untrusted_user_query>` tags and never promoted to system instructions.
- **Dependencies:** `unzipper` is overridden to `^0.12.5` to remediate GHSA-2756-j7rr-9464 (Zip Slip). Run `npm audit --audit-level=high` in CI.
- **Client Rendering:** No `dangerouslySetInnerHTML` is used with untrusted user input.
- **Offline Data:** Stage 8 weigh-ins and overrides stay locally in IndexedDB/localStorage unless optional Firebase credentials are explicitly configured.
