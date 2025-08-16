export function presentCurrent(zoneId, fetchedAt, validUntil, payload) {
  return {
    zoneId,
    asOf: fetchedAt,
    validUntil,
    // current: payload.current,
    payload,
  };
}

export function presentForecast(zoneId, fetchedAt, validUntil, payload, days) {
  const sliced = Array.isArray(payload.daily) ? payload.daily.slice(0, days) : [];
  return {
    zoneId,
    asOf: fetchedAt,
    validUntil,
    days,
    daily: sliced,
  };
}


