import { Injectable, inject } from '@angular/core';
import { DEFAULT_HEALTH_CONFIG, HealthConfig } from '../domain/model';
import { APP_DB, HEALTH_CONFIG_KEY } from './db';

type Plain = Record<string, unknown>;

function isPlain(value: unknown): value is Plain {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Objects merge recursively; arrays and primitives from `stored` replace the default. */
function deepMerge(base: Plain, stored: Plain): Plain {
  const out: Plain = { ...base };
  for (const [key, value] of Object.entries(stored)) {
    if (value === undefined) {
      continue;
    }
    const baseValue = base[key];
    out[key] = isPlain(baseValue) && isPlain(value) ? deepMerge(baseValue, value) : value;
  }
  return out;
}

@Injectable({ providedIn: 'root' })
export class HealthConfigRepository {
  private readonly db = inject(APP_DB);

  /** Stored partial is deep-merged over defaults, so new config fields never break old data. */
  async get(): Promise<HealthConfig> {
    const db = await this.db;
    const stored: unknown = await db.get('settings', HEALTH_CONFIG_KEY);
    if (!isPlain(stored)) {
      return DEFAULT_HEALTH_CONFIG;
    }
    return deepMerge(DEFAULT_HEALTH_CONFIG as unknown as Plain, stored) as unknown as HealthConfig;
  }

  async save(config: HealthConfig): Promise<void> {
    const db = await this.db;
    await db.put('settings', config, HEALTH_CONFIG_KEY);
  }

  async reset(): Promise<void> {
    const db = await this.db;
    await db.delete('settings', HEALTH_CONFIG_KEY);
  }
}
