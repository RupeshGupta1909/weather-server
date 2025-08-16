import axios from 'axios';
import pLimit from 'p-limit';
import db from '../db/index.js';

const CONCURRENCY = Number(process.env.CONCURRENCY || 8);

export async function fetchAllZones({ limit = null } = {}) {
  // Note: MySQL POINT uses (X = longitude, Y = latitude). We select as lat, lon explicitly to avoid swapping.
  const [zones] = await db.query('SELECT id, ST_Y(centroid) AS lat, ST_X(centroid) AS lon FROM zones ORDER BY id');
  console.log('zones ===================', zones);
  const subset = typeof limit === 'number' ? zones.slice(0, limit) : zones;
  const limiter = pLimit(CONCURRENCY);
  let success = 0;
  let failed = 0;
  console.log('subset ===================', subset);
  console.log('limiter ===================', limiter);
  console.log('success ===================', success);
  console.log('failed ===================', failed);

  // Before fetching, keep only last 2 rows per zone to avoid unbounded growth
  await pruneOldWeatherRows();
  try {
    await Promise.all(
      subset.map((z) =>
        limiter(async () => {
          try {
            // const allowed = await reserveQuota();
            // if (!allowed) {
            //   throw new Error('Daily provider quota reached');
            // }
            const data = await fetchFromOpenWeather({ lat: z.lat, lon: z.lon });
            await saveZoneWeather(z.id, data);
            success += 1;
          } catch (err) {
            console.log('error ===================', err);
            failed += 1;
          }
        })
      )
    );
  
    return { queued: subset.length, success, failed };
  } catch (err) {
    console.error('Error fetching zones:', err);
    return { queued: subset.length, success: 0, failed: subset.length };
  }
}

export async function fetchFromOpenWeather({ lat, lon }) {
  const { data } = await axios.get('https://api.openweathermap.org/data/2.5/weather', {
    params: {
      lat,
      lon,
      // exclude: 'minutely,hourly',
      // units: 'metric',
      appid: process.env.OPENWEATHER_API_KEY,
    },
    timeout: 15000,
  });
  console.log('data========', data);
  return data;
}

export async function saveZoneWeather(zoneId, payload) {
  const now = new Date();
  const intervalHours = Number(process.env.FETCH_INTERVAL_HOURS || 3);
  const validUntil = new Date(now.getTime() + intervalHours * 60 * 60 * 1000);
  await db.query(
    'INSERT INTO zone_weather (zone_id, fetched_at, valid_until, payload) VALUES (?, ?, ?, ?)',
    [zoneId, now, validUntil, JSON.stringify(payload)]
  );
}

const MAX_CALLS_PER_DAY = Number(process.env.MAX_CALLS_PER_DAY || 2000);

async function reserveQuota() {
  console.log('reserveQuota ===================');
  const [result] = await db.query(
    `INSERT INTO provider_quota (day, calls_made)
     VALUES (CURRENT_DATE(), 1)
     ON DUPLICATE KEY UPDATE calls_made = IF(calls_made < ?, calls_made + 1, calls_made)`,
    [MAX_CALLS_PER_DAY]
  );
  // For INSERT, affectedRows=1; for UPDATE when incremented, affectedRows=2, changedRows=1; when not incremented, changedRows=0
  const info = result;
  const changed = (info.changedRows ?? 0) > 0 || info.affectedRows === 1;
  return changed;
}

async function pruneOldWeatherRows() {
  // MySQL 8+: delete older rows keeping top 2 per zone
  await db.query(`
    DELETE zw FROM zone_weather zw
    JOIN (
      SELECT zone_id, fetched_at, ROW_NUMBER() OVER (PARTITION BY zone_id ORDER BY fetched_at DESC) AS rn
      FROM zone_weather
    ) t ON t.zone_id = zw.zone_id AND t.fetched_at = zw.fetched_at
    WHERE t.rn > 2
  `);
}


