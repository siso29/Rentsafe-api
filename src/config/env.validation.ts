const ALLOWED_NODE_ENVS = ['development', 'production', 'test'] as const;

export type NodeEnv = (typeof ALLOWED_NODE_ENVS)[number];

export interface ValidatedEnv {
  NODE_ENV: NodeEnv;
  PORT: number;
  CORS_ORIGINS?: string;
}

export function validateEnv(config: Record<string, unknown>): ValidatedEnv {
  const rawNodeEnv =
    typeof config.NODE_ENV === 'string' && config.NODE_ENV.trim().length > 0
      ? config.NODE_ENV.trim()
      : 'development';

  if (!(ALLOWED_NODE_ENVS as readonly string[]).includes(rawNodeEnv)) {
    throw new Error(
      `Invalid NODE_ENV "${rawNodeEnv}". Allowed values: ${ALLOWED_NODE_ENVS.join(', ')}.`,
    );
  }

  const rawPort = config.PORT ?? 4000;
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      `Invalid PORT ${JSON.stringify(rawPort)}. Must be an integer between 1 and 65535.`,
    );
  }

  const rawCors = config.CORS_ORIGINS;
  const corsOrigins =
    typeof rawCors === 'string' && rawCors.trim().length > 0
      ? rawCors.trim()
      : undefined;

  return {
    NODE_ENV: rawNodeEnv as NodeEnv,
    PORT: port,
    CORS_ORIGINS: corsOrigins,
  };
}

export function parseCorsOrigins(raw?: string): string[] {
  if (!raw || raw.trim().length === 0) {
    return [];
  }
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0 && origin !== '*');
}
