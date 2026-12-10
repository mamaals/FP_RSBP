import type { Rule } from "./model.ts";

export const example = {
  role: "Role:15-1243.00",
  task: "TechnicalTask:T052",
  concept: "Concept:C048",
  course: "Course:EF234404",
};

export const sources = [
  { name: "IndusSeer dataset", note: "Source worksheets and evidence audit", href: "https://docs.google.com/spreadsheets/d/1gZbUiBg7XFWWbTslxN6F6Y-8eiAqTTVxvAv9RZ23eto/edit?gid=285672329" },
  { name: "O*NET", note: "Professional roles and technical tasks", href: "https://www.onetonline.org/" },
  { name: "CS2023", note: "Computer science knowledge taxonomy", href: "https://doi.org/10.1145/3664191" },
  { name: "ITS Module Handbook", note: "Informatics curriculum and syllabus evidence", href: "https://www.its.ac.id/informatika/en/academic/study-program/bachelor-degree/curriculum-handbook-and-syllabus-for-undergraduate-study-program/" },
];

export const rules: Record<Rule, { name: string; formula: string }> = {
  R1: { name: "Direct concept relevance", formula: "PERFORMS(r, t) ∧ USES(t, c) → Relevant(r, c)" },
  R2: { name: "Indirect concept relevance", formula: "Relevant(r, c₁) ∧ USES(c₁, c₂) → Relevant(r, c₂)" },
  R3: { name: "Course relevance", formula: "Relevant(r, c) ∧ COVERS(s, c) → RelevantCourse(r, s)" },
};

export const modeDescriptions = {
  filtered: "Requires sourced concept mappings and explicit or close syllabus matches.",
  exploratory: "Includes disputed, inferred and unreviewed mappings in the selected subgraph.",
};
