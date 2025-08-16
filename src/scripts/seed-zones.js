import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import db from '../db/index.js';
import * as turf from '@turf/turf';

// This script expects a GeoJSON boundary of Mandsaur district at data/mandsaur.geojson
// It will generate a hex grid ~200 cells, clip to boundary, and store polygons+centroids

async function main() {
  const boundaryPath = path.resolve('data/mandsaur.geojson');
  if (!fs.existsSync(boundaryPath)) {
    console.error('Boundary GeoJSON not found at', boundaryPath);
    process.exit(1);
  }
  const boundary = JSON.parse(fs.readFileSync(boundaryPath, 'utf-8'));
  const bbox = turf.bbox(boundary);

  const target = Number(process.env.TARGET_ZONES || 200);
  // Sweep hex sizes in 0.5 km increments, pick the closest to target
  let best = { diff: Infinity, grid: turf.featureCollection([]), size: null };
  for (let s = 0.5; s <= 20; s += 0.5) {
    const candidate = turf.hexGrid(bbox, s, { units: 'kilometers' });
    const clippedFeatures = [];
    for (const cell of candidate.features) {
      const inter = safeIntersect(cell, boundary);
      if (inter) clippedFeatures.push(inter);
    }
    const clipped = turf.featureCollection(clippedFeatures);
    const diff = Math.abs(clipped.features.length - target);
    if (diff < best.diff) {
      best = { diff, grid: clipped, size: s };
    }
  }
  const grid = best.grid;
  console.log(`Hex grid cell size selected: ${best.size} km, cells: ${grid.features.length}`);

  const conn = await db.getConnection();
  try {
    await conn.query('START TRANSACTION');
    // Create base name prefix; if re-run, we UPSERT by unique name
    for (const [idx, poly] of grid.features.entries()) {
      const centroid = turf.centroid(poly);
      const name = `zone_${idx + 1}`;
      const wktPoly = geometryToWkt(poly);
      const wktCentroid = pointToWkt(centroid);
      await conn.query(
        `INSERT INTO zones (name, polygon, centroid)
         VALUES (?, ST_SRID(ST_GeomFromText(?),4326), ST_SRID(ST_GeomFromText(?),4326))
         ON DUPLICATE KEY UPDATE polygon=VALUES(polygon), centroid=VALUES(centroid)`,
        [name, wktPoly, wktCentroid]
      );
    }
    await conn.query('COMMIT');
    console.log('Inserted zones:', grid.features.length);
  } catch (e) {
    await conn.query('ROLLBACK');
    throw e;
  } finally {
    conn.release();
  }
}

function safeIntersect(a, b) {
  try {
    // Turf v6 style
    return turf.intersect(a, b);
  } catch (e1) {
    try {
      // Turf v7 style may accept a FeatureCollection
      return turf.intersect(turf.featureCollection([a, b]));
    } catch (e2) {
      // Fallback: if they intersect, keep the cell as-is
      try {
        if (turf.booleanIntersects(a, b)) return a;
      } catch (_) {}
      return null;
    }
  }
}

function geometryToWkt(feature) {
  const geom = feature.geometry;
  if (geom.type === 'Polygon') {
    const rings = geom.coordinates
      .map((ring) => {
        const closed = ensureClosedRing(ring);
        return `(${closed.map((c) => `${c[0]} ${c[1]}`).join(',')})`;
      })
      .join(',');
    return `POLYGON(${rings})`;
  }
  if (geom.type === 'MultiPolygon') {
    const polys = geom.coordinates
      .map((poly) => `(${poly
        .map((ring) => {
          const closed = ensureClosedRing(ring);
          return `(${closed.map((c) => `${c[0]} ${c[1]}`).join(',')})`;
        })
        .join(',')})`)
      .join(',');
    return `MULTIPOLYGON(${polys})`;
  }
  throw new Error(`Unsupported geometry type for WKT: ${geom.type}`);
}

function pointToWkt(feature) {
  const [x, y] = feature.geometry.coordinates;
  return `POINT(${x} ${y})`;
}

function ensureClosedRing(ring) {
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] === last[0] && first[1] === last[1]) return ring;
  return [...ring, first];
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});


