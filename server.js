import express from "express";
import cors from "cors";
import Database from "better-sqlite3";

const app = express();
const PORT = process.env.PORT || 4000;
const db = new Database("statesync.db");

app.use(cors());
app.use(express.json({ limit: "1mb" }));

db.exec(`
  CREATE TABLE IF NOT EXISTS workspaces (
    id TEXT PRIMARY KEY,
    state TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  )
`);

const starterState = {
  title: "My recovered workspace",
  notes: "Start editing here. Your work is saved automatically.",
  stage: "Planning",
  activeTab: "Editor",
  selectedComponents: ["Chart", "Text"],
  scrollPosition: 0,
  permissions: "Anyone with workspace ID",
  calculations: { total: 0, formula: "Add your calculations here" },
  completedActions: [],
  updatedBy: "A device"
};

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "StateSync API" });
});

app.get("/api/workspaces/:id", (req, res) => {
  const id = String(req.params.id || "").trim().slice(0, 80);
  if (!id) return res.status(400).json({ error: "Workspace ID is required" });

  let row = db.prepare("SELECT * FROM workspaces WHERE id = ?").get(id);
  if (!row) {
    const now = new Date().toISOString();
    db.prepare("INSERT INTO workspaces (id, state, version, updated_at) VALUES (?, ?, 1, ?)")
      .run(id, JSON.stringify(starterState), now);
    row = db.prepare("SELECT * FROM workspaces WHERE id = ?").get(id);
  }
  res.json({
    id: row.id,
    state: JSON.parse(row.state),
    version: row.version,
    updatedAt: row.updated_at
  });
});

app.put("/api/workspaces/:id", (req, res) => {
  const id = String(req.params.id || "").trim().slice(0, 80);
  const { state, expectedVersion } = req.body || {};
  if (!id || !state || typeof state !== "object" || Array.isArray(state)) {
    return res.status(400).json({ error: "A valid workspace ID and state object are required" });
  }

  const current = db.prepare("SELECT * FROM workspaces WHERE id = ?").get(id);
  const now = new Date().toISOString();

  if (!current) {
    const version = 1;
    db.prepare("INSERT INTO workspaces (id, state, version, updated_at) VALUES (?, ?, ?, ?)")
      .run(id, JSON.stringify(state), version, now);
    return res.json({ ok: true, version, updatedAt: now });
  }

  if (Number(expectedVersion) !== current.version) {
    return res.status(409).json({
      error: "VERSION_CONFLICT",
      message: "A newer workspace version exists.",
      current: {
        state: JSON.parse(current.state),
        version: current.version,
        updatedAt: current.updated_at
      }
    });
  }

  const nextVersion = current.version + 1;
  db.prepare("UPDATE workspaces SET state = ?, version = ?, updated_at = ? WHERE id = ?")
    .run(JSON.stringify(state), nextVersion, now, id);

  res.json({ ok: true, version: nextVersion, updatedAt: now });
});

app.listen(PORT, () => {
  console.log(`StateSync API listening on http://localhost:${PORT}`);
});
