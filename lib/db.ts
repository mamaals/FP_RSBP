import neo4j, { type Driver } from "neo4j-driver";
import type { RecordResult } from "./retrieval.ts";

export type RagQuery = (cypher: string, params?: Record<string, unknown>) => Promise<RecordResult[]>;

const cache = globalThis as typeof globalThis & { indusSeerDriver?: Driver };

export function getDriver() {
  if (cache.indusSeerDriver) return cache.indusSeerDriver;
  const { NEO4J_URI, NEO4J_USERNAME, NEO4J_PASSWORD } = process.env;
  if (!NEO4J_URI || !NEO4J_USERNAME || !NEO4J_PASSWORD) {
    throw new Error("Neo4j connection settings are missing.");
  }
  cache.indusSeerDriver = neo4j.driver(NEO4J_URI, neo4j.auth.basic(NEO4J_USERNAME, NEO4J_PASSWORD), {
    disableLosslessIntegers: true,
    maxConnectionPoolSize: 10,
    connectionTimeout: 5_000,
    connectionAcquisitionTimeout: 7_000,
    maxTransactionRetryTime: 3_000,
  });
  return cache.indusSeerDriver;
}

export async function readGraph<T>(read: (query: RagQuery) => Promise<T>) {
  const session = getDriver().session({
    database: process.env.NEO4J_DATABASE || "neo4j",
    defaultAccessMode: neo4j.session.READ,
  });
  try {
    return await session.executeRead((transaction) => read(async (cypher, params) => {
      const result = await transaction.run(cypher, params);
      return result.records;
    }), { timeout: 8_000 });
  } finally {
    await session.close();
  }
}

export async function writeGraph<T>(write: (query: RagQuery) => Promise<T>) {
  const session = getDriver().session({
    database: process.env.NEO4J_DATABASE || "neo4j",
    defaultAccessMode: neo4j.session.WRITE,
  });
  try {
    return await session.executeWrite((transaction) => write(async (cypher, params) => {
      const result = await transaction.run(cypher, params);
      return result.records;
    }), { timeout: 60_000 });
  } finally {
    await session.close();
  }
}
