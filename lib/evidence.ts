import type { Mode, Relation } from "./model.ts";

const acceptedVerdicts = new Set(["PASS", "CONTEXTUAL", "VERIFIED"]);
const acceptedCoverage = new Set(["Explicit / close equivalent", "Explicit in course summary"]);

export function evidenceUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    return;
  }
}

export function passesEvidence(edge: Relation, mode: Mode, fromKind?: string): boolean {
  if (mode === "exploratory") return true;

  const p = edge.properties;
  if (edge.type === "USES") {
    if (fromKind === "Concept") {
      // Future concept-to-concept edges must carry evidence and review metadata.
      return p.concept_name_conflict === false &&
        (p.human_review_complete === true || acceptedVerdicts.has(String(p.audit_verdict))) &&
        Boolean(evidenceUrl(p.evidence_url)) && Boolean(p.section);
    }

    return acceptedVerdicts.has(String(p.audit_verdict)) &&
      p.concept_name_conflict === false &&
      Boolean(evidenceUrl(p.evidence_url)) &&
      typeof p.source_retrieval === "string" &&
      /^(Page retrieved|Verified against)/i.test(p.source_retrieval);
  }
  if (edge.type === "COVERS") {
    return acceptedCoverage.has(String(p.coverage_status)) &&
      [p.syllabus_evidence, p.source_name, p.source_page].every(
        (value) => typeof value === "string" && value.trim().length > 0,
      );
  }
  return true;
}
