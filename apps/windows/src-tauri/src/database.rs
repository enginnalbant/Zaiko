use rusqlite::{params, Connection, Result as SqlResult};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalOutboxEntry {
    pub command_id: String,
    pub idempotency_key: String,
    pub command_type: String,
    pub aggregate_id: String,
    pub payload_json: String,
    pub payload_hash: String,
    pub state: String,
    pub created_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GraphNeighborHit {
    pub node_id: String,
    pub entity_uri: String,
    pub relation_type: String,
    pub depth: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DualDbHealthReport {
    pub app_db_schema_version: i32,
    pub ai_db_schema_version: i32,
    pub app_journal_mode: String,
    pub ai_journal_mode: String,
    pub queued_outbox_count: i64,
    pub verified_graph_edges: i64,
    pub ai_candidate_count: i64,
    pub last_applied_cursor: String,
}

/// Physically separated Windows Local Application DB (`zaiko_win_app.db`)
/// and AI Knowledge DB (`zaiko_win_ai.db`) with WAL mode and non-destructive migrations.
pub struct WindowsDualDatabaseEngine {
    app_conn: Connection,
    ai_conn: Connection,
    pub app_db_path: Option<PathBuf>,
}

impl WindowsDualDatabaseEngine {
    pub fn open_in_dir(data_dir: &Path) -> SqlResult<Self> {
        std::fs::create_dir_all(data_dir).ok();
        let app_path = data_dir.join("zaiko_win_app.db");
        let ai_path = data_dir.join("zaiko_win_ai.db");
        let app_conn = Connection::open(&app_path)?;
        let ai_conn = Connection::open(&ai_path)?;
        let engine = Self {
            app_conn,
            ai_conn,
            app_db_path: Some(app_path),
        };
        engine.run_migrations()?;
        Ok(engine)
    }

    pub fn open_in_memory() -> SqlResult<Self> {
        let engine = Self {
            app_conn: Connection::open_in_memory()?,
            ai_conn: Connection::open_in_memory()?,
            app_db_path: None,
        };
        engine.run_migrations()?;
        Ok(engine)
    }

    fn run_migrations(&self) -> SqlResult<()> {
        self.app_conn.execute_batch(
            "PRAGMA foreign_keys = ON;
             PRAGMA journal_mode = WAL;
             CREATE TABLE IF NOT EXISTS schema_meta (
                 key TEXT PRIMARY KEY,
                 value TEXT NOT NULL
             );
             INSERT OR IGNORE INTO schema_meta (key, value) VALUES ('schema_version', '2');
             INSERT OR IGNORE INTO schema_meta (key, value) VALUES ('last_cursor', 'cur_0');

             CREATE TABLE IF NOT EXISTS local_products_cache (
                 part_id TEXT PRIMARY KEY,
                 sku TEXT NOT NULL UNIQUE,
                 name TEXT NOT NULL,
                 available_milli INTEGER NOT NULL DEFAULT 0,
                 minimum_stock_milli INTEGER NOT NULL DEFAULT 0,
                 reorder_point_milli INTEGER NOT NULL DEFAULT 0,
                 target_stock_milli INTEGER NOT NULL DEFAULT 0,
                 maximum_stock_milli INTEGER NOT NULL DEFAULT 0,
                 server_version INTEGER NOT NULL DEFAULT 1,
                 updated_at_ms INTEGER NOT NULL
             );

             CREATE TABLE IF NOT EXISTS local_outbox_commands (
                 command_id TEXT PRIMARY KEY,
                 idempotency_key TEXT NOT NULL UNIQUE,
                 command_type TEXT NOT NULL,
                 aggregate_id TEXT NOT NULL,
                 payload_json TEXT NOT NULL,
                 payload_hash TEXT NOT NULL,
                 state TEXT NOT NULL DEFAULT 'QUEUED',
                 last_error TEXT,
                 created_at_ms INTEGER NOT NULL
             );

             -- Verified Application Graph (Zero AI confidence fields!)
             CREATE TABLE IF NOT EXISTS app_graph_nodes (
                 node_id TEXT PRIMARY KEY,
                 entity_uri TEXT NOT NULL UNIQUE,
                 entity_type TEXT NOT NULL,
                 label TEXT NOT NULL
             );

             CREATE TABLE IF NOT EXISTS app_graph_edges (
                 edge_id TEXT PRIMARY KEY,
                 source_node_id TEXT NOT NULL REFERENCES app_graph_nodes(node_id),
                 target_node_id TEXT NOT NULL REFERENCES app_graph_nodes(node_id),
                 relation_type TEXT NOT NULL
             );",
        )?;

        self.ai_conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             CREATE TABLE IF NOT EXISTS ai_schema_meta (
                 key TEXT PRIMARY KEY,
                 value TEXT NOT NULL
             );
             INSERT OR IGNORE INTO ai_schema_meta (key, value) VALUES ('schema_version', '2');

             CREATE TABLE IF NOT EXISTS ai_knowledge_docs (
                 doc_id TEXT PRIMARY KEY,
                 source_uri TEXT NOT NULL,
                 title TEXT NOT NULL,
                 content TEXT NOT NULL,
                 indexed_at_ms INTEGER NOT NULL
             );

             CREATE TABLE IF NOT EXISTS ai_graph_candidates (
                 candidate_id TEXT PRIMARY KEY,
                 source_node_id TEXT NOT NULL,
                 target_node_id TEXT NOT NULL,
                 proposed_relation TEXT NOT NULL,
                 confidence REAL NOT NULL,
                 validation_state TEXT NOT NULL DEFAULT 'UNVERIFIED_CANDIDATE'
             );",
        )?;
        Ok(())
    }

    pub fn enqueue_command(&self, entry: &LocalOutboxEntry) -> SqlResult<()> {
        self.app_conn.execute(
            "INSERT OR IGNORE INTO local_outbox_commands
             (command_id, idempotency_key, command_type, aggregate_id, payload_json, payload_hash, state, created_at_ms)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                entry.command_id,
                entry.idempotency_key,
                entry.command_type,
                entry.aggregate_id,
                entry.payload_json,
                entry.payload_hash,
                entry.state,
                entry.created_at_ms
            ],
        )?;
        Ok(())
    }

    pub fn transition_command_state(&self, command_id: &str, next_state: &str, err_msg: Option<&str>) -> SqlResult<()> {
        self.app_conn.execute(
            "UPDATE local_outbox_commands SET state = ?1, last_error = ?2 WHERE command_id = ?3",
            params![next_state, err_msg, command_id],
        )?;
        Ok(())
    }

    pub fn list_pending_commands(&self) -> SqlResult<Vec<LocalOutboxEntry>> {
        let mut stmt = self.app_conn.prepare(
            "SELECT command_id, idempotency_key, command_type, aggregate_id, payload_json, payload_hash, state, created_at_ms
             FROM local_outbox_commands WHERE state IN ('QUEUED', 'RETRY_WAIT') ORDER BY created_at_ms ASC",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(LocalOutboxEntry {
                command_id: r.get(0)?,
                idempotency_key: r.get(1)?,
                command_type: r.get(2)?,
                aggregate_id: r.get(3)?,
                payload_json: r.get(4)?,
                payload_hash: r.get(5)?,
                state: r.get(6)?,
                created_at_ms: r.get(7)?,
            })
        })?;
        rows.collect()
    }

    pub fn upsert_verified_graph_relation(
        &self,
        src_id: &str,
        src_uri: &str,
        src_type: &str,
        src_label: &str,
        dst_id: &str,
        dst_uri: &str,
        dst_type: &str,
        dst_label: &str,
        edge_id: &str,
        rel_type: &str,
    ) -> SqlResult<()> {
        self.app_conn.execute(
            "INSERT OR REPLACE INTO app_graph_nodes (node_id, entity_uri, entity_type, label) VALUES (?1, ?2, ?3, ?4)",
            params![src_id, src_uri, src_type, src_label],
        )?;
        self.app_conn.execute(
            "INSERT OR REPLACE INTO app_graph_nodes (node_id, entity_uri, entity_type, label) VALUES (?1, ?2, ?3, ?4)",
            params![dst_id, dst_uri, dst_type, dst_label],
        )?;
        self.app_conn.execute(
            "INSERT OR REPLACE INTO app_graph_edges (edge_id, source_node_id, target_node_id, relation_type) VALUES (?1, ?2, ?3, ?4)",
            params![edge_id, src_id, dst_id, rel_type],
        )?;
        Ok(())
    }

    pub fn traverse_verified_graph_cte(&self, start_node_id: &str, max_depth: i32) -> SqlResult<Vec<GraphNeighborHit>> {
        let clamped_depth = max_depth.clamp(1, 5);
        let mut stmt = self.app_conn.prepare(
            "WITH RECURSIVE walk(node_id, rel, depth, visited) AS (
                SELECT
                  CASE WHEN source_node_id = ?1 THEN target_node_id ELSE source_node_id END,
                  relation_type,
                  1,
                  ',' || ?1 || ',' || (CASE WHEN source_node_id = ?1 THEN target_node_id ELSE source_node_id END) || ','
                FROM app_graph_edges
                WHERE source_node_id = ?1 OR target_node_id = ?1
                UNION ALL
                SELECT
                  CASE WHEN e.source_node_id = w.node_id THEN e.target_node_id ELSE e.source_node_id END,
                  e.relation_type,
                  w.depth + 1,
                  w.visited || (CASE WHEN e.source_node_id = w.node_id THEN e.target_node_id ELSE e.source_node_id END) || ','
                FROM app_graph_edges e
                JOIN walk w ON (e.source_node_id = w.node_id OR e.target_node_id = w.node_id)
                WHERE w.depth < ?2
                  AND instr(w.visited, ',' || (CASE WHEN e.source_node_id = w.node_id THEN e.target_node_id ELSE e.source_node_id END) || ',') = 0
            )
            SELECT DISTINCT w.node_id, n.entity_uri, w.rel, MIN(w.depth)
            FROM walk w
            JOIN app_graph_nodes n ON n.node_id = w.node_id
            GROUP BY w.node_id, n.entity_uri, w.rel
            ORDER BY MIN(w.depth) ASC",
        )?;

        let rows = stmt.query_map(params![start_node_id, clamped_depth], |r| {
            Ok(GraphNeighborHit {
                node_id: r.get(0)?,
                entity_uri: r.get(1)?,
                relation_type: r.get(2)?,
                depth: r.get(3)?,
            })
        })?;
        rows.collect()
    }

    pub fn update_cursor(&self, cursor: &str) -> SqlResult<()> {
        self.app_conn.execute(
            "INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('last_cursor', ?1)",
            params![cursor],
        )?;
        Ok(())
    }

    pub fn health_report(&self) -> SqlResult<DualDbHealthReport> {
        let app_journal: String = self.app_conn.query_row("PRAGMA journal_mode;", [], |r| r.get(0))?;
        let ai_journal: String = self.ai_conn.query_row("PRAGMA journal_mode;", [], |r| r.get(0))?;
        let queued: i64 = self.app_conn.query_row(
            "SELECT COUNT(*) FROM local_outbox_commands WHERE state IN ('QUEUED', 'RETRY_WAIT')",
            [],
            |r| r.get(0),
        )?;
        let edges: i64 = self.app_conn.query_row("SELECT COUNT(*) FROM app_graph_edges", [], |r| r.get(0))?;
        let candidates: i64 = self.ai_conn.query_row("SELECT COUNT(*) FROM ai_graph_candidates", [], |r| r.get(0))?;
        let cursor: String = self.app_conn.query_row(
            "SELECT value FROM schema_meta WHERE key = 'last_cursor'",
            [],
            |r| r.get(0),
        )?;

        Ok(DualDbHealthReport {
            app_db_schema_version: 2,
            ai_db_schema_version: 2,
            app_journal_mode: app_journal.to_uppercase(),
            ai_journal_mode: ai_journal.to_uppercase(),
            queued_outbox_count: queued,
            verified_graph_edges: edges,
            ai_candidate_count: candidates,
            last_applied_cursor: cursor,
        })
    }
}
