import * as weatherService from '../../workers/fetch-service.js';
import * as presenter from '../presenters/weather.presenter.js';
import db from '../../db/index.js';

export async function getCurrent(req, res, next) {
  try {
    const { lat, lon } = req.query;
    console.log('lat ===================', lat);
    console.log('lon ===================', lon);
    const [rows] = await db.query(
      'SELECT id FROM zones WHERE ST_Contains(polygon, ST_SRID(POINT(?, ?), 4326)) LIMIT 1',
      [Number(lon), Number(lat)]
    );
    console.log('rows ===================', rows);
    if (rows.length === 0) {
      return res.status(400).json({ error: 'Point outside service area' });
    }
    const zoneId = rows[0].id;
    // const zoneId = 1;

    const [wr] = await db.query(
      'SELECT fetched_at, valid_until, payload FROM zone_weather WHERE zone_id=? ORDER BY fetched_at DESC LIMIT 1',
      [zoneId]
    );
    if (wr.length === 0) {
      return res.status(503).json({ error: 'Data not ready, try later' });
    }
    console.log('wr ===================', wr);
    const row = wr[0];
    const payload = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
    console.log('payload ===================', payload);
    return res.json(presenter.presentCurrent(zoneId, row.fetched_at, row.valid_until, payload));
  } catch (err) {
    next(err);
  }
}

export async function getForecast(req, res, next) {
  try {
    const { lat, lon, days } = req.query;
    const [rows] = await db.query(
      'SELECT id FROM zones WHERE ST_Contains(polygon, ST_SRID(POINT(?, ?), 4326)) LIMIT 1',
      [Number(lon), Number(lat)]
    );
    if (rows.length === 0) {
      return res.status(400).json({ error: 'Point outside service area' });
    }
    const zoneId = rows[0].id;
    const [wr] = await db.query(
      'SELECT fetched_at, valid_until, payload FROM zone_weather WHERE zone_id=? ORDER BY fetched_at DESC LIMIT 1',
      [zoneId]
    );
    if (wr.length === 0) {
      return res.status(503).json({ error: 'Data not ready, try later' });
    }
    const row = wr[0];
    const payload = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
    return res.json(presenter.presentForecast(zoneId, row.fetched_at, row.valid_until, payload, Number(days || 5)));
  } catch (err) {
    next(err);
  }
}

export async function fetchNow(req, res, next) {
  try {
    console.log('inside ===================fetchNow');
    const { limit } = req.body || {};
    const result = await weatherService.fetchAllZones({ limit: limit || null });
    return res.json({ queued: result.queued, success: result.success, failed: result.failed });
  } catch (err) {
    next(err);
  }
}


