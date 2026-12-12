import { afterEach, expect, it, vi } from 'vitest';
import { apiOrigin } from '../lib/api/base';

afterEach(() => vi.unstubAllEnvs());

it('uses a single HTTPS production origin for JSON and PDF requests', () => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('NEXT_PUBLIC_ECOTRACK_TEST', '0');
  for (const suffix of ['', '/', '/api', '/api/']) {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://api.example' + suffix);
    expect(apiOrigin()).toBe('https://api.example');
  }
  for (const base of ['', 'http://api.example', 'http://localhost:4000', 'https://api.example/api/api']) {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', base);
    expect(apiOrigin).toThrow();
  }
});
