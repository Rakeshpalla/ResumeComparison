import { expect, test } from "@playwright/test";
import { pooledDatabaseUrl } from "../../src/lib/db";

test("Neon addresses use the pooler and allow several queries at once", () => {
  const url = new URL(pooledDatabaseUrl("postgresql://u:p@ep-example-123.c-4.us-east-1.aws.neon.tech/db?sslmode=require")!);
  expect(url.hostname).toBe("ep-example-123-pooler.c-4.us-east-1.aws.neon.tech");
  expect(url.searchParams.get("connection_limit")).toBe("10");
  expect(url.searchParams.get("sslmode")).toBe("require");
});

test("other addresses, an existing pooler and explicit limits are left alone", () => {
  expect(new URL(pooledDatabaseUrl("postgresql://u:p@localhost:5432/db")!).hostname).toBe("localhost");
  const url = new URL(pooledDatabaseUrl("postgresql://u:p@ep-a-pooler.neon.tech/db?connection_limit=4")!);
  expect(url.hostname).toBe("ep-a-pooler.neon.tech");
  expect(url.searchParams.get("connection_limit")).toBe("4");
  expect(pooledDatabaseUrl(undefined)).toBeUndefined();
});
