/**
 * Persistent full-text search for the knowledge-base Host.
 * Uses Node's built-in SQLite (node:sqlite) with FTS5 trigram for 3+ char
 * tokens. One- and two-character tokens use SQLite instr() against the
 * indexed rows, so short Chinese queries still work. If the runtime lacks
 * node:sqlite, callers fall back to the in-memory linear scorer.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const SCHEMA_VERSION = '1';
let sqliteModuleCache;

export function getSqliteModule() {
  if (sqliteModuleCache !== undefined) return sqliteModuleCache;
  try {
    let mod = null;
    if (typeof process.getBuiltinModule === 'function') mod = process.getBuiltinModule('node:sqlite');
    if (!mod) {
      const require = createRequire(import.meta.url);
      mod = require('node:sqlite');
    }
    sqliteModuleCache = mod && mod.DatabaseSync ? mod : null;
  } catch (_error) { sqliteModuleCache = null; }
  return sqliteModuleCache;
}

function messageOf(error) { return error && error.message ? error.message : String(error); }
function indexFileFor(root, dir) {
  const key = crypto.createHash('sha1').update(String(root).replace(/\\/g, '/').toLowerCase()).digest('hex').slice(0, 24);
  return path.join(dir, key + '.sqlite');
}

export class SearchStore {
  constructor(root, dir) {
    this.root = root;
    this.dir = dir;
    this.file = indexFileFor(root, dir);
    this.db = null;
    this.backend = 'memory';
    this.error = null;
    this.indexedDocs = 0;
    this.lastSyncAt = null;
    this.lastSync = null;
    this.open();
  }

  open() {
    const mod = getSqliteModule();
    if (!mod || !mod.DatabaseSync) {
      this.error = '当前运行时没有 node:sqlite，搜索回退到内存扫描。';
      this.backend = 'memory';
      return false;
    }
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      const db = new mod.DatabaseSync(this.file);
      db.exec('PRAGMA busy_timeout = 2000');
      db.exec('PRAGMA journal_mode = DELETE');
      db.exec("CREATE TABLE IF NOT EXISTS kb_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
      db.exec("CREATE TABLE IF NOT EXISTS kb_docs (rowid INTEGER PRIMARY KEY AUTOINCREMENT, path TEXT NOT NULL UNIQUE, path_l TEXT NOT NULL, title_l TEXT NOT NULL, tags_l TEXT NOT NULL, body_l TEXT NOT NULL, sig TEXT NOT NULL, kind TEXT NOT NULL, mtime INTEGER NOT NULL)");
      db.exec("CREATE VIRTUAL TABLE IF NOT EXISTS kb_fts USING fts5(path UNINDEXED, path_l, title_l, tags_l, body_l, tokenize='trigram')");
      this.db = db;
      this.backend = 'sqlite';
      this.error = null;
      const row = db.prepare('SELECT value FROM kb_meta WHERE key = ?').get('schema_version');
      if (row && String(row.value) !== SCHEMA_VERSION) this.reset();
      this.setMeta('schema_version', SCHEMA_VERSION);
      this.setMeta('root', this.root);
      this.indexedDocs = Number(db.prepare('SELECT count(*) AS n FROM kb_docs').get().n || 0);
      return true;
    } catch (error) {
      this.fail(error);
      return false;
    }
  }

  setMeta(key, value) {
    if (!this.db) return;
    this.db.prepare('INSERT INTO kb_meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
  }

  fail(error) {
    this.error = messageOf(error);
    this.backend = 'memory';
    try { if (this.db) this.db.close(); } catch (_error) { /* best effort */ }
    this.db = null;
  }

  close() {
    try { if (this.db) this.db.close(); } catch (_error) { /* best effort */ }
    this.db = null;
  }

  /** Clear all indexed rows; the next sync re-adds every current document. */
  reset() {
    if (!this.db) return false;
    try {
      this.db.exec('BEGIN IMMEDIATE');
      this.db.exec('DELETE FROM kb_fts');
      this.db.exec('DELETE FROM kb_docs');
      this.db.exec('COMMIT');
      this.indexedDocs = 0;
      this.setMeta('last_sync', new Date().toISOString());
      return true;
    } catch (error) {
      try { this.db.exec('ROLLBACK'); } catch (_rollbackError) { /* ignore */ }
      this.fail(error);
      return false;
    }
  }

  signatureOf(doc) {
    const hash = crypto.createHash('sha1');
    hash.update(String(doc.title || ''));
    hash.update('\u0000');
    hash.update((doc.tags || []).join('\u0000'));
    hash.update('\u0000');
    hash.update(doc.kind === 'markdown' || doc.kind === 'text' || doc.kind === 'code' ? String(doc.content || '') : String(doc.plain || ''));
    return hash.digest('hex');
  }

  /** Insert/update changed rows and delete rows whose files disappeared. */
  sync(docs) {
    if (!this.db) return null;
    const prepared = docs.map((doc) => ({
      path: doc.path,
      pathL: doc.path.toLowerCase(),
      titleL: String(doc.title || '').toLowerCase(),
      tagsL: (doc.tags || []).join(' ').toLowerCase(),
      bodyL: (doc.kind === 'markdown' || doc.kind === 'text' || doc.kind === 'code' ? String(doc.content || '') : String(doc.plain || '')).toLowerCase(),
      sig: this.signatureOf(doc),
      kind: doc.kind,
      mtime: Math.round(Number(doc.mtime) || 0),
    }));
    try {
      const existing = new Map();
      for (const row of this.db.prepare('SELECT rowid, path, sig FROM kb_docs').all()) existing.set(row.path, row);
      const current = new Set(prepared.map((d) => d.path));
      const delFts = this.db.prepare('DELETE FROM kb_fts WHERE rowid = ?');
      const delDoc = this.db.prepare('DELETE FROM kb_docs WHERE rowid = ?');
      const insDoc = this.db.prepare('INSERT INTO kb_docs(path, path_l, title_l, tags_l, body_l, sig, kind, mtime) VALUES(?, ?, ?, ?, ?, ?, ?, ?)');
      const insFts = this.db.prepare('INSERT INTO kb_fts(rowid, path, path_l, title_l, tags_l, body_l) VALUES(?, ?, ?, ?, ?, ?)');
      let updated = 0;
      let removed = 0;
      let unchanged = 0;
      this.db.exec('BEGIN IMMEDIATE');
      try {
        for (const doc of prepared) {
          const old = existing.get(doc.path);
          if (old && old.sig === doc.sig) { unchanged += 1; continue; }
          if (old) { delFts.run(old.rowid); delDoc.run(old.rowid); }
          const result = insDoc.run(doc.path, doc.pathL, doc.titleL, doc.tagsL, doc.bodyL, doc.sig, doc.kind, doc.mtime);
          insFts.run(Number(result.lastInsertRowid), doc.path, doc.pathL, doc.titleL, doc.tagsL, doc.bodyL);
          updated += 1;
        }
        for (const [p, old] of existing) {
          if (current.has(p)) continue;
          delFts.run(old.rowid);
          delDoc.run(old.rowid);
          removed += 1;
        }
        this.db.exec('COMMIT');
      } catch (error) {
        try { this.db.exec('ROLLBACK'); } catch (_rollbackError) { /* ignore */ }
        throw error;
      }
      this.indexedDocs = prepared.length;
      this.lastSyncAt = new Date().toISOString();
      this.lastSync = { updated: updated, removed: removed, unchanged: unchanged };
      this.lastSyncCounts = { updated: updated, removed: removed, unchanged: unchanged };
      this.setMeta('last_sync', this.lastSyncAt);
      return this.lastSync;
    } catch (error) {
      this.fail(error);
      return null;
    }
  }

  /**
   * Return a lower-cased path set matching every term. Long terms go through
   * FTS5 trigram MATCH; short terms use instr() over indexed columns. Returns
   * null when the persistent index is unavailable so callers can fall back.
   */
  candidates(terms) {
    if (!this.db) return null;
    try {
      let intersection = null;
      let usedFts = false;
      let usedInstr = false;
      // Each entry is one query term or an array of synonym variants. Variants
      // inside a group are OR-ed; the original query terms are AND-ed together.
      for (const entry of terms) {
        const variants = (Array.isArray(entry) ? entry : [entry]).filter((v) => typeof v === 'string' && v.length > 0);
        if (!variants.length) return { paths: new Set(), method: 'fts5' };
        let groupSet = null;
        for (const term of variants) {
          let rows = null;
          if (Array.from(term).length >= 3) {
            try {
              rows = this.db.prepare('SELECT path FROM kb_fts WHERE kb_fts MATCH ?').all('"' + term.replace(/"/g, '""') + '"');
              usedFts = true;
            } catch (_ftsError) { rows = null; }
          }
          if (!rows) {
            rows = this.db.prepare('SELECT path FROM kb_docs WHERE instr(path_l, ?) > 0 OR instr(title_l, ?) > 0 OR instr(tags_l, ?) > 0 OR instr(body_l, ?) > 0').all(term, term, term, term);
            usedInstr = true;
          }
          if (!groupSet) groupSet = new Set();
          for (const row of rows) groupSet.add(String(row.path).toLowerCase());
        }
        if (!groupSet) groupSet = new Set();
        if (intersection === null) intersection = groupSet;
        else { for (const value of intersection) { if (!groupSet.has(value)) intersection.delete(value); } }
        if (intersection.size === 0) break;
      }
      const method = usedFts && usedInstr ? 'mixed' : usedInstr ? 'sqlite-instr' : 'fts5';
      return { paths: intersection === null ? null : intersection, method: method };
    } catch (error) {
      this.fail(error);
      return null;
    }
  }

  stats() {
    if (this.backend === 'sqlite' && this.db) {
      return {
        backend: 'sqlite',
        engine: 'SQLite FTS5 trigram',
        available: true,
        indexedDocs: this.indexedDocs,
        lastSyncAt: this.lastSyncAt,
        lastSync: this.lastSync,
        error: null,
      };
    }
    return {
      backend: 'memory',
      engine: '内存全文扫描',
      available: false,
      indexedDocs: 0,
      lastSyncAt: null,
      lastSync: null,
      error: this.error || null,
    };
  }
}
