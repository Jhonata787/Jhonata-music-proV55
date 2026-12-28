import { writeFileSync } from 'node:fs';

const cfg = {
  jamendoClientId: process.env.JAMENDO_CLIENT_ID || 'c89dc6f0',
  audiusApiKey: process.env.AUDIUS_API_KEY || ''
};
writeFileSync(new URL('../config.js', import.meta.url), `window.JM_CONFIG = ${JSON.stringify(cfg, null, 2)};\n`);
console.log('config.js gerado. Jamendo:', cfg.jamendoClientId ? 'ativo' : 'sem chave');
