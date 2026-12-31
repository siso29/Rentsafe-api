import { parseCorsOrigins, validateEnv } from './env.validation.js';

describe('env.validation', () => {
  it('applies safe defaults when optional variables are absent', () => {
    expect(validateEnv({})).toEqual({
      NODE_ENV: 'development',
      PORT: 4000,
      CORS_ORIGINS: undefined,
    });
  });

  it('accepts valid explicit values', () => {
    expect(
      validateEnv({
        NODE_ENV: 'test',
        PORT: '4100',
        CORS_ORIGINS: 'http://localhost:3000',
      }),
    ).toEqual({
      NODE_ENV: 'test',
      PORT: 4100,
      CORS_ORIGINS: 'http://localhost:3000',
    });
  });

  it('rejects invalid NODE_ENV and invalid PORT values', () => {
    expect(() => validateEnv({ NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
    expect(() => validateEnv({ PORT: '0' })).toThrow(/PORT/);
    expect(() => validateEnv({ PORT: '99999' })).toThrow(/PORT/);
    expect(() => validateEnv({ PORT: 'abc' })).toThrow(/PORT/);
  });

  it('parses CORS allowlist and strips wildcards', () => {
    expect(parseCorsOrigins(undefined)).toEqual([]);
    expect(parseCorsOrigins('http://localhost:3000, *, http://127.0.0.1:3000')).toEqual([
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ]);
  });
});
