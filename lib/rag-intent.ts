import type { Entity, Kind } from "./model.ts";

export type RagIntent = "courses" | "concepts" | "roles" | "tasks" | "project" | "overview";
export type QueryPlan = { intent: RagIntent; targets: Kind[]; followUp: boolean };

const kindsByIntent: Record<RagIntent, Kind[]> = {
  courses: ["Course"],
  concepts: ["Concept"],
  roles: ["Role"],
  tasks: ["TechnicalTask"],
  project: ["Concept", "Course"],
  overview: ["Course", "Concept", "Role", "TechnicalTask", "KnowledgeUnit", "KnowledgeArea"],
};

export function understandQuestion(question: string): QueryPlan {
  const text = question.toLowerCase().trim();
  const followUp = /^(terus|lalu|dan|kalau begitu|kalo begitu|what about|and|then|which of (these|those)|mana yang|yang mana)\b/i.test(text)
    || /\b(it(u|s)?|tersebut|these|those|them|that role|that course|dulu)\b/.test(text);
  let intent: RagIntent = "overview";
  if (/\b(mau (bikin|buat|membuat)|ingin (bikin|buat|membuat)|proyek|project|build (a|an)|develop (a|an))\b/.test(text)) intent = "project";
  else {
    const inquiries: Array<[RagIntent, RegExp]> = [
      ["courses", /\b(mata kuliah|matkul|matakuliah|kuliah|courses?)\b/],
      ["concepts", /\b(konsep|materi|concepts?|topics?)\b/],
      ["roles", /\b(profesi|pekerjaan|karier|karir|roles?|jobs?|careers?|occupations?|siapa|who)\b/],
      ["tasks", /\b(tugas|aktivitas|tasks?|responsibilities|activities)\b/],
    ];
    // The first explicitly requested output type wins; entity names later in the
    // question describe the subject rather than changing the desired output.
    const requests = inquiries.map(([kind, pattern]) => ({ kind, index: text.search(pattern) }))
      .filter(({ index }) => index >= 0).sort((a, b) => a.index - b.index);
    if (requests.length && (/\b(apa|mana|what|which|who|siapa|rekomendasi|recommend|sebutkan|list|show|pelajari|related|relevan)\b/.test(text) ||
      requests[0].index === 0)) intent = requests[0].kind;
    if (intent === "overview" && /\b(harus dipelajari|perlu dipelajari|what (should|to) learn|what (should|do) i learn)\b/.test(text)) intent = "concepts";
    if (/\b(dipakai|digunakan|uses?|used)\b.*\b(apa|what|siapa|who)\b/.test(text) && intent === "overview") intent = "tasks";
  }
  return { intent, targets: kindsByIntent[intent], followUp };
}

export function canonical(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()
    .split(/\s+/).map((token) => token.length > 4 && token.endsWith("s") && !token.endsWith("ss") ? token.slice(0, -1) : token).join(" ");
}

export function namedEntities(question: string, entities: Entity[]): Entity[] {
  const q = ` ${canonical(question)} `;
  const matched = entities.flatMap((entity) => {
    const aliases = [entity.name, entity.properties.name_id].filter((name): name is string => typeof name === "string")
      .map(canonical).filter((name) => name.length >= 2 && q.includes(` ${name} `));
    return aliases.length ? [{ entity, alias: aliases.sort((a, b) => b.length - a.length)[0] }] : [];
  }).sort((a,b) => b.alias.length - a.alias.length || a.entity.name.localeCompare(b.entity.name));
  // Prefer the specific entity over a generic entity whose entire name is part
  // of the more specific match; do not suppress distinct named subjects.
  return matched.filter((item, i) => !matched.slice(0,i).some((other) =>
    other.alias !== item.alias && ` ${other.alias} `.includes(` ${item.alias} `)))
    .map(({ entity }) => entity);
}

export function subjectText(question: string): string {
  return question.toLowerCase()
    .replace(/\b(mata kuliah|matkul|matakuliah|kuliah|courses?|concepts?|konsep|materi|roles?|profesi|pekerjaan|tasks?|tugas|karier|karir|apa|apakah|saja|yang|untuk|relevan|terkait|paling|belajar|dipelajari|pelajari|sebutkan|rekomendasi|harus|perlu|menjadi|jadi|ingin|mau|bikin|buat|gw|gue|aku|saya|lu|kamu|what|which|who|how|should|can|do|are|is|for|to|learn|recommend|related|relevant|become|list|show|the|a|an|and|dan|dengan|terus|lalu|dulu|ini|itu|tersebut|those|these|them|of|in|use|uses|used|dipakai|digunakan|di|bidang|minat|tertarik|interested|interest|want|be|take|study|i|my|sebagai|tentang|mengenai|berkaitan|dari|pada|kalau|kalo|bekerja|kerja)\b/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu," ").trim();
}
