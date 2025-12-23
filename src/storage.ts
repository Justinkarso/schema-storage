import { z } from "zod";
import {
  StorageDriver,
  SchemaDefinition,
  StorageOptions,
  VersionedSchema,
} from "./types";
import { getDefaultDriver } from "./drivers";
import {
  parseStoredValue,
  serializeValue,
  serializeMetadata,
  getMetadataKey,
} from "./validation";

export interface SafeStorage<T extends Record<string, unknown>> {
  get<K extends keyof T>(key: K): T[K] | null;
  set<K extends keyof T>(key: K, value: T[K]): void;
  remove(key: keyof T): void;
  clear(): void;
  has(key: keyof T): boolean;
  getOrDefault<K extends keyof T>(key: K, defaultValue: T[K]): T[K];
}

function isVersioned<T>(
  schema: z.ZodType<T> | VersionedSchema<T>
): schema is VersionedSchema<T> {
  return typeof schema === "object" && "version" in schema && "schema" in schema;
}

export function createStorage<T extends Record<string, unknown>>(
  schema: SchemaDefinition<T>,
  options: StorageOptions = {}
): SafeStorage<T> {
  const driver = options.driver ?? getDefaultDriver();
  const onInvalid = options.onInvalid ?? "ignore";
  const prefix = options.prefix ?? "";

  function getStorageKey(key: string): string {
    return prefix ? `${prefix}:${key}` : key;
  }

  function get<K extends keyof T>(key: K): T[K] | null {
    const storageKey = getStorageKey(String(key));
    const raw = driver.getItem(storageKey);

    const schemaDef = schema[key];
    if (!schemaDef) {
      return null;
    }

    const metadataKey = getMetadataKey(storageKey);
    const result = parseStoredValue(raw, schemaDef, metadataKey, driver);

    if (result.value === null && onInvalid === "throw") {
      throw new Error(`Invalid or missing data for key: ${String(key)}`);
    }

    if (result.needsWrite && result.value !== null) {
      const serialized = serializeValue(result.value);
      driver.setItem(storageKey, serialized);

      if (isVersioned(schemaDef)) {
        const metadataSerialized = serializeMetadata(schemaDef.version);
        driver.setItem(metadataKey, metadataSerialized);
      }
    }

    return result.value;
  }

  function set<K extends keyof T>(key: K, value: T[K]): void {
    const storageKey = getStorageKey(String(key));
    const schemaDef = schema[key];

    if (!schemaDef) {
      throw new Error(`Unknown key: ${String(key)}`);
    }

    let actualSchema: z.ZodType<T[K]>;
    if (isVersioned(schemaDef)) {
      actualSchema = schemaDef.schema;
    } else {
      actualSchema = schemaDef;
    }

    const validated = actualSchema.safeParse(value);
    if (!validated.success) {
      if (onInvalid === "throw") {
        throw new Error(
          `Validation failed for key ${String(key)}: ${validated.error.message}`
        );
      }
      return;
    }

    const serialized = serializeValue(validated.data);
    driver.setItem(storageKey, serialized);

    if (isVersioned(schemaDef)) {
      const metadataSerialized = serializeMetadata(schemaDef.version);
      const metadataKey = getMetadataKey(storageKey);
      driver.setItem(metadataKey, metadataSerialized);
    }
  }

  function remove(key: keyof T): void {
    const storageKey = getStorageKey(String(key));
    driver.removeItem(storageKey);

    const metadataKey = getMetadataKey(storageKey);
    driver.removeItem(metadataKey);
  }

  function clear(): void {
    if (prefix) {
      const keysToRemove: string[] = [];
      const prefixWithColon = `${prefix}:`;
      const metadataPrefix = getMetadataKey(prefixWithColon);
      
      for (let i = 0; i < driver.length; i++) {
        const key = driver.key(i);
        if (key) {
          if (key.startsWith(prefixWithColon) || key.startsWith(metadataPrefix)) {
            keysToRemove.push(key);
          }
        }
      }
      
      keysToRemove.forEach((key) => driver.removeItem(key));
    } else {
      const keysToRemove: string[] = [];
      const metadataPrefix = getMetadataKey("");
      
      for (let i = 0; i < driver.length; i++) {
        const key = driver.key(i);
        if (key && key.startsWith(metadataPrefix)) {
          keysToRemove.push(key);
        }
      }
      
      keysToRemove.forEach((key) => driver.removeItem(key));
      driver.clear();
    }
  }

  function has(key: keyof T): boolean {
    const storageKey = getStorageKey(String(key));
    return driver.getItem(storageKey) !== null;
  }

  function getOrDefault<K extends keyof T>(key: K, defaultValue: T[K]): T[K] {
    const value = get(key);
    return value !== null ? value : defaultValue;
  }

  return {
    get,
    set,
    remove,
    clear,
    has,
    getOrDefault,
  };
}

