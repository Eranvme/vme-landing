/**
 * Registrations Vme admin could not take (down, or too slow). The page hands
 * them to save-registration, replay-registrations delivers them later, and a
 * delivered one is deleted from here.
 */
export const REGISTER_URL = 'https://profile.vme-value.com/api/meetings/register';
const FIELDS = ['firstName', 'lastName', 'email', 'phone', 'birthDate', 'ageConfirmed', 'marketingConsent', 'source', 'submissionId'];

/** The known fields only, or null when this cannot be a real form. */
export function cleanRegistration(body) {
  if (!body || typeof body !== 'object' || body.botField) return null;
  const clean = {};
  for (const field of FIELDS) {
    const value = body[field];
    clean[field] = typeof value === 'boolean' ? value : String(value ?? '').trim().slice(0, 254);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.email) || !clean.firstName || clean.ageConfirmed !== true) return null;
  if (!/^[A-Za-z0-9-]{8,64}$/.test(clean.submissionId)) return null;
  return clean;
}

/**
 * Delivers what is waiting. Anything admin refuses as invalid moves to
 * `rejected` for a person to look at; every other failure stays for next time.
 */
export async function replay({ pending, rejected, send = fetch, budgetMs = 20_000, now = Date.now }) {
  const started = now();
  const result = { delivered: 0, rejected: 0, waiting: 0 };
  const { blobs } = await pending.list();
  for (const { key } of blobs) {
    if (now() - started > budgetMs) { result.waiting += 1; continue; }
    try {
      const registration = await pending.get(key, { type: 'json' });
      if (!registration) continue;
      const response = await send(REGISTER_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(registration),
        signal: AbortSignal.timeout(8000),
      });
      if (response.ok) {
        await pending.delete(key);
        result.delivered += 1;
      } else if (response.status === 400) {
        await rejected.setJSON(key, registration);
        await pending.delete(key);
        result.rejected += 1;
      } else {
        result.waiting += 1;
      }
    } catch {
      result.waiting += 1;
    }
  }
  return result;
}
