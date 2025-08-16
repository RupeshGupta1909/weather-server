import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import cors from 'cors';
import cron from 'node-cron';
import createError from 'http-errors';

import { router as weatherRouter } from './web/routes/weather.routes.js';
import { runScheduledFetch } from './workers/fetch-scheduler.js';

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(morgan('combined'));

app.use('/weather', weatherRouter);

app.get('/health', (req, res) => {
  res.json({ ok: true });
});

app.use((req, res, next) => {
  next(createError(404, 'Not found'));
});

app.use((err, req, res, next) => {
  const status = err.status || 500;
  const body = {
    error: err.message || 'Internal Server Error',
  };
  res.status(status).json(body);
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  // Schedule: every 3 hours on minute 0
  cron.schedule('0 */3 * * *', async () => {
    await runScheduledFetch();
  });
  console.log(`Server listening on port ${port}`);
});


