import { Hono } from "hono";
import type { ResultStore } from "../store/result-store";

export function resultsRoute(store: ResultStore) {
  return new Hono().get("/", (c) => {
    const results = store.list(c.req.query("case_id"));
    return c.json({ results });
  });
}
