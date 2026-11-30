// Demo sign-in: one fixed credential for the hosted demo (30 Nov 2026, per user). Only this
// email + password signs in, in dev and production builds alike, so the hosted demo opens.
// The password is never stored, logged or echoed. Replace `signInRequest` with the real
// backend call when auth lands; nothing else depends on it.

export type SignInResult = { ok: true; email: string } | { ok: false; reason: 'invalid' | 'unavailable' }

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const DEMO_EMAIL = 'digibull@gmail.com'
const DEMO_PASSWORD = 'digibull123'

export async function signInRequest(email: string, password: string): Promise<SignInResult> {
  await new Promise(r => setTimeout(r, 700))
  return email.trim().toLowerCase() === DEMO_EMAIL && password === DEMO_PASSWORD
    ? { ok: true, email: DEMO_EMAIL }
    : { ok: false, reason: 'invalid' }
}
