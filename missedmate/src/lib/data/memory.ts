/** In-memory Db used by the demo and the unit tests. Mirrors the unique constraints in the SQL schema. */
import type { Tables } from "@/lib/domain/types";
import { type Db, DuplicateError, type Query, type TableName, type Where, cleanSearch } from "./db";

type Row = Record<string, unknown>;

const UNIQUE: Partial<Record<TableName, string[][]>> = {
  business_members: [["business_id", "user_id"]], business_invites: [["business_id", "email"], ["token"]],
  business_settings: [["business_id"]], subscriptions: [["business_id"]], contacts: [["business_id", "phone"]],
  conversations: [["business_id", "phone"]], messages: [["twilio_sid"], ["business_id", "dedupe_key"]],
  calls: [["twilio_call_sid"]], follow_ups: [["lead_id", "type"]], webhook_events: [["provider", "event_id"]],
  phone_numbers: [["number"]], customer_links: [["token_hash"]],
};

const DEFAULTS: Partial<Record<TableName, Row>> = {
  business_members: {}, contacts: { opted_out_at: null, last_auto_reply_at: null },
  leads: { customer_name: null, email: null, postcode: null, service: null, job_description: null, urgency: "unknown", status: "new", estimated_value_pence: null, ai_summary: null, quoted_at: null, last_contact_at: null },
  conversations: { mode: "ai", needs_attention: false, ai_turns: 0 },
  messages: { kind: "reply", twilio_sid: null, dedupe_key: null, error: null, attempts: 0, next_retry_at: null },
  calls: { status: "ringing", dial_status: null, accepted: false, lead_id: null, auto_reply: null, duration_seconds: null },
  follow_ups: { status: "pending", note: null, processed_at: null },
  bookings: { suggested_at: null, status: "requested", notes: null },
  businesses: { twilio_number: null }, business_invites: { accepted_at: null },
};

function matches(row: Row, where: Row = {}) {
  return Object.entries(where).every(([key, want]) => {
    const have = row[key] ?? null;
    if (want === undefined) return true;
    if (want === null) return have === null;
    if (Array.isArray(want)) return want.includes(have);
    if (typeof want === "object") {
      const r = want as { gte?: string | number; lt?: string | number; lte?: string | number };
      const v = have as string | number | null;
      return v !== null && (r.gte === undefined || v >= r.gte) && (r.lt === undefined || v < r.lt) && (r.lte === undefined || v <= r.lte);
    }
    return have === want;
  });
}

export class MemoryDb implements Db {
  private tables = new Map<TableName, Row[]>();
  private files = new Map<string, { bytes: Uint8Array; contentType: string }>();
  private hits = new Map<string, number>();
  constructor(private now: () => Date = () => new Date()) {}

  private rows(t: TableName) {
    let r = this.tables.get(t);
    if (!r) this.tables.set(t, (r = []));
    return r;
  }

  private find<T extends TableName>(table: T, q: Query<T> = {}) {
    let out = this.rows(table).filter((r) => matches(r, q.where as Row));
    const term = q.search ? cleanSearch(q.search.term).toLowerCase() : "";
    if (term) out = out.filter((r) => q.search!.columns.some((c) => String(r[c] ?? "").toLowerCase().includes(term)));
    if (q.order) {
      const { by, asc } = q.order;
      out = [...out].sort((a, b) => {
        const x = a[by] as string | number | null, y = b[by] as string | number | null;
        if (x === y) return 0;
        if (x === null) return 1;
        if (y === null) return -1;
        return (x > y ? 1 : -1) * (asc ? 1 : -1);
      });
    }
    return out;
  }

  async select<T extends TableName>(table: T, q: Query<T> = {}) {
    const from = q.offset ?? 0;
    return structuredClone(this.find(table, q).slice(from, q.limit ? from + q.limit : undefined)) as unknown as Tables[T][];
  }
  async count<T extends TableName>(table: T, q: Query<T> = {}) {
    return this.find(table, q).length;
  }
  async insert<T extends TableName>(table: T, row: Partial<Tables[T]>) {
    const stamp = this.now().toISOString();
    const full: Row = { id: crypto.randomUUID(), created_at: stamp, updated_at: stamp, last_message_at: stamp, ...DEFAULTS[table], ...(row as Row) };
    for (const cols of UNIQUE[table] ?? []) {
      if (cols.some((c) => full[c] == null)) continue;
      if (this.rows(table).some((r) => cols.every((c) => r[c] === full[c]))) throw new DuplicateError(`${table}: ${cols.join(",")}`);
    }
    this.rows(table).push(full);
    return structuredClone(full) as unknown as Tables[T];
  }
  async update<T extends TableName>(table: T, where: Where<T>, patch: Partial<Tables[T]>) {
    const hit = this.rows(table).filter((r) => matches(r, where as Row));
    for (const r of hit) Object.assign(r, patch, { updated_at: this.now().toISOString() });
    return structuredClone(hit) as unknown as Tables[T][];
  }
  async remove<T extends TableName>(table: T, where: Where<T>) {
    this.tables.set(table, this.rows(table).filter((r) => !matches(r, where as Row)));
  }
  async claimAutoReply(business_id: string, phone: string, cooldownMinutes: number) {
    let c = this.rows("contacts").find((r) => r.business_id === business_id && r.phone === phone);
    if (!c) c = (await this.insert("contacts", { business_id, phone })) && this.rows("contacts").at(-1)!;
    if (c.opted_out_at) return false;
    if (c.last_auto_reply_at && this.now().getTime() - new Date(c.last_auto_reply_at as string).getTime() < cooldownMinutes * 60_000) return false;
    c.last_auto_reply_at = this.now().toISOString();
    return true;
  }
  async claimPhoneNumber(businessId: string) {
    const b = this.rows("businesses").find((r) => r.id === businessId);
    if (!b) return null;
    if (b.twilio_number) return b.twilio_number as string;
    const free = this.rows("phone_numbers").find((r) => !r.business_id);
    if (!free) return null;
    free.business_id = businessId;
    b.twilio_number = free.number;
    return free.number as string;
  }
  async rateLimit(key: string, windowSeconds: number, max: number) {
    const k = `${key}:${Math.floor(this.now().getTime() / 1000 / windowSeconds)}`;
    const n = (this.hits.get(k) ?? 0) + 1;
    this.hits.set(k, n);
    return n <= max;
  }
  async putFile(path: string, bytes: Uint8Array, contentType: string) {
    this.files.set(path, { bytes, contentType });
  }
  async getFile(path: string) {
    return this.files.get(path) ?? null;
  }
}
