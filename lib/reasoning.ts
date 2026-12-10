import { passesEvidence } from "./evidence.ts";
import type { Entity, Exploration, FactPath, Finding, Mode, Proof, Rule } from "./model.ts";
import { mergeGraph } from "./subgraph.ts";

export type Facts = {
  work: FactPath[];
  performs: FactPath[];
  unlinkedWork?: FactPath[];
  covers: FactPath[];
  taxonomy: FactPath[];
  indirectAvailable: boolean;
};

export function reason(root: Entity, facts: Facts, mode: Mode): Exploration {
  const findings = new Map<string, Finding>();
  const proofKeys = new Set<string>();
  const excludedUses = new Set<string>();
  const excludedCovers = new Set<string>();
  const mappedTasks = new Set<string>();

  function add(entity: Entity, path: FactPath, rules: Rule[] = []) {
    if (entity.key === root.key) return;
    const signature = JSON.stringify([entity.key, path.edges.map((edge) => edge.key)]);
    if (proofKeys.has(signature)) return;
    proofKeys.add(signature);
    const proof: Proof = { ...path, rules };
    const finding = findings.get(entity.key);
    if (finding) finding.proofs.push(proof);
    else findings.set(entity.key, { entity, proofs: [proof] });
  }

  function accepts(path: FactPath) {
    let accepted = true;
    for (const edge of path.edges) {
      const from = path.nodes.find((node) => node.key === edge.from);
      if (passesEvidence(edge, mode, from?.kind)) continue;
      (edge.type === "USES" ? excludedUses : excludedCovers).add(edge.key);
      accepted = false;
    }
    return accepted;
  }

  const taxonomies = indexPaths(facts.taxonomy, 0);
  function addTaxonomy(concept: Entity, prefix: FactPath, rules: Rule[] = []) {
    for (const tax of taxonomies.get(concept.key) ?? []) {
      const units = join(prefix, slice(tax, 2));
      add(tax.nodes[1], units, rules);
      add(tax.nodes[2], join(prefix, tax), rules);
    }
  }

  const covers = indexPaths(facts.covers.filter(accepts), 1);
  if (root.kind === "Concept") addTaxonomy(root, { nodes: [root], edges: [] });

  if (root.kind === "Role") {
    for (const performs of facts.performs) add(performs.nodes[1], performs);
  }

  if (root.kind !== "Role") {
    for (const paths of covers.values()) {
      for (const path of paths) {
        const [course, concept] = path.nodes;
        add(root.kind === "Course" ? concept : course, path);
        if (root.kind === "Course") addTaxonomy(concept, path);
      }
    }
  }

  if (root.kind !== "Role") {
    for (const work of facts.unlinkedWork ?? []) {
      if (!accepts(work)) continue;
      const [task, concept] = work.nodes;
      const coursePaths = root.kind === "Course" ? covers.get(concept.key) ?? [] : [undefined];
      for (const coursePath of coursePaths) add(task, coursePath ? join(work, coursePath) : work);
    }
  }

  for (const work of facts.work) {
    if (!accepts(work)) continue;
    const [role, task] = work.nodes;
    const concept = work.nodes[work.nodes.length - 1];
    const rules: Rule[] = work.edges.length > 2 ? ["R1", "R2"] : ["R1"];
    if (root.kind === "Role") {
      mappedTasks.add(task.key);
      add(concept, work, rules);
      addTaxonomy(concept, work, rules);
      for (const path of covers.get(concept.key) ?? []) {
        add(path.nodes[0], join(work, path), [...rules, "R3"]);
      }
      continue;
    }

    // Reverse exploration uses the same premises and conclusions, with the course
    // edge included only when the selected input is a course.
    const coursePaths = root.kind === "Course" ? covers.get(concept.key) ?? [] : [undefined];
    for (const coursePath of coursePaths) {
      const proof = coursePath ? join(work, coursePath) : work;
      const applied: Rule[] = coursePath ? [...rules, "R3"] : rules;
      add(task, proof, applied);
      add(role, proof, applied);
    }
  }

  const groups: Exploration["groups"] = {};
  const compare = (a: string, b: string) => a.localeCompare(b, "en");
  for (const finding of findings.values()) {
    finding.proofs.sort((a, b) =>
      a.rules.length - b.rules.length ||
      a.edges.length - b.edges.length ||
      compare(a.edges.map((edge) => edge.key).join("|"), b.edges.map((edge) => edge.key).join("|")),
    );
    (groups[finding.entity.kind] ??= []).push(finding);
  }
  for (const group of Object.values(groups)) {
    group.sort((a, b) => compare(a.entity.name, b.entity.name) || compare(a.entity.key, b.entity.key));
  }

  return {
    root, groups, mode,
    graph: mergeGraph({ nodes: [root], edges: [] }, ...[...findings.values()].flatMap(({ proofs }) => proofs)),
    indirectAvailable: facts.indirectAvailable,
    excluded: { uses: excludedUses.size, covers: excludedCovers.size },
    uncoveredTasks: root.kind === "Role" ? (groups.TechnicalTask ?? []).length - mappedTasks.size : 0,
  };
}

function indexPaths(paths: FactPath[], position: number) {
  const lookup = new Map<string, FactPath[]>();
  for (const path of paths) {
    const key = path.nodes[position].key;
    const entries = lookup.get(key);
    if (entries) entries.push(path);
    else lookup.set(key, [path]);
  }
  return lookup;
}

function slice(path: FactPath, length: number): FactPath {
  return { nodes: path.nodes.slice(0, length), edges: path.edges.slice(0, length - 1) };
}

function join(first: FactPath, second: FactPath): FactPath {
  return {
    nodes: [...new Map([...first.nodes, ...second.nodes].map((node) => [node.key, node])).values()],
    edges: [...first.edges, ...second.edges],
  };
}

export function conclusions(proof: Proof): string[] {
  const [role, , direct] = proof.nodes;
  if (!proof.rules.length) return [];
  const names = new Map(proof.nodes.map((node) => [node.key, node]));
  const courseEdge = proof.edges.find((edge) => edge.type === "COVERS");
  const lastUses = proof.edges.findLast((edge) => edge.type === "USES");
  const course = courseEdge && names.get(courseEdge.from);
  const relevantConcept = lastUses && names.get(lastUses.to);
  const result = [`R1 · ${direct.name} is directly relevant to ${role.name}.`];
  if (proof.rules.includes("R2") && relevantConcept) {
    result.push(`R2 · ${relevantConcept.name} is indirectly relevant to ${role.name}.`);
  }
  if (proof.rules.includes("R3") && course && relevantConcept) {
    result.push(`R3 · ${course.name} is relevant to ${role.name} through ${relevantConcept.name}.`);
  }
  return result;
}
