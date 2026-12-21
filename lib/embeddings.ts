import type { RagProviderName } from "./rag-types.ts";

export type ResolvedProviders = {
  embeddingProvider: RagProviderName;
  synthesizerProvider: RagProviderName;
  embeddingModel: string;
  synthesizerModel: string;
};

export type EmbeddingResult = {
  vector: number[];
  dimensions: number;
  provider: RagProviderName;
  model: string;
};

const LOCAL_EMBEDDING_MODEL = "local-bilingual-hash-256";
const LOCAL_SYNTHESIZER_MODEL = "grounded-template";
const DEFAULT_DIMENSIONS = 256;

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "been", "by", "can", "do", "does",
  "for", "from", "how", "in", "is", "it", "of", "on", "or", "should", "that",
  "the", "to", "was", "were", "what", "when", "where", "which", "who", "why",
  "with", "about", "related",
  "apa", "apakah", "atau", "bagaimana", "berapa", "berkaitan", "bisa", "bukan",
  "dalam", "dan", "dapat", "dari", "dengan", "di", "harus", "ini", "itu",
  "kapan", "ke", "kenapa", "mana", "mengapa", "pada", "perlu", "relevan",
  "saja", "saya", "siapa", "tentang", "terkait", "tidak", "untuk", "yang",
]);

const BILINGUAL_PHRASE_MAP: Array<[string, string[]]> = [
  ["basis data", ["database", "databases", "relational", "dbms"]],
  ["mata kuliah", ["course", "courses", "syllabus"]],
  ["pembelajaran mesin", ["machine", "learning"]],
  ["kecerdasan buatan", ["artificial", "intelligence"]],
  ["struktur data", ["data", "structures"]],
  ["rekayasa perangkat lunak", ["software", "engineering"]],
  ["perangkat lunak", ["software"]],
  ["sistem operasi", ["operating", "systems"]],
  ["jaringan komputer", ["computer", "network", "networks"]],
  ["ilmu data", ["data", "science", "scientist"]],
  ["keamanan siber", ["cybersecurity", "security"]],
  ["keamanan informasi", ["information", "security"]],
  ["penambangan data", ["data", "mining"]],
  ["pengolahan citra", ["image", "processing", "vision"]],
  ["visi komputer", ["computer", "vision"]],
  ["pemrosesan bahasa alami", ["natural", "language", "processing"]],
  ["komputasi awan", ["cloud", "computing"]],
  ["arsitektur komputer", ["computer", "architecture"]],
  ["manajemen proyek", ["project", "management"]],
];

const BILINGUAL_TOKEN_MAP: Record<string, string[]> = {
  matkul: ["course", "courses"],
  kuliah: ["course", "courses"],
  pelajaran: ["course"],
  pekerjaan: ["role", "job", "occupation"],
  profesi: ["role", "occupation"],
  karir: ["role", "career"],
  karier: ["role", "career"],
  kerja: ["role", "work"],
  peran: ["role"],
  posisi: ["role"],
  konsep: ["concept", "concepts"],
  materi: ["concept", "topic"],
  topik: ["concept", "topic"],
  tugas: ["task", "tasks"],
  aktivitas: ["task", "tasks"],
  keamanan: ["security", "cybersecurity"],
  jaringan: ["network", "networks", "networking"],
  algoritma: ["algorithm", "algorithms"],
  pemrograman: ["programming", "coding"],
  koding: ["programming"],
  kode: ["code", "programming"],
  arsitektur: ["architecture", "architect", "architects"],
  arsitek: ["architect", "architects"],
  optimasi: ["optimization", "optimize"],
  pengujian: ["testing", "testers", "quality"],
  uji: ["testing"],
  tes: ["testing", "test"],
  "sistem": ["system", "systems"],
  operasi: ["operating"],
  grafika: ["graphics"],
  grafis: ["graphics"],
  web: ["web", "html", "javascript"],
  situs: ["web"],
  cloud: ["cloud"],
  awan: ["cloud"],
  data: ["data"],
  analitik: ["analytics", "analysis"],
  analisis: ["analysis", "analytics", "analysts"],
  analis: ["analysts", "analyst", "analysis"],
  database: ["database", "databases"],
  pengembang: ["developer", "developers"],
  insinyur: ["engineer", "engineers", "engineering"],
  rekayasa: ["engineering", "engineer"],
  ilmuwan: ["scientist", "scientists"],
  peneliti: ["research", "researchers", "scientist"],
  robotik: ["robotics"],
  robotika: ["robotics"],
  kriptografi: ["cryptography"],
  enkripsi: ["encryption", "cryptography"],
  kecerdasan: ["intelligence", "artificial"],
  pembelajaran: ["learning"],
  mesin: ["machine"],
  desain: ["design", "designers"],
  perancangan: ["design", "architecture"],
  manajemen: ["management"],
  pengelolaan: ["management", "administration"],
  antarmuka: ["interface", "ui"],
  komputasi: ["computing", "computation"],
  terdistribusi: ["distributed"],
  paralel: ["parallel"],
  pengetahuan: ["knowledge"],
  cerdas: ["intelligent", "artificial"],
  perangkat: ["software", "hardware"],
};

export function resolveProviders(): ResolvedProviders {
  const explicit = process.env.RAG_PROVIDER?.trim().toLowerCase();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const ollamaUrl = process.env.OLLAMA_BASE_URL?.trim();

  if (explicit === "local") {
    return {
      embeddingProvider: "local",
      synthesizerProvider: "local",
      embeddingModel: LOCAL_EMBEDDING_MODEL,
      synthesizerModel: LOCAL_SYNTHESIZER_MODEL,
    };
  }

  const useGemini = (explicit === "gemini" || (!explicit && Boolean(geminiKey))) && Boolean(geminiKey);
  if (useGemini) {
    return {
      embeddingProvider: "gemini",
      synthesizerProvider: "gemini",
      embeddingModel: process.env.GEMINI_EMBEDDING_MODEL?.trim() || "gemini-embedding-001",
      synthesizerModel: process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
    };
  }

  const useOpenai = (explicit === "openai" || (!explicit && Boolean(openaiKey))) && Boolean(openaiKey);
  if (useOpenai) {
    return {
      embeddingProvider: "openai",
      synthesizerProvider: "openai",
      embeddingModel: "text-embedding-3-small",
      synthesizerModel: "gpt-4o-mini",
    };
  }

  const useOllama = (explicit === "ollama" || (!explicit && Boolean(ollamaUrl))) && Boolean(ollamaUrl);
  if (useOllama) {
    return {
      embeddingProvider: "ollama",
      synthesizerProvider: "ollama",
      embeddingModel: process.env.OLLAMA_EMBEDDING_MODEL?.trim() || "nomic-embed-text",
      synthesizerModel: process.env.OLLAMA_MODEL?.trim() || "llama3.2",
    };
  }

  return {
    embeddingProvider: "local",
    synthesizerProvider: "local",
    embeddingModel: LOCAL_EMBEDDING_MODEL,
    synthesizerModel: LOCAL_SYNTHESIZER_MODEL,
  };
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function expandBilingualTokens(text: string): string[] {
  const normalized = normalizeText(text);
  if (!normalized) return [];

  const rawTokens = normalized.split(" ").filter((token) => token.length > 0);
  const meaningful = rawTokens.filter((token) => !STOP_WORDS.has(token));
  const baseTokens = meaningful.length > 0 ? meaningful : rawTokens;

  const expanded: string[] = [];
  const seen = new Set<string>();
  const pushToken = (token: string) => {
    if (!token || seen.has(token)) return;
    seen.add(token);
    expanded.push(token);
  };

  for (const [phrase, translations] of BILINGUAL_PHRASE_MAP) {
    if (normalized.includes(phrase)) {
      for (const target of translations) pushToken(target);
    }
  }

  for (const token of baseTokens) {
    pushToken(token);
    const mapped = BILINGUAL_TOKEN_MAP[token];
    if (mapped) {
      for (const target of mapped) pushToken(target);
    }
  }

  return expanded;
}

function fnv1a(value: string, seed = 2166136261): number {
  let hash = seed >>> 0;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash;
}

function addFeature(vector: Float64Array, feature: string, weight: number) {
  const dims = vector.length;
  const h1 = fnv1a(feature, 2166136261);
  const h2 = fnv1a(feature, 2166136261 ^ 0x9e3779b9);
  const index = h1 % dims;
  const sign = (h2 & 1) === 0 ? 1 : -1;
  vector[index] += sign * weight;
}

export function localEmbed(text: string, dimensions = DEFAULT_DIMENSIONS): number[] {
  const dims = Math.max(16, Math.floor(dimensions));
  const buffer = new Float64Array(dims);
  const tokens = expandBilingualTokens(text);

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    addFeature(buffer, `u:${token}`, 2.0);
    if (i + 1 < tokens.length) {
      addFeature(buffer, `b:${token}_${tokens[i + 1]}`, 1.4);
    }
    if (token.length >= 3) {
      const padded = `^${token}$`;
      for (let j = 0; j <= padded.length - 3; j++) {
        addFeature(buffer, `c:${padded.slice(j, j + 3)}`, 0.55);
      }
    }
  }

  let sumSq = 0;
  for (let i = 0; i < dims; i++) sumSq += buffer[i] * buffer[i];
  const norm = Math.sqrt(sumSq);
  const result = new Array<number>(dims);
  for (let i = 0; i < dims; i++) {
    result[i] = norm > 0 ? buffer[i] / norm : 0;
  }
  return result;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === "number" && Number.isFinite(item));
}

export async function embedText(text: string): Promise<EmbeddingResult> {
  const providers = resolveProviders();
  const trimmed = text.trim();

  if (providers.embeddingProvider === "local" || !trimmed) {
    const vector = localEmbed(trimmed, DEFAULT_DIMENSIONS);
    return {
      vector,
      dimensions: vector.length,
      provider: "local",
      model: LOCAL_EMBEDDING_MODEL,
    };
  }

  try {
    if (providers.embeddingProvider === "gemini") {
      const apiKey = process.env.GEMINI_API_KEY?.trim() ?? "";
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(providers.embeddingModel)}:embedContent?key=${encodeURIComponent(apiKey)}`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: `models/${providers.embeddingModel}`,
          content: { parts: [{ text: trimmed }] },
          outputDimensionality: DEFAULT_DIMENSIONS,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (response.ok) {
        const data = (await response.json()) as { embedding?: { values?: unknown } };
        if (isNumberArray(data.embedding?.values)) {
          return {
            vector: data.embedding.values,
            dimensions: data.embedding.values.length,
            provider: "gemini",
            model: providers.embeddingModel,
          };
        }
      }
    } else if (providers.embeddingProvider === "openai") {
      const apiKey = process.env.OPENAI_API_KEY?.trim() ?? "";
      const response = await fetch("https://api.openai.com/v1/embeddings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: providers.embeddingModel,
          input: trimmed,
          dimensions: DEFAULT_DIMENSIONS,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (response.ok) {
        const data = (await response.json()) as { data?: Array<{ embedding?: unknown }> };
        const vec = data.data?.[0]?.embedding;
        if (isNumberArray(vec)) {
          return {
            vector: vec,
            dimensions: vec.length,
            provider: "openai",
            model: providers.embeddingModel,
          };
        }
      }
    } else if (providers.embeddingProvider === "ollama") {
      const baseUrl = (process.env.OLLAMA_BASE_URL?.trim() ?? "").replace(/\/+$/, "");
      const response = await fetch(`${baseUrl}/api/embeddings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: providers.embeddingModel,
          prompt: trimmed,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (response.ok) {
        const data = (await response.json()) as { embedding?: unknown };
        if (isNumberArray(data.embedding)) {
          return {
            vector: data.embedding,
            dimensions: data.embedding.length,
            provider: "ollama",
            model: providers.embeddingModel,
          };
        }
      }
    }
  } catch {
    // Fall back cleanly to local deterministic bilingual embeddings.
  }

  const vector = localEmbed(trimmed, DEFAULT_DIMENSIONS);
  return {
    vector,
    dimensions: vector.length,
    provider: "local",
    model: LOCAL_EMBEDDING_MODEL,
  };
}
