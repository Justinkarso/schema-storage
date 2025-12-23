import { z } from "zod";
import { VersionedSchema, StorageMetadata } from "./types";

const METADATA_PREFIX = "__safe_storage_meta__";

export function getMetadataKey(key: string): string {
  return `${METADATA_PREFIX}${key}`;
}

export function parseStoredValue<T>(
  raw: string | null,
  schema: z.ZodType<T> | VersionedSchema<T>,
  metadataKey: string,
  driver: { getItem(key: string): string | null }
): { value: T | null; needsWrite: boolean } {
  if (raw === null) {
    return { value: null, needsWrite: false };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { value: null, needsWrite: false };
  }

  const isVersioned = (
    s: z.ZodType<T> | VersionedSchema<T>
  ): s is VersionedSchema<T> => {
    return typeof s === "object" && "version" in s && "schema" in s;
  };

  if (isVersioned(schema)) {
    const metadataRaw = driver.getItem(metadataKey);
    let storedVersion = 1;

    if (metadataRaw) {
      try {
        const metadata: StorageMetadata = JSON.parse(metadataRaw);
        storedVersion = metadata.version;
      } catch {
        storedVersion = 1;
      }
    }

    if (storedVersion < schema.version) {
      const migrated = migrateData(parsed, storedVersion, schema);
      const validated = schema.schema.safeParse(migrated);

      if (validated.success) {
        return { value: validated.data, needsWrite: true };
      }
      return { value: null, needsWrite: false };
    }

    const validated = schema.schema.safeParse(parsed);
    if (validated.success) {
      return { value: validated.data, needsWrite: false };
    }
    return { value: null, needsWrite: false };
  }

  const validated = schema.safeParse(parsed);
  if (validated.success) {
    return { value: validated.data, needsWrite: false };
  }
  return { value: null, needsWrite: false };
}

function migrateData<T>(
  data: unknown,
  fromVersion: number,
  schema: VersionedSchema<T>
): T {
  let current = data;
  let currentVersion = fromVersion;

  while (currentVersion < schema.version && schema.migrate) {
    const migration = schema.migrate[currentVersion];
    if (!migration) {
      break;
    }
    current = migration(current);
    currentVersion++;
  }

  return current as T;
}

export function serializeValue<T>(value: T): string {
  return JSON.stringify(value);
}

export function serializeMetadata(version: number): string {
  const metadata: StorageMetadata = { version, data: null };
  return JSON.stringify(metadata);
}

