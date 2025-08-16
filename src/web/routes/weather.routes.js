import { Router } from 'express';
import * as weatherController from '../controllers/weather.controller.js';
import { validateCurrentQuery, validateTriggerBody, validateForecastQuery } from '../validators/weather.validators.js';

export const router = Router();

router.get('/current', validateCurrentQuery, weatherController.getCurrent);
router.get('/forecast', validateForecastQuery, weatherController.getForecast);
router.post('/fetch-now', validateTriggerBody, weatherController.fetchNow);


