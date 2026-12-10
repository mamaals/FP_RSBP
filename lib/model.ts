export const kinds = ["Role", "TechnicalTask", "Concept", "Course", "KnowledgeUnit", "KnowledgeArea"] as const;
export type Kind = typeof kinds[number];
export type InputKind = "Role" | "Course" | "Concept";
export type Mode = "filtered" | "exploratory";
export type Properties = Record<string, string | number | boolean>;

export type Entity = {
  key: string;
  id: string;
  name: string;
  kind: Kind;
  properties: Properties;
};

export type Relation = {
  key: string;
  from: string;
  to: string;
  type: "PERFORMS" | "USES" | "COVERS" | "PART_OF";
  properties: Properties;
};

export type FactPath = { nodes: Entity[]; edges: Relation[] };
export type ExplorationGraph = FactPath;
export type Rule = "R1" | "R2" | "R3";
export type Proof = FactPath & { rules: Rule[] };
export type Finding = { entity: Entity; proofs: Proof[] };
export type Groups = Partial<Record<Kind, Finding[]>>;

export type Exploration = {
  root: Entity;
  groups: Groups;
  graph: ExplorationGraph;
  mode: Mode;
  indirectAvailable: boolean;
  excluded: { uses: number; covers: number };
  uncoveredTasks: number;
};

export type Catalog = {
  entities: Entity[];
  counts: Partial<Record<Kind, number>>;
  relationships: number;
};

export const kindNames: Record<Kind, string> = {
  Role: "Role",
  TechnicalTask: "Technical task",
  Concept: "Concept",
  Course: "Course",
  KnowledgeUnit: "Knowledge unit",
  KnowledgeArea: "Knowledge area",
};

export const ruleText: Record<Rule, string> = {
  R1: "A role uses the concepts required by the tasks it performs.",
  R2: "A role indirectly uses concepts required by a concept it already uses.",
  R3: "A course is relevant to a role when it covers a concept that role uses.",
};
