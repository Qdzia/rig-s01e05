import { readFileSync } from 'node:fs';

export type RigConfig = {
  adapter: string;
  installed: string;
  beatEverySeconds: number;
  runsDir: string;
  ownerCode?: string;
  pingKey?: string;
  modelApiKey?: string;
  modelBaseUrl?: string;
  modelName?: string;
};

export function loadConfig(path = 'rig.json'): RigConfig {
  const config = JSON.parse(readFileSync(path, 'utf8')) as RigConfig;
  return {
    ...config,
    ownerCode: process.env.OWNER_CODE,
    pingKey: process.env.PING_KEY,
    modelApiKey: process.env.MODEL_API_KEY,
    modelBaseUrl: process.env.MODEL_BASE_URL ?? 'https://openrouter.ai/api/v1',
    modelName: process.env.MODEL_NAME ?? '',
  };
}
