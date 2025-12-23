import { createStorage } from "schema-storage";
import { z } from "zod";

// Basic example
const basicStorage = createStorage({
  theme: z.enum(["light", "dark"]),
  count: z.number(),
});

basicStorage.set("theme", "dark");
basicStorage.set("count", 42);

const theme = basicStorage.get("theme");
const count = basicStorage.getOrDefault("count", 0);

// Complex schema example
const appStorage = createStorage({
  user: z.object({
    id: z.string(),
    email: z.string().email(),
    preferences: z.object({
      notifications: z.boolean(),
      language: z.string(),
    }),
  }),
  todos: z.array(
    z.object({
      id: z.string(),
      text: z.string(),
      completed: z.boolean(),
    })
  ),
});

appStorage.set("user", {
  id: "123",
  email: "user@example.com",
  preferences: {
    notifications: true,
    language: "en",
  },
});

// Migration example
const migratedStorage = createStorage({
  user: {
    version: 2,
    schema: z.object({
      id: z.string(),
      email: z.string().email(),
      name: z.string(),
    }),
    migrate: {
      1: (oldData) => {
        const data = oldData as { id: string };
        return {
          id: data.id,
          email: "unknown@example.com",
          name: "User",
        };
      },
    },
  },
});

const user = migratedStorage.get("user");

// Error handling
const strictStorage = createStorage(
  {
    critical: z.string(),
  },
  {
    onInvalid: "throw",
  }
);

try {
  strictStorage.set("critical", "value");
} catch (error) {
  console.error("Validation failed:", error);
}

