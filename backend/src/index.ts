import { app } from './app';
import { runScheduledJob } from './services/scheduled';

export default {
  fetch: app.fetch,
  scheduled: (controller: ScheduledController, env: Env): Promise<void> =>
    runScheduledJob(env, Math.floor(controller.scheduledTime / 1000)),
};
