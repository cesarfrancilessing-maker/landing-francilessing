// Levanta SOLO el mock OIDC en puerto fijo (para combinar con `vercel dev`).
import { startMockOidc } from './mock-oidc.js';
const mock = await startMockOidc({ clientId: 'test-client', clientSecret: 'test-secret', port: Number(process.env.MOCK_PORT || 9400) });
console.log(`MOCK_OIDC=${mock.issuer}`);
process.on('SIGTERM', async () => { await mock.stop(); process.exit(0); });
process.on('SIGINT', async () => { await mock.stop(); process.exit(0); });
