import { appOrigin } from "./app-origin.mjs";
import { query } from "./db";
import { randomUUID } from "node:crypto";

export const configured = () =>
  !!(
    process.env.RESEND_API_KEY &&
    process.env.MAIL_FROM &&
    process.env.APP_URL &&
    appOrigin()
  );

export async function queueMessage(message, owner) {
  const subscribers = await query(
    "SELECT a.member FROM mail_preferences a JOIN follows f ON a.member=f.member AND a.owner=f.owner WHERE f.owner=$1",
    owner,
  );
  for (const subscriber of subscribers)
    await query(
      "INSERT INTO outbox VALUES($1,$2,$3,'queued') ON CONFLICT DO NOTHING",
      randomUUID(),
      message,
      subscriber.member,
    );
}
export async function sendQueued(owner) {
  if (!configured()) return false;
  // Always check consent again when a queued delivery is attempted.
  const batch = await query(
    `SELECT o.id, m.subject,m.body, u.email, a.token
 FROM outbox o JOIN messages m ON m.id=o.message JOIN members u ON u.id=o.member
 JOIN mail_preferences a ON a.member=u.id AND a.owner=m.owner
 JOIN follows f ON f.member=u.id AND f.owner=m.owner
 WHERE o.state='queued' AND m.owner=$1 ORDER BY m.created LIMIT 10`,
    owner,
  );
  for (const item of batch) {
    const result = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Content-Type": "application/json",
        "Idempotency-Key": item.id,
      },
      body: JSON.stringify({
        from: process.env.MAIL_FROM,
        to: item.email,
        subject: item.subject,
        text:
          item.body +
          "\n\nUnsubscribe: " +
          appOrigin() +
          "/api/unsubscribe?token=" +
          item.token,
      }),
    });
    if (!result.ok) return false;
    await query("UPDATE outbox SET state='sent' WHERE id=$1", item.id);
  }
  return true;
}
