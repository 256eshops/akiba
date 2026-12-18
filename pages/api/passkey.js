import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { randomUUID } from "node:crypto";
import { member, query } from "../../lib/db";
import { origin } from "../../lib/payments";
import { startSession } from "../../lib/sessions";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  const expectedOrigin = new URL(origin()).origin;
  const expectedRPID = new URL(expectedOrigin).hostname;
  if (req.headers.origin !== expectedOrigin) return res.status(403).end();
  res.setHeader("Cache-Control", "no-store");
  const user = await member(req);
  const { register, remove, response } = req.body;
  if ((register || remove) && !user) return res.status(401).end();
  if (remove) {
    await query(
      "DELETE FROM passkeys WHERE member=$1 AND id=$2",
      user.id,
      remove,
    );
    return res.redirect(303, "/settings/password");
  }
  const subject = register ? user.id : "";
  if (!response) {
    const options = register
      ? await generateRegistrationOptions({
          rpID: expectedRPID,
          rpName: "Gumroad",
          userName: user.email,
          userID: new TextEncoder().encode(user.id),
          authenticatorSelection: {
            residentKey: "required",
            userVerification: "required",
          },
          excludeCredentials: await query(
            "SELECT id FROM passkeys WHERE member=$1",
            user.id,
          ),
        })
      : await generateAuthenticationOptions({
          rpID: expectedRPID,
          userVerification: "required",
        });
    const id = randomUUID();
    await query("DELETE FROM challenges WHERE expires<$1", Date.now());
    await query(
      "INSERT INTO challenges VALUES($1,$2,$3,$4)",
      id,
      subject,
      options.challenge,
      Date.now() + 300000,
    );
    res.setHeader(
      "Set-Cookie",
      "challenge=" +
        id +
        "; Path=/; HttpOnly; SameSite=Strict; Max-Age=300" +
        (process.env.VERCEL ? "; Secure" : ""),
    );
    return res.json(options);
  }
  const [pending] = await query(
    "DELETE FROM challenges WHERE id=$1 AND member=$2 AND expires>$3 RETURNING challenge",
    req.cookies.challenge || "",
    subject,
    Date.now(),
  );
  if (!pending) return res.status(400).end();
  const params = {
    response,
    expectedOrigin,
    expectedRPID,
    expectedChallenge: pending.challenge,
    requireUserVerification: true,
  };
  if (register) {
    const check = await verifyRegistrationResponse(params).catch(() => null);
    if (!check?.verified) return res.status(400).end();
    const { credential } = check.registrationInfo;
    await query(
      "INSERT INTO passkeys VALUES($1,$2,$3,$4,$5)",
      credential.id,
      subject,
      Buffer.from(credential.publicKey).toString("base64"),
      credential.counter,
      Date.now(),
    );
  } else {
    const [key] = await query(
      "SELECT p.*,m.email FROM passkeys p JOIN members m ON m.id=p.member WHERE p.id=$1",
      response.id,
    );
    if (!key) return res.status(400).end();
    const check = await verifyAuthenticationResponse({
      ...params,
      credential: {
        id: key.id,
        publicKey: Uint8Array.from(Buffer.from(key.key_data, "base64")),
        counter: Number(key.counter),
      },
    }).catch(() => null);
    if (!check?.verified) return res.status(400).end();
    await query(
      "UPDATE passkeys SET counter=$1 WHERE id=$2",
      check.authenticationInfo.newCounter,
      key.id,
    );
    await startSession(req, res, key.member, key.email);
  }
  res.json({ success: true });
}
