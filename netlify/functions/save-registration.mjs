import { getStore } from '@netlify/blobs';
import { cleanRegistration } from '../lib/queue.mjs';

/** POST /api/save-registration: keeps a registration Vme admin could not take. */
export default async function saveRegistration(request) {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const text = await request.text();
  if (text.length > 4000) return new Response(null, { status: 413 });
  let body = null;
  try { body = JSON.parse(text); } catch { /* rejected below */ }
  const registration = cleanRegistration(body);
  if (!registration) return Response.json({ saved: false }, { status: 400 });
  await getStore('pending-registrations').setJSON(registration.submissionId, {
    ...registration,
    submittedAt: new Date().toISOString(),
  });
  console.log('Registration queued for Vme admin');
  return Response.json({ saved: true }, { status: 201 });
}

export const config = {
  path: '/api/save-registration',
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
