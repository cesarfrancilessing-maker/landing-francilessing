// Levanta mock OIDC + arnés en puertos fijos para correr curl manual (evidencia C3).
// Uso: node tests/serve-e2e.js  → imprime orígenes y queda corriendo (Ctrl+C para parar).
import { startMockOidc } from './mock-oidc.js';
import { startHarness } from './harness.js';

const MOCK_PORT = Number(process.env.MOCK_PORT || 9400);
const APP_PORT = Number(process.env.APP_PORT || 9300);

const mock = await startMockOidc({
  clientId: 'test-client',
  clientSecret: 'test-secret',
  port: MOCK_PORT,
});

const harness = await startHarness({
  port: APP_PORT,
  env: {
    SESSION_SECRET: 'e2e-local-dummy-no-usar-en-prod',
    AGENTID_CLIENT_ID: mock.clientId,
    AGENTID_CLIENT_SECRET: mock.clientSecret,
    AGENTID_ISSUER: mock.issuer,
  },
});

console.log(`MOCK_OIDC=${mock.issuer}`);
console.log(`APP=${harness.origin}`);
console.log('Listo. Ctrl+C para terminar.');

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    await harness.stop();
    await mock.stop();
    process.exit(0);
  });
}
