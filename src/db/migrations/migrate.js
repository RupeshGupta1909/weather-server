import 'dotenv/config';
import db from '../index.js';

async function migrate() {
  const conn = await db.getConnection();
  try {
    await conn.query('CREATE DATABASE IF NOT EXISTS `'+(process.env.DB_NAME||'weather_service')+'`');
    await conn.query('USE `'+(process.env.DB_NAME||'weather_service')+'`');

    await conn.query(`
      CREATE TABLE IF NOT EXISTS zones (
        id BIGINT PRIMARY KEY AUTO_INCREMENT,
        name VARCHAR(100),
        polygon POLYGON SRID 4326 NOT NULL,
        centroid POINT SRID 4326 NOT NULL,
        SPATIAL INDEX idx_zones_polygon (polygon)
      ) ENGINE=InnoDB;
    `);

    // Ensure unique zone names to prevent duplicates on reseed
    try {
      await conn.query('ALTER TABLE zones ADD UNIQUE KEY uniq_zones_name (name)');
    } catch (e) {
      // ignore if exists
    }

    await conn.query(`
      CREATE TABLE IF NOT EXISTS zone_weather (
        zone_id BIGINT NOT NULL,
        fetched_at DATETIME(6) NOT NULL,
        valid_until DATETIME(6) NOT NULL,
        payload JSON NOT NULL,
        provider VARCHAR(32) NOT NULL DEFAULT 'openweather',
        PRIMARY KEY (zone_id, fetched_at),
        INDEX idx_zone_weather_latest (zone_id, fetched_at),
        CONSTRAINT fk_zone_weather_zone FOREIGN KEY (zone_id) REFERENCES zones(id) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS provider_quota (
        day DATE PRIMARY KEY,
        calls_made INT NOT NULL DEFAULT 0
      ) ENGINE=InnoDB;
    `);

    console.log('Migration complete.');
  } finally {
    conn.release();
  }
}

migrate().catch((err) => {
  console.error(err);
  process.exit(1);
});


