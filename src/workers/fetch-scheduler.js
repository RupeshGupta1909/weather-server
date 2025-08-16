import { fetchAllZones } from './fetch-service.js';

export async function runScheduledFetch() {
  try {
    const res = await fetchAllZones();
    console.log('Scheduled fetch done', res);
  } catch (err) {
    console.error('Scheduled fetch failed', err);
  }
}


