UNWIND [{`graph_key`: "KnowledgeArea:AI", `id`: "AI", `name`: "Artificial Intelligence (AI)"},
{`graph_key`: "KnowledgeArea:AL", `id`: "AL", `name`: "Algorithmic Foundations (AL)"},
{`graph_key`: "KnowledgeArea:AR", `id`: "AR", `name`: "Architecture and Organization (AR)"},
{`graph_key`: "KnowledgeArea:DM", `id`: "DM", `name`: "Data Management (DM)"},
{`graph_key`: "KnowledgeArea:FPL", `id`: "FPL", `name`: "Foundations of Programming Languages (FPL)"},
{`graph_key`: "KnowledgeArea:GIT", `id`: "GIT", `name`: "Graphics and Interactive Techniques (GIT)"},
{`graph_key`: "KnowledgeArea:HCI", `id`: "HCI", `name`: "Human-Computer Interaction (HCI)"},
{`graph_key`: "KnowledgeArea:MSF", `id`: "MSF", `name`: "Mathematical and Statistical Foundations (MSF)"},
{`graph_key`: "KnowledgeArea:NC", `id`: "NC", `name`: "Networking and Communication (NC)"},
{`graph_key`: "KnowledgeArea:OS", `id`: "OS", `name`: "Operating Systems (OS)"},
{`graph_key`: "KnowledgeArea:PDC", `id`: "PDC", `name`: "Parallel and Distributed Computing (PDC)"},
{`graph_key`: "KnowledgeArea:SDF", `id`: "SDF", `name`: "Software Development Fundamentals (SDF)"},
{`graph_key`: "KnowledgeArea:SE", `id`: "SE", `name`: "Software Engineering (SE)"},
{`graph_key`: "KnowledgeArea:SEC", `id`: "SEC", `name`: "Security (SEC)"},
{`graph_key`: "KnowledgeArea:SEP", `id`: "SEP", `name`: "Society, Ethics and Professionalism (SEP)"},
{`graph_key`: "KnowledgeArea:SF", `id`: "SF", `name`: "Systems Fundamentals (SF)"},
{`graph_key`: "KnowledgeArea:SPD", `id`: "SPD", `name`: "Specialized Platform Development (SPD)"}] AS row
MERGE (n:IndusSeerFull:KnowledgeArea {graph_key: row.graph_key})
SET n += row
RETURN count(*) AS imported;
