import { config } from './config';
import { createApp } from './app';
import { migrate } from './migrate';

migrate()
  .then(() => createApp().listen(config.port, () => console.log(`jobboard-api listening on :${config.port}`)))
  .catch((e) => { console.error(e); process.exit(1); });
