import 'dotenv/config';
import { fetchAllZones } from '../workers/fetch-service.js';

(async () => {
  const res = await fetchAllZones();
  console.log('Manual fetch complete', res);
})();


