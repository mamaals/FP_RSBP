import type { RagIntent } from "./rag-intent.ts";
import type { Entity, InputKind, Mode, Proof, Rule } from "./model.ts";

export type RagProviderName = "gemini" | "openai" | "ollama" | "local";

export type RagAnchor = {
  entity: Entity;
  score: number;
  sources: ("vector" | "fulltext" | "lexical" | "focus")[];
};

export type RagCitation = {
  id: string;
  title: string;
  rootKey: string;
  rootKind: InputKind;
  target: Entity;
  summary: string;
  rules: Rule[];
  proof: Proof;
  evidenceSources: { label: string; href: string }[];
};

export type RagTelemetry = {
  entityResolution: {
    method: "exact" | "alias" | "fuzzy" | "model" | "context" | "retrieval" | "ambiguous" | "unresolved";
    search: string;
    entities: Pick<Entity, "key" | "name" | "kind">[];
    alternatives: Pick<Entity, "key" | "name" | "kind">[];
  };
  vectorHits: number;
  fulltextHits: number;
  fusedAnchors: number;
  proofCount: number;
  indexMode: "neo4j-native" | "fallback-scan";
  embeddingProvider: RagProviderName;
  embeddingDimensions: number;
  synthesizerProvider: RagProviderName;
  synthesizerModel: string;
  fallbackReason?: string;
};

export type RagPresentation = {
  summary: string;
  sections: { heading: string; items: { citationId: string; title: string; explanation: string }[] }[];
  note?: string;
};

export type RagRequest = {
  question: string;
  mode?: Mode;
  focusKey?: string;
  contextKey?: string;
};

export type RagResponse = {
  question: string;
  language: "id" | "en";
  mode: Mode;
  answer: string;
  intent: RagIntent;
  presentation: RagPresentation;
  anchors: RagAnchor[];
  citations: RagCitation[];
  recommendedRoot?: { key: string; kind: InputKind; name: string };
  telemetry: RagTelemetry;
};

export type RagStatus = {
  vectorIndexReady: boolean;
  fulltextIndexReady: boolean;
  indexedNodes: number;
  totalNodes: number;
  embeddingProvider: RagProviderName;
  synthesizerProvider: RagProviderName;
  synthesizerModel: string;
};

