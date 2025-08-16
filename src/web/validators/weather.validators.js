import Joi from 'joi';

const currentQuerySchema = Joi.object({
  lat: Joi.number().min(-90).max(90).required(),
  lon: Joi.number().min(-180).max(180).required(),
});

export function validateCurrentQuery(req, res, next) {
  const { error } = currentQuerySchema.validate(req.query);
  if (error) return res.status(400).json({ error: error.message });
  next();
}

const triggerSchema = Joi.object({
  limit: Joi.number().integer().min(1).max(10000).optional(),
});

export function validateTriggerBody(req, res, next) {
  const { error } = triggerSchema.validate(req.body || {});
  if (error) return res.status(400).json({ error: error.message });
  next();
}

const forecastQuerySchema = Joi.object({
  lat: Joi.number().min(-90).max(90).required(),
  lon: Joi.number().min(-180).max(180).required(),
  days: Joi.number().integer().min(1).max(8).default(5),
});

export function validateForecastQuery(req, res, next) {
  const { error, value } = forecastQuerySchema.validate(req.query);
  if (error) return res.status(400).json({ error: error.message });
  req.query = value;
  next();
}


