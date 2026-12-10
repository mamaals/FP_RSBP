CREATE CONSTRAINT indusseer_full_key IF NOT EXISTS FOR (n:IndusSeerFull) REQUIRE n.graph_key IS UNIQUE;
