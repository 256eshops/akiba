import { useState } from "react";
import { Cards, Form } from "./Shared";
function PasswordLink() {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function request() {
    setBusy(true);
    try {
      const res = await fetch("/api/v1/password-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const data = await res.json();
      setMessage(
        res.ok ? "Check your inbox for a link from WorkOS." : data.error,
      );
    } catch {
      setMessage("Could not request the email. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ug-stack">
      <p>
        Joined with Google? Keep using Google, or set a password for this same
        account. There is no need to register again.
      </p>
      <button type="button" className="btn" disabled={busy} onClick={request}>
        {busy ? "Requesting…" : "Email me a link to set or reset my password"}
      </button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
export default function Account({
  view,
  user,
  profile,
  rows,
  referrer,
  following,
  mail,
}) {
  if (view === "password")
    return (
      <>
        <h1>Account security</h1>
        <section className="panel pad">
          <p>Signed in as {user.email} through WorkOS.</p>
          <PasswordLink />
          <Form action="logout" label="Sign out" />
          <a href="/settings/advanced">Manage other devices</a>
        </section>
      </>
    );
  if (view === "advanced")
    return (
      <>
        <h1>Advanced settings</h1>
        <Form
          action="revoke"
          className="panel pad"
          label="Sign out other devices"
        >
          {rows.length} active sessions
        </Form>
      </>
    );
  if (view === "creator")
    return (
      <>
        <h1>{profile.name || "Creator"}</h1>
        <p>{profile.bio}</p>
        <div className="bar">
          {profile.website && <a href={profile.website}>Website</a>}
          {profile.social && <a href={profile.social}>Social profile</a>}
          {user?.id !== profile.id && (
            <Form
              action="follow"
              fields={{ id: profile.id, remove: following ? "1" : "" }}
              label={following ? "Unfollow" : "Follow"}
            >
              {mail && !following && (
                <label>
                  <input type="checkbox" name="optIn" />
                  Receive email updates from this creator
                </label>
              )}
            </Form>
          )}
        </div>
        <Cards rows={rows} referrer={referrer} />
      </>
    );
  if (view === "settings")
    return (
      <>
        <h1>Account settings</h1>
        <section className="panel pad">
          <p>{user.email}</p>
          <a href="/settings/password">Account security</a>
          <a href="/settings/advanced">Manage other devices</a>
        </section>
      </>
    );
  return (
    <>
      <h1>Seller profile</h1>
      <a className="ug-link" href="/account?apply=1">
        {user.vendorApproved
          ? "View seller verification"
          : user.vendorStatus === "pending"
            ? "Check verification status"
            : "Complete your private seller profile"}{" "}
        →
      </a>
      <p>
        {user.email} · <a href={"/creator/" + user.id}>View profile</a>
      </p>
      <Form className="panel pad" action="profile" label="Save changes">
        <label>
          Display name
          <input name="name" defaultValue={profile.name || ""} />
        </label>
        <label>
          Bio
          <textarea name="bio" defaultValue={profile.bio || ""} />
        </label>
        <label>
          Website
          <input
            type="url"
            name="website"
            defaultValue={profile.website || ""}
          />
        </label>
        <label>
          Social profile
          <input type="url" name="social" defaultValue={profile.social || ""} />
        </label>
      </Form>
    </>
  );
}
