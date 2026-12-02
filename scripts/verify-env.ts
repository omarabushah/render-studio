/**
 * CLI entry for environment verification.
 * Prefer: npm run verify:env  (loads .env.local via dotenv-cli)
 */
import { runEnvVerification } from '../src/lib/verify-env';

runEnvVerification()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
