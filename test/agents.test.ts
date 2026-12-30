import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { parseTestPayload, verifyPing, verifyPingDetailed } from '../src/agents.js';

const pingKey = 'whsec_dGVzdC1rZXk=';
const now = 1_800_000_000_000;

function signedHeaders(body: string, timestamp = String(now / 1000), key = 'test-key'): Headers {
  const id = 'ping-test-1';
  const signature = createHmac('sha256', key).update(`${id}.${timestamp}.${body}`).digest('base64');
  return new Headers({
    'webhook-id': id,
    'webhook-timestamp': timestamp,
    'webhook-signature': `v1,${signature}`,
  });
}

describe('test writer model output', () => {
  it('accepts a JSON payload wrapped in a markdown code fence', () => {
    const result = parseTestPayload('```json\\n{"path":"test/bug.test.ts","test":"expect(true).toBe(false)","red":"fails on the base"}\\n```');
    expect(result.path).toBe('test/bug.test.ts');
    expect(result.red).toBe('fails on the base');
  });

  it('normalizes a leading ./ in an allowed test path', () => {
    const result = parseTestPayload('{"path":"./test/bug.test.ts","test":"expect(true).toBe(false)","red":"fails on the base"}');
    expect(result.path).toBe('test/bug.test.ts');
  });

  it('rejects output without the required test fields', () => {
    expect(() => parseTestPayload('{"path":"test/bug.test.ts","test":"x"}')).toThrow('no red explanation');
  });
});

describe('course ping verification', () => {
  it('verifies the signature against the exact raw body', () => {
    const body = '{"kind":"pulse"}';
    expect(verifyPing(body, signedHeaders(body), pingKey, now)).toBe(true);
    expect(verifyPing(`${body} `, signedHeaders(body), pingKey, now)).toBe(false);
  });

  it('rejects stale or malformed timestamps', () => {
    const body = '{"kind":"pulse"}';
    expect(verifyPing(body, signedHeaders(body, String(now / 1000 - 301)), pingKey, now)).toBe(false);
    expect(verifyPing(body, signedHeaders(body, 'yesterday'), pingKey, now)).toBe(false);
  });

  it('rejects requests without a valid signature', () => {
    expect(verifyPing('{}', new Headers(), pingKey, now)).toBe(false);
  });

  it('reports safe verification failure categories without exposing secrets', () => {
    const body = '{}';
    expect(verifyPingDetailed(body, new Headers(), pingKey, now)).toBe('missing_headers');
    expect(verifyPingDetailed(body, signedHeaders(body, String(now / 1000 - 301)), pingKey, now)).toBe('stale_timestamp');
    expect(verifyPingDetailed(body, signedHeaders(body, String(now / 1000), 'wrong-key'), pingKey, now)).toBe('signature_mismatch');
  });
});

describe('ping endpoint', () => {
  const config = {
    adapter: 'shim', installed: '2026-10-29T14:06:00+01:00', beatEverySeconds: 60, runsDir: 'runs',
    ownerCode: 'owner-test', pingKey,
  };

  it('publishes the owner and the two agent permissions', async () => {
    const response = await createApp(config).request('/.well-known/mega-pulse.json');
    expect(await response.json()).toEqual({
      owner: 'owner-test',
      agents: {
        pulse: { wakes: 'pulse', may: ['answer'] },
        'test-writer': { wakes: 'test', may: ['test'] },
      },
    });
  });

  it('rejects an unsigned ping', async () => {
    const response = await createApp(config).request('/ping', { method: 'POST', body: '{"kind":"pulse"}' });
    expect(response.status).toBe(401);
  });
});
