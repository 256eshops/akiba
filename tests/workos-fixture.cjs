// Loaded only by the smoke test child process. The real SDK handles PKCE,
// session encryption, JWKS signature verification, expiry and refresh.
const {
  generateKeyPairSync,
  sign,
  randomUUID,
  createHash,
} = require("node:crypto");
const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const encode = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
const digest = (value) =>
  createHash("sha256").update(value).digest("base64url");
const original = globalThis.fetch;
const refresh = new Map();
globalThis.fetch = async (input, init) => {
  const url = new URL(input.url || input);
  if (url.hostname !== "api.workos.com") return original(input, init);
  if (url.pathname === "/sso/jwks/client_fixture")
    return Response.json({
      keys: [
        {
          ...publicKey.export({ format: "jwk" }),
          kid: "fixture",
          alg: "RS256",
          use: "sig",
        },
      ],
    });
  const body = await new Request(input, init).json();
  if (
    url.pathname === "/user_management/password_reset" &&
    body.email === "google@example.org"
  )
    return Response.json({
      object: "password_reset",
      id: "reset_fixture",
      password_reset_token: "mock-private-token",
      email: body.email,
    });
  if (url.pathname === "/user_management/sessions/revoke" && body.session_id)
    return new Response(null, { status: 204 });
  if (
    url.pathname !== "/user_management/authenticate" ||
    body.client_id !== "client_fixture"
  )
    throw Error("Unexpected WorkOS request");
  let identity;
  if (body.refresh_token) {
    identity = refresh.get(body.refresh_token);
    refresh.delete(body.refresh_token);
  } else {
    const { email, challenge } = JSON.parse(
      Buffer.from(body.code, "base64url"),
    );
    if (digest(body.code_verifier) !== challenge) throw Error("PKCE mismatch");
    identity = { email, sid: "session_" + randomUUID() };
  }
  const { email, sid } = identity;
  const google = email === "google@example.org";
  const user = {
    ...(google ? { first_name: "Alex", last_name: "Kato" } : {}),
    object: "user",
    id: "user_" + digest(email),
    email,
    email_verified: email !== "unverified@example.org",
  };
  const now = Math.floor(Date.now() / 1000);
  const exp =
    now + (!body.refresh_token && email === "refresh@example.org" ? -60 : 300);
  const header = encode({ alg: "RS256", kid: "fixture", typ: "JWT" });
  const payload = encode({
    sid,
    sub: user.id,
    iss: "https://api.workos.com",
    iat: now - 90,
    auth_time: now - 90,
    exp,
  });
  const data = header + "." + payload;
  const access_token =
    data +
    "." +
    sign("RSA-SHA256", Buffer.from(data), privateKey).toString("base64url");
  const refresh_token = randomUUID();
  refresh.set(refresh_token, identity);
  return Response.json({
    user,
    access_token,
    refresh_token,
    authentication_method: google ? "GoogleOAuth" : "Password",
  });
};
