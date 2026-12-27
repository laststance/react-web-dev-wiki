import { guide, pack } from "../content/guide.ts";

export const prerender = true;

/** Writes the data for every entry to `/guide.json` during the build. The homepage reads it after the first paint. */
export const GET = () =>
  new Response(JSON.stringify(pack(guide())), { headers: { "Content-Type": "application/json; charset=utf-8" } });
