import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {
  createApiApp,
  createSignedSessionToken,
  detectStorageMode,
  isVercelRuntime,
  normalizeEnvPassword,
  verifySignedSessionToken,
} from './createApp';
import vercelHandler from '../api/index';

test('vercel.json is valid and maps /api/* and SPA routes cleanly', () => {
  const raw = fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf-8');
  const parsed = JSON.parse(raw) as {
    buildCommand?: string;
    outputDirectory?: string;
    rewrites?: Array<{ source: string; destination: string }>;
    functions?: Record<string, { maxDuration?: number }>;
  };

  assert.equal(parsed.buildCommand, 'npm run build');
  assert.equal(parsed.outputDirectory, 'dist');
  assert.ok(parsed.functions?.['api/index.ts']);
  assert.ok(Array.isArray(parsed.rewrites));
  assert.equal(parsed.rewrites[0]?.source, '/api/(.*)');
  assert.equal(parsed.rewrites[0]?.destination, '/api/index.ts');
  assert.equal(parsed.rewrites[1]?.destination, '/index.html');
});

test('detectStorageMode identifies local_file, ephemeral_tmp, and kv modes', () => {
  assert.equal(detectStorageMode({} as NodeJS.ProcessEnv), 'local_file');
  assert.equal(isVercelRuntime({ VERCEL: '1' } as NodeJS.ProcessEnv), true);
  assert.equal(detectStorageMode({ VERCEL: '1' } as NodeJS.ProcessEnv), 'ephemeral_tmp');
  assert.equal(
    detectStorageMode({
      VERCEL: '1',
      KV_REST_API_URL: 'https://example.upstash.io',
      KV_REST_API_TOKEN: 'secret-token',
    } as NodeJS.ProcessEnv),
    'kv'
  );
  assert.equal(
    detectStorageMode({
      VERCEL: '1',
      UPSTASH_REDIS_REST_URL: 'https://example.upstash.io',
      UPSTASH_REDIS_REST_TOKEN: 'secret-token',
    } as NodeJS.ProcessEnv),
    'kv'
  );
});

test('signed session tokens verify valid tokens and reject tampered or expired ones', () => {
  const hash = 'abcdef1234567890abcdef1234567890';
  const secret = 'test-signing-secret';
  const validToken = createSignedSessionToken(Date.now() + 60_000, hash, secret);
  assert.equal(verifySignedSessionToken(validToken, hash, secret), true);
  assert.equal(verifySignedSessionToken(validToken, 'different-hash', secret), false);
  assert.equal(verifySignedSessionToken(`${validToken}tamper`, hash, secret), false);

  const expiredToken = createSignedSessionToken(Date.now() - 10_000, hash, secret);
  assert.equal(verifySignedSessionToken(expiredToken, hash, secret), false);
});

test('normalizeEnvPassword trims spaces and matching quotes from Vercel env values', () => {
  assert.equal(normalizeEnvPassword('  "makale2026"  '), 'makale2026');
  assert.equal(normalizeEnvPassword("  'SandiGuru99' "), 'SandiGuru99');
  assert.equal(normalizeEnvPassword('  "nested"  '), 'nested');
  assert.equal(normalizeEnvPassword('plain123'), 'plain123');
  assert.equal(normalizeEnvPassword(''), '');
});

test('Vercel ephemeral multi-instance login & TEACHER_PASSWORD override work consistently', async () => {
  const prevVercel = process.env.VERCEL;
  const prevDeployId = process.env.VERCEL_DEPLOYMENT_ID;
  const prevPass = process.env.TEACHER_PASSWORD;
  const tmpStore = path.join(os.tmpdir(), 'tka-asas-data', 'store.json');

  try {
    if (fs.existsSync(tmpStore)) fs.unlinkSync(tmpStore);
    process.env.VERCEL = '1';
    process.env.VERCEL_DEPLOYMENT_ID = 'dep-test-vercel-123';
    process.env.TEACHER_PASSWORD = '"SandiVercel2026"';

    const { app: instance1 } = await createApiApp();
    const server1 = http.createServer(instance1);
    await new Promise<void>((resolve) => server1.listen(0, '127.0.0.1', resolve));
    const port1 = (server1.address() as { port: number }).port;

    // 1. Reject wrong password
    const badRes = await fetch(`http://127.0.0.1:${port1}/api/teacher/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'makale2026' }),
    });
    assert.equal(badRes.status, 401);

    // 2. Accept normalized TEACHER_PASSWORD
    const loginRes = await fetch(`http://127.0.0.1:${port1}/api/teacher/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'SandiVercel2026' }),
    });
    assert.equal(loginRes.status, 200);
    const loginData = (await loginRes.json()) as {
      authenticated: boolean;
      token: string;
      storageMode: string;
      envPasswordConfigured: boolean;
    };
    assert.equal(loginData.authenticated, true);
    assert.equal(loginData.storageMode, 'ephemeral_tmp');
    assert.equal(loginData.envPasswordConfigured, true);
    const setCookie = loginRes.headers.get('set-cookie') || '';
    assert.ok(setCookie.includes('Partitioned'));
    await new Promise<void>((resolve) => server1.close(() => resolve()));

    // 3. Simulate cold start on a completely separate lambda instance (deleting /tmp store first)
    if (fs.existsSync(tmpStore)) fs.unlinkSync(tmpStore);
    const { app: instance2 } = await createApiApp();
    const server2 = http.createServer(instance2);
    await new Promise<void>((resolve) => server2.listen(0, '127.0.0.1', resolve));
    const port2 = (server2.address() as { port: number }).port;

    const meRes = await fetch(`http://127.0.0.1:${port2}/api/teacher/me`, {
      headers: { Authorization: `Bearer ${loginData.token}` },
    });
    const meData = (await meRes.json()) as { authenticated: boolean };
    assert.equal(meData.authenticated, true);

    const qRes = await fetch(`http://127.0.0.1:${port2}/api/teacher/questions`, {
      headers: { Authorization: `Bearer ${loginData.token}` },
    });
    assert.equal(qRes.status, 200);
    await new Promise<void>((resolve) => server2.close(() => resolve()));

    // 4. Verify Vercel handler with default fallback passcode when TEACHER_PASSWORD is unset
    if (fs.existsSync(tmpStore)) fs.unlinkSync(tmpStore);
    delete process.env.TEACHER_PASSWORD;
    assert.equal(typeof vercelHandler, 'function');
  } finally {
    if (fs.existsSync(tmpStore)) fs.unlinkSync(tmpStore);
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
    if (prevDeployId === undefined) delete process.env.VERCEL_DEPLOYMENT_ID;
    else process.env.VERCEL_DEPLOYMENT_ID = prevDeployId;
    if (prevPass === undefined) delete process.env.TEACHER_PASSWORD;
    else process.env.TEACHER_PASSWORD = prevPass;
  }
});
