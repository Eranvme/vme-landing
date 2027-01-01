import { getStore } from '@netlify/blobs';
import { replay } from '../lib/queue.mjs';

/** Every 15 minutes: deliver waiting registrations to Vme admin. */
export default async function replayRegistrations() {
  const result = await replay({
    pending: getStore({ name: 'pending-registrations', consistency: 'strong' }),
    rejected: getStore('rejected-registrations'),
  });
  if (result.delivered || result.rejected || result.waiting) console.log('Registration queue', JSON.stringify(result));
}

export const config = { schedule: '*/15 * * * *' };
