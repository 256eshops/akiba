import { initialize, query } from "../../lib/db";
export default async function handler(req, res) {
  const token = String(req.query.token || "");
  if (!/^[a-f0-9-]{36}$/.test(token)) return res.status(400).end();
  res.setHeader("Cache-Control", "private,no-store");
  if (req.method === "GET") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.send(
      '<form method="post"><button>Unsubscribe from this creator’s emails</button></form>',
    );
  }
  if (req.method !== "POST") return res.status(405).end();
  await initialize();
  await query("DELETE FROM mail_preferences WHERE token=$1", token);
  res.send("Unsubscribed");
}
