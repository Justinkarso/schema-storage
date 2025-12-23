import { z } from "zod";

export interface StorageDriver {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  clear(): void;
  key(index: number): string | null;
  readonly length: number;
}

export interface VersionedSchema<T> {
  version: number;
  schema: z.ZodType<T>;
  migrate?: Record<number, (data: unknown) => T>;
}

export type SchemaDefinition<T extends Record<string, unknown>> = {
  [K in keyof T]: z.ZodType<T[K]> | VersionedSchema<T[K]>;
};

export interface StorageOptions {
  driver?: StorageDriver;
  onInvalid?: "throw" | "reset" | "ignore";
  prefix?: string;
}

export interface StorageMetadata {
  version: number;
  data: unknown;
}

