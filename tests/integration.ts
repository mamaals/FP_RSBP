import { test } from "node:test";
import { getDriver, readGraph } from "../lib/db.ts";
import { verifySnapshot } from "./snapshot.ts";

test("imports, relationships and reasoning against the full Neo4j snapshot", async () => {
  const driver = getDriver();
  try {
    await driver.verifyConnectivity();
    await verifySnapshot(readGraph);
  } finally {
    await driver.close();
  }
});
