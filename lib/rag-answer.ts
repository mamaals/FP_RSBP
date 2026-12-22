import type { Kind, Mode } from "./model.ts";
import type { RagCitation, RagPresentation, RagResponse } from "./rag-types.ts";
import type { RagIntent } from "./rag-intent.ts";

const headings: Record<Kind, [string, string]> = {
  Course: ["Mata kuliah relevan", "Relevant courses"],
  Concept: ["Konsep terkait", "Related concepts"],
  Role: ["Profesi terkait", "Related roles"],
  TechnicalTask: ["Tugas teknis", "Technical tasks"],
  KnowledgeUnit: ["Knowledge unit", "Knowledge units"],
  KnowledgeArea: ["Knowledge area", "Knowledge areas"],
};

export function proofExplanation(citation: RagCitation, lang: "id" | "en"): string {
  const nodes = new Map(citation.proof.nodes.map(n => [n.key, n.name]));
  const relations = citation.proof.edges.map(e => {
    const from = nodes.get(e.from) ?? e.from, to = nodes.get(e.to) ?? e.to;
    const verbs = lang === "id"
      ? { PERFORMS: "melakukan", USES: "menggunakan", COVERS: "mencakup", PART_OF: "merupakan bagian dari" }
      : { PERFORMS: "performs", USES: "uses", COVERS: "covers", PART_OF: "is part of" };
    return `${from} ${verbs[e.type]} ${to}`;
  });
  return relations.join("; ") + (relations.length ? "." : "");
}

export function buildPresentation(params: {
  language: "id" | "en"; mode: Mode; intent: RagIntent; citations: RagCitation[];
  recommendedRoot?: RagResponse["recommendedRoot"];
}): RagPresentation {
  const { language, mode, intent, citations, recommendedRoot } = params;
  const id = language === "id";
  if (!citations.length) return {
    summary: id ? "Belum ditemukan jalur bukti yang menjawab pertanyaan ini." : "No supporting graph path was found for this question.",
    sections: [],
    note: id ? "Coba gunakan nama profesi, mata kuliah, atau konsep yang lebih spesifik. Data yang tidak ditemukan bukan berarti tidak relevan di dunia nyata." : "Try a more specific role, course, or concept. Missing graph evidence does not establish real-world irrelevance.",
  };
  const groups = new Map<Kind, RagCitation[]>();
  for (const citation of citations) {
    const group = groups.get(citation.target.kind) ?? [];
    group.push(citation);
    groups.set(citation.target.kind, group);
  }
  const sections = [...groups].map(([kind, matches]) => ({
    heading: headings[kind][id ? 0 : 1],
    items: matches.map(citation => ({
      citationId: citation.id,
      title: citation.target.name,
      explanation: proofExplanation(citation, language),
    })),
  }));
  const primary = sections[0];
  const summary = recommendedRoot
    ? (id ? `Berikut ${primary.heading.toLowerCase()} yang ditemukan dari jalur graf, dengan ${recommendedRoot.name} sebagai titik awal utama.`
      : `Here are ${primary.heading.toLowerCase()} found in graph paths, using ${recommendedRoot.name} as the main starting point.`)
    : (id ? "Berikut hubungan yang didukung oleh graf IndusSeer." : "Here are the graph-supported connections.");
  const note = mode === "exploratory"
    ? (id ? "Mode eksploratif: hubungan dapat mencakup pemetaan yang belum lolos audit bukti." : "Exploratory mode may include mappings that have not passed the evidence policy.")
    : (id ? "Relevansi didasarkan pada jalur graf yang lolos kebijakan bukti, bukan peringkat kebutuhan industri atau prasyarat belajar." : "Relevance is based on graph paths passing the evidence policy, not an industry-demand or prerequisite ranking.");
  return { summary, sections, note: intent === "project" ? note + (id ? " Rekomendasi proyek bersifat indikatif; proyek itu sendiri tidak diverifikasi." : " Project guidance is indicative; the project itself is not verified.") : note };
}

// The model may rewrite explanations, never select entities, titles, or evidence.
// Unknown or incomplete citation references trigger deterministic fallback.
export function applyModelExplanations(raw: string, base: RagPresentation): RagPresentation | null {
  let parsed: unknown;
  try { parsed = JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*/i, "").replace(/\s*\x60\x60\x60$/, "")); } catch { return null; }
  if (!parsed || typeof parsed !== "object" || !("items" in parsed) || !Array.isArray(parsed.items)) return null;
  const ids = new Set(base.sections.flatMap(s => s.items.map(i => i.citationId)));
  const rewrites = new Map<string, string>();
  for (const item of parsed.items) {
    if (!item || typeof item.citationId !== "string" || !ids.has(item.citationId) || rewrites.has(item.citationId)
      || typeof item.explanation !== "string" || !item.explanation.trim() || item.explanation.length > 650) return null;
    rewrites.set(item.citationId, item.explanation.trim());
  }
  if (rewrites.size !== ids.size) return null;
  return { ...base, sections: base.sections.map(s => ({ ...s, items: s.items.map(i => ({
    ...i, explanation: rewrites.get(i.citationId)!,
  })) })) };
}

export function presentationText(p: RagPresentation): string {
  return [p.summary, ...p.sections.map(s => `${s.heading}\n${s.items.map(i => `- ${i.title}: ${i.explanation}`).join("\n")}`), p.note].filter(Boolean).join("\n\n");
}
