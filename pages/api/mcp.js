import { guides } from "../../lib/guides";
import { initialize, query } from "../../lib/db";
import { origin } from "../../lib/payments";

const tools = [
  ["search_help", "Find public help articles by title or summary", "query"],
  ["read_help", "Read one public help article", "slug"],
  ["discover", "Search published products by name or description", "query"],
].map(([name, description, key]) => ({
  name,
  description,
  inputSchema: {
    type: "object",
    properties: { [key]: { type: "string" } },
    required: [key],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true },
}));
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  if (req.headers.origin && req.headers.origin !== origin())
    return res.status(403).end();
  const { id, method, params, jsonrpc } = req.body || {};
  const answer = (result) => res.json({ jsonrpc: "2.0", id, result });
  const fail = (code, message) =>
    res.json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
  if (jsonrpc !== "2.0" || typeof method !== "string")
    return fail(-32600, "Invalid request");
  if (id === undefined) return res.status(202).end();
  if (method === "initialize")
    return answer({
      protocolVersion: "2025-06-18",
      capabilities: { tools: {} },
      serverInfo: { name: "akiba-public", version: "1.0.0" },
    });
  if (method === "ping") return answer({});
  if (method === "tools/list") return answer({ tools });
  if (method !== "tools/call") return fail(-32601, "Unknown method");
  const tool = tools.find((t) => t.name === params?.name);
  if (!tool) return fail(-32602, "Unknown tool");
  const arg = params.arguments?.[tool.inputSchema.required[0]];
  if (typeof arg !== "string" || arg.length > 255)
    return fail(-32602, "Expected a short text argument");
  let data;
  if (tool.name === "read_help") {
    const article = guides.find((a) => a.slug === arg);
    if (!article)
      return answer({
        isError: true,
        content: [{ type: "text", text: "Article not found" }],
      });
    data = article.description + " " + article.body;
  } else if (tool.name === "search_help") {
    data = guides
      .filter((a) =>
        (a.title + " " + a.description)
          .toLowerCase()
          .includes(arg.toLowerCase()),
      )
      .slice(0, 25);
  } else {
    await initialize();
    const products = await query(
      "SELECT id,title,price,(SELECT slug FROM ak_listings WHERE product=products.id) AS slug FROM products WHERE published=1 AND NOT EXISTS (SELECT 1 FROM details d WHERE d.product=products.id AND nullif(d.category,'') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM active_categories a WHERE a.path=d.category)) AND lower(title || ' ' || description) LIKE lower($1) ORDER BY created DESC LIMIT 25",
      "%" + arg + "%",
    );
    data = products.map((p) => ({
      title: p.title,
      ...(p.slug ? { ugx: p.price } : { usd_cents: p.price }),
      url: origin() + "/l/" + p.id,
    }));
  }
  return answer({
    content: [
      {
        type: "text",
        text: typeof data === "string" ? data : JSON.stringify(data),
      },
    ],
  });
}
