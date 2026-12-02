import { db } from './db/client.js';
import { app } from './cli/index.js';

try {
  await app();
} catch (error) {
  if (error.name !== 'ExitPromptError') {
    console.error(error.message);
    process.exitCode = 1;
  }
} finally {
  await db.dispose();
}
