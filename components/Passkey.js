import { useState } from "react";
export default function Passkey({ register = false, next }) {
  const [status, setStatus] = useState("");
  async function request(response) {
    const r = await fetch("/api/passkey", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ register, response }),
    });
    if (!r.ok) throw Error("Passkey request failed");
    return r.json();
  }
  async function begin() {
    setStatus("Waiting for your passkey…");
    try {
      const { startRegistration, startAuthentication } =
        await import("@simplewebauthn/browser");
      const optionsJSON = await request();
      const response = await (
        register ? startRegistration : startAuthentication
      )({ optionsJSON });
      await request(response);
      location.assign(register ? "/settings/password" : next || "/dashboard");
    } catch {
      setStatus("Could not use the passkey. Check your device or try again.");
    }
  }
  return (
    <>
      <button type="button" onClick={begin}>
        {register ? "Add passkey" : "Log in with a passkey"}
      </button>
      {status && <p role="status">{status}</p>}
    </>
  );
}
