/** Local / long-running entry point: `npm run dev` or `npm start`. */
import { createApp } from './app';
import { env } from './lib/env';

const app = createApp();

app.listen(env.PORT, () => {
  console.log(`Imara Pay API listening on http://localhost:${env.PORT}`);
});
