import { evidenceUrl } from "../lib/evidence.ts";
import { kindNames } from "../lib/model.ts";
import type { Entity, FactPath, Properties, Relation } from "../lib/model.ts";
import type { Selection } from "./graph";

const HANDBOOK = "https://www.its.ac.id/informatika/wp-content/uploads/sites/44/2023/11/Module-Handbook-Bachelor-of-Informatics-Program-ITS.pdf";
const CS2023 = "https://doi.org/10.1145/3664191";

const fields: Record<string, string> = {
  evidence_status: "Evidence type", evidence_statement: "Evidence statement",
  source_name: "Source", source_id: "Source ID", source_page: "Source page",
  section: "Section", scope_caveat: "Scope caveat", audit_verdict: "Audit verdict",
  audit_rationale: "Audit rationale", source_retrieval: "Source retrieval",
  is_reviewed: "Dataset review flag", human_review_complete: "Human review complete",
  concept_name_conflict: "Concept identity conflict", source_concept_name: "Source concept",
  canonical_concept_name: "Catalog concept", taxonomy_mismatch: "Taxonomy mismatch",
  syllabus_evidence: "Syllabus evidence", coverage_status: "Coverage status",
  mapping_justification: "Mapping justification", cs2023_item: "CS2023 item",
  cs2023_topic: "CS2023 topic", core_level: "Core level", raw_task: "Original task statement",
  importance: "O*NET importance", category: "O*NET category", is_technical: "Technical task",
  name_id: "Indonesian title", semester: "Semester", course_type: "Course type",
  soc_code: "O*NET SOC", id_status: "Identifier status", has_performs: "Has a role link",
  source_sheet: "Source worksheet", source_row: "Source row", source_ku_id: "Source knowledge unit",
  canonical_ku_id: "Catalog knowledge unit", source_ka_id: "Source knowledge area",
  canonical_ka_id: "Catalog knowledge area",
};

export function sourceLinks(edge: Relation, nodes: Entity[]) {
  const p = edge.properties;
  const links: { label: string; href: string }[] = [];
  const primary = evidenceUrl(p.evidence_url);
  const original = evidenceUrl(p.original_url);
  const doi = evidenceUrl(p.source_doi);
  const suggested = evidenceUrl(p.suggested_url);
  if (primary) links.push({ label: "Technical evidence", href: primary });
  if (original && original !== primary) links.push({ label: "Original reference", href: original });
  if (suggested && suggested !== primary && suggested !== original) links.push({ label: "Suggested source · awaiting review", href: suggested });
  if (edge.type === "PART_OF") links.push({ label: "CS2023 reference", href: doi ?? CS2023 });
  if (edge.type === "COVERS" && String(p.source_name).includes("ITS")) {
    const page = String(p.source_page ?? "").match(/^\d+/)?.[0];
    links.push({ label: "ITS Module Handbook", href: page ? `${HANDBOOK}#page=${page}` : HANDBOOK });
  }
  if (edge.type === "PERFORMS") {
    const code = String(nodes.find((node) => node.key === edge.from)?.properties.soc_code ?? "");
    if (/^\d{2}-\d{4}\.\d{2}$/.test(code)) {
      links.push({ label: "O*NET task list", href: `https://www.onetonline.org/link/details/${code}#Tasks` });
    }
  }
  return links;
}

export function statement(edge: Relation, nodes: Entity[]): string {
  const from = nodes.find((node) => node.key === edge.from)?.name ?? edge.from;
  const to = nodes.find((node) => node.key === edge.to)?.name ?? edge.to;
  return `${from} · ${edge.type} → ${to}`;
}

function statusTone(key: string, value: Properties[string] | undefined) {
  if (key === "concept_name_conflict" && value === true || value === "REVISE MAPPING") return "conflict";
  if (key === "human_review_complete" && value === true) return "supported";
  if (value === "PASS" || value === "CONTEXTUAL" || value === "VERIFIED") return "contextual";
  if (/REVISE EVIDENCE|UNVERIFIED|partial|inferred/i.test(String(value))) return "caution";
  return "neutral";
}

export function Evidence({ item, paths }: { item: Selection; paths: FactPath[] }) {
  const nodes = paths.flatMap((path) => path.nodes);
  const edge = "edge" in item ? item.edge : undefined;
  const node = "node" in item ? item.node : undefined;
  const properties = edge?.properties ?? node?.properties ?? {};
  const required = edge?.type === "USES" ? ["audit_verdict", "evidence_status", "human_review_complete", "concept_name_conflict", "section", "scope_caveat"] :
    edge?.type === "COVERS" ? ["coverage_status", "is_reviewed", "syllabus_evidence"] : [];
  const pairs = Object.entries(fields).filter(([key]) => properties[key] !== undefined || required.includes(key));
  const links = edge ? sourceLinks(edge, nodes) : [];
  const statuses = ["audit_verdict", "evidence_status", "human_review_complete", "concept_name_conflict", "coverage_status"];

  return <div className="evidence">
    <p className="section-label">{edge ? "Stored relationship" : node && kindNames[node.kind]}</p>
    <h4>{edge ? statement(edge, nodes) : node?.name}</h4>
    {pairs.length > 0 && <dl className="metadata">{pairs.map(([key, label]) => {
      const value = properties[key];
      const text = typeof value === "boolean" ? value ? "Yes" : "No" : value ?? "Not recorded";
      return <div key={key}><dt>{label}</dt><dd>{statuses.includes(key)
        ? <span className="status" data-tone={statusTone(key, value)}>{text === "" ? "Not recorded" : text}</span>
        : text === "" ? "Not recorded" : text}</dd></div>;
    })}</dl>}
    {edge && properties.concept_name_conflict === true && <p className="conflict-note">
      The source concept and catalog concept disagree. This mapping is excluded in Evidence-filtered mode.
    </p>}
    {node && <p className="mono muted">{node.id}</p>}
    {links.length > 0 && <ul className="source-links">{links.map(({ href, label }) =>
      <li key={href}><a className="inline-link" href={href} target="_blank" rel="noreferrer">{label} ↗</a>
        <small className="source-url">{href}</small></li>)}</ul>}
  </div>;
}
