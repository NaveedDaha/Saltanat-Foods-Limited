import { DurableObject } from "cloudflare:workers";
import { emptyState } from "../../js/clerk.js";

export class ChatSession extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS desk (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          data TEXT NOT NULL
        )
      `);
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS seen (
          message_id TEXT PRIMARY KEY
        )
      `);
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS turns (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          role TEXT NOT NULL,
          created_at TEXT NOT NULL
        )
      `);
    });
  }

  async claim(messageId: string): Promise<boolean> {
    const existing = this.ctx.storage.sql
      .exec<{ message_id: string }>("SELECT message_id FROM seen WHERE message_id = ?", messageId)
      .toArray();
    if (existing.length > 0) return false;
    this.ctx.storage.sql.exec("INSERT INTO seen (message_id) VALUES (?)", messageId);
    return true;
  }

  async load(): Promise<ReturnType<typeof emptyState>> {
    const rows = this.ctx.storage.sql
      .exec<{ data: string }>("SELECT data FROM desk WHERE id = 1")
      .toArray();
    if (!rows.length) return emptyState();
    return Object.assign(emptyState(), JSON.parse(rows[0].data) as ReturnType<typeof emptyState>);
  }

  async save(state: ReturnType<typeof emptyState>, countTurn: boolean): Promise<void> {
    this.ctx.storage.sql.exec(
      "INSERT INTO desk (id, data) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data",
      JSON.stringify(state)
    );
    if (!countTurn) return;
    this.ctx.storage.sql.exec(
      "INSERT INTO turns (role, created_at) VALUES ('user', ?)",
      new Date().toISOString()
    );
  }

  async recentTurns(): Promise<number> {
    const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const rows = this.ctx.storage.sql
      .exec<{ n: number }>("SELECT COUNT(*) AS n FROM turns WHERE created_at > ?", since)
      .toArray();
    return Number(rows[0]?.n ?? 0);
  }
}
