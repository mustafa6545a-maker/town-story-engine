import type { SupabaseClient } from "@supabase/supabase-js";
import type { Tables } from "@/lib/domain/types";
import { type Db, DuplicateError, type Query, type TableName, type Where, cleanSearch } from "./db";

const PAGE = 1000;
const MAX_ROWS = 20_000;

// The PostgREST builder's generics do not survive dynamic table names, so it is typed loosely here only.
/* eslint-disable @typescript-eslint/no-explicit-any */
function filter(q: any, where: object = {}) {
  for (const [col, want] of Object.entries(where)) {
    if (want === undefined) continue;
    if (want === null) q = q.is(col, null);
    else if (Array.isArray(want)) q = q.in(col, want);
    else if (typeof want === "object") {
      if (want.gte !== undefined) q = q.gte(col, want.gte);
      if (want.lt !== undefined) q = q.lt(col, want.lt);
      if (want.lte !== undefined) q = q.lte(col, want.lte);
    } else q = q.eq(col, want);
  }
  return q;
}

function fail(error: { code?: string; message: string }): never {
  if (error.code === "23505") throw new DuplicateError(error.message);
  throw new Error(`Database error: ${error.message}`);
}

export class SupabaseDb implements Db {
  constructor(private client: SupabaseClient) {}

  private build(table: TableName, q: Query<any>, head = false) {
    let b: any = this.client.from(table).select("*", head ? { count: "exact", head: true } : undefined);
    b = filter(b, q.where);
    const term = q.search ? cleanSearch(q.search.term) : "";
    if (term) b = b.or(q.search!.columns.map((c) => `${c}.ilike."%${term}%"`).join(","));
    return b;
  }

  async select<T extends TableName>(table: T, q: Query<T> = {}) {
    const rows: Tables[T][] = [];
    const want = q.limit ?? MAX_ROWS;
    while (rows.length < want) {
      let b = this.build(table, q);
      if (q.order) b = b.order(q.order.by, { ascending: !!q.order.asc, nullsFirst: false });
      const from = (q.offset ?? 0) + rows.length;
      const size = Math.min(PAGE, want - rows.length);
      const { data, error } = await b.range(from, from + size - 1);
      if (error) fail(error);
      rows.push(...(data as Tables[T][]));
      if (data.length < size) break;
    }
    return rows;
  }
  async count<T extends TableName>(table: T, q: Query<T> = {}) {
    const { count, error } = await this.build(table, q, true);
    if (error) fail(error);
    return count ?? 0;
  }
  async insert<T extends TableName>(table: T, row: Partial<Tables[T]>) {
    const { data, error } = await this.client.from(table).insert(row as any).select().single();
    if (error) fail(error);
    return data as Tables[T];
  }
  async update<T extends TableName>(table: T, where: Where<T>, patch: Partial<Tables[T]>) {
    const { data, error } = await filter(this.client.from(table).update(patch as any), where).select();
    if (error) fail(error);
    return data as Tables[T][];
  }
  async remove<T extends TableName>(table: T, where: Where<T>) {
    const { error } = await filter(this.client.from(table).delete(), where);
    if (error) fail(error);
  }
  private async rpc<R>(fn: string, args: object): Promise<R> {
    const { data, error } = await this.client.rpc(fn, args);
    if (error) fail(error);
    return data as R;
  }
  claimAutoReply(bid: string, p_phone: string, cooldown_minutes: number) {
    return this.rpc<boolean>("claim_auto_reply", { bid, p_phone, cooldown_minutes });
  }
  claimPhoneNumber(bid: string) {
    return this.rpc<string | null>("claim_phone_number", { bid });
  }
  rateLimit(p_key: string, window_seconds: number, max_hits: number) {
    return this.rpc<boolean>("hit_rate_limit", { p_key, window_seconds, max_hits });
  }
  async putFile(path: string, bytes: Uint8Array, contentType: string) {
    const { error } = await this.client.storage.from("lead-photos").upload(path, bytes, { contentType });
    if (error) throw new Error(`Upload failed: ${error.message}`);
  }
  async getFile(path: string) {
    const { data } = await this.client.storage.from("lead-photos").download(path);
    return data ? { bytes: new Uint8Array(await data.arrayBuffer()), contentType: data.type } : null;
  }
}
