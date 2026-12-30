import type { Tables } from "@/lib/domain/types";

export type TableName = keyof Tables;
export type Filter<V> = V | V[] | null | { gte?: string | number; lt?: string | number; lte?: string | number };
export type Where<T extends TableName> = { [K in keyof Tables[T]]?: Filter<Tables[T][K]> };
export type Query<T extends TableName> = {
  where?: Where<T>;
  search?: { columns: (keyof Tables[T] & string)[]; term: string };
  order?: { by: keyof Tables[T] & string; asc?: boolean };
  limit?: number;
  offset?: number;
};

export class DuplicateError extends Error {}

export interface Db {
  select<T extends TableName>(table: T, query?: Query<T>): Promise<Tables[T][]>;
  count<T extends TableName>(table: T, query?: Query<T>): Promise<number>;
  insert<T extends TableName>(table: T, row: Partial<Tables[T]>): Promise<Tables[T]>;
  update<T extends TableName>(table: T, where: Where<T>, patch: Partial<Tables[T]>): Promise<Tables[T][]>;
  remove<T extends TableName>(table: T, where: Where<T>): Promise<void>;
  claimAutoReply(businessId: string, phone: string, cooldownMinutes: number): Promise<boolean>;
  claimPhoneNumber(businessId: string): Promise<string | null>;
  rateLimit(key: string, windowSeconds: number, max: number): Promise<boolean>;
  putFile(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  getFile(path: string): Promise<{ bytes: Uint8Array; contentType: string } | null>;
}

export async function one<T extends TableName>(db: Db, table: T, where: Where<T>): Promise<Tables[T] | null> {
  return (await db.select(table, { where, limit: 1 }))[0] ?? null;
}

/** Keep only characters that are safe inside a PostgREST filter expression. */
export const cleanSearch = (term: string) => term.replace(/[^\p{L}\p{N} @.+'-]/gu, " ").trim().slice(0, 80);
