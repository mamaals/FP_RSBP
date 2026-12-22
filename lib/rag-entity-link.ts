import type { Entity } from "./model.ts";
import { canonical, namedEntities, subjectText, type QueryPlan } from "./rag-intent.ts";

export type NameResolution = {
  method: "exact" | "alias" | "fuzzy" | "ambiguous" | "unresolved";
  subject: string;
  entities: Entity[];
  alternatives: Entity[];
};

// Domain-to-career mappings are search aliases, not new knowledge graph facts.
// They only apply when the corresponding Role actually exists in the catalog.
const ROLE_ALIASES: Record<string, string[]> = {
  "Data Scientists": ["data science", "ilmu data", "ilmuwan data", "sains data"],
  "Web Developers": ["web development", "pengembangan web", "pengembang web"],
  "Software Developers": ["software development", "software engineering", "rekayasa perangkat lunak", "pengembang perangkat lunak"],
  "Database Architects": ["database architecture", "arsitektur basis data", "arsitek basis data"],
  "Database Administrators": ["database administration", "administrator basis data", "dba"],
  "Computer Network Architects": ["network architecture", "arsitektur jaringan", "arsitek jaringan komputer"],
  "Penetration Testers": ["penetration testing", "pentesting", "pentester", "uji penetrasi"],
  "Robotics Engineers": ["robotics engineering", "robotic engineering", "teknik robotika", "insinyur robotika"],
  "Web and Digital Interface Designers": ["web design", "ui designer", "interface design", "desainer antarmuka"],
  "Information Security Analysts": ["information security analyst", "analis keamanan informasi"],
  "Video Game Designers": ["game designers", "game design", "desain gim"],
};

function nameVariants(entity: Entity, plan: QueryPlan) {
  const names = [entity.name, entity.properties.name_id].filter((s): s is string => typeof s === "string");
  const aliases = entity.kind === "Role" && plan.intent !== "roles" ? ROLE_ALIASES[entity.name] ?? [] : [];
  return { names: names.map(canonical), aliases: aliases.map(canonical) };
}

// Optimal string alignment distance also accepts adjacent transpositions.
export function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i-1][j]+1, d[i][j-1]+1, d[i-1][j-1]+Number(a[i-1] !== b[j-1]));
      if (i > 1 && j > 1 && a[i-1] === b[j-2] && a[i-2] === b[j-1])
        d[i][j] = Math.min(d[i][j], d[i-2][j-2]+1);
    }
  }
  return d[a.length][b.length];
}

function fuzzyScore(subject: string, name: string): number {
  const input = subject.split(" "), candidate = name.split(" ");
  if (!name || candidate.length > input.length || candidate.length / input.length < 0.75) return 0;
  let best = 0;
  for (let offset = 0; offset <= input.length - candidate.length; offset++) {
    let edits = 0, matched = 0, length = 0, valid = true;
    for (let i = 0; i < candidate.length; i++) {
      const a = input[offset + i], b = candidate[i], size = Math.max(a.length, b.length);
      const maxEdits = size < 5 ? 0 : size < 9 ? 1 : candidate.length > 1 ? 3 : 2;
      const diff = editDistance(a, b);
      if (diff > maxEdits) { valid = false; break; }
      edits += diff;
      length += size;
      if (diff === 0) matched++;
    }
    // Require near matches for every word. Allow multiple typos only when
    // each word is long enough and the total edit count remains small.
    if (!valid || !edits || (candidate.length > 1 && !matched && (edits > candidate.length || candidate.some(word => word.length < 5)))) continue;
    const score = (1 - edits / length) * (candidate.length / input.length);
    if (score >= 0.76) best = Math.max(best, score);
  }
  return best;
}

export function resolveEntityNames(question: string, catalog: Entity[], plan: QueryPlan): NameResolution {
  const subject = canonical(subjectText(question));
  const exact = namedEntities(question, catalog);
  const result = (method: NameResolution["method"], entities: Entity[], alternatives: Entity[] = []): NameResolution =>
    ({ method, subject, entities, alternatives });
  if (!subject) return result(exact.length ? "exact" : "unresolved", exact);
  const variants = catalog.map(entity => ({ entity, ...nameVariants(entity, plan) }));
  const direct = variants.filter(v => v.names.includes(subject)).map(v => v.entity);
  if (direct.length === 1) return result("exact", direct);
  if (direct.length > 1) return result("ambiguous", [], direct);
  const aliases = variants.filter(v => v.aliases.includes(subject)).map(v => v.entity);
  if (aliases.length === 1) return result("alias", aliases);
  if (aliases.length > 1) return result("ambiguous", [], aliases);

  // Preserve explicit multi-entity questions. If the exact match is only a
  // generic fragment of a longer subject, check the whole subject for typos.
  if (exact.length > 1 || exact.some(e => nameVariants(e, plan).names.some(n =>
    n.split(" ").length >= 2 && subject.includes(n)))) return result("exact", exact);
  const candidates = variants.map(v => ({
    entity: v.entity, score: Math.max(0, ...[...v.names, ...v.aliases].map(name => fuzzyScore(subject, name))),
  })).filter(v => v.score > 0).sort((a, b) => b.score - a.score || a.entity.key.localeCompare(b.entity.key));
  const best = candidates[0];
  if (best) {
    const near = candidates.filter(v => best.score - v.score < 0.06).slice(0, 5);
    if (near.length > 1) return result("ambiguous", [], near.map(v => v.entity));
    return result("fuzzy", [best.entity]);
  }
  return result(exact.length ? "exact" : "unresolved", exact);
}

// Never accept an arbitrary model-generated node or query as a graph root.
export function parseEntitySelection(raw: string, candidates: Entity[]): Entity | null | undefined {
  try {
    const parsed = JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
    if (parsed.key === null) return null;
    return candidates.find(e => e.key === parsed.key);
  } catch { return undefined; }
}
