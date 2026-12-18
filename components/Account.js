import Passkey from "./Passkey";
import { Cards, Form } from "./Shared";
export default function Account({
  view,
  user,
  product,
  next,
  profile,
  rows,
  referrer,
  following,
  mail,
  token,
  keys,
  sent,
}) {
  const signup = view === "signup";
  if (view === "login" || signup)
    return (
      <section className="auth">
        {!signup && <Passkey next={next} />}
        <Form
          action={view}
          fields={{ product, next }}
          label={signup ? "Create account" : "Log in"}
        >
          <label>
            Email
            <input
              required
              name="email"
              type="email"
              placeholder="Email address"
            />
          </label>
          <label>
            Password
            <input
              required
              name="password"
              minLength="8"
              type="password"
              placeholder="Password (8+ characters)"
            />
          </label>
          {!signup && (
            <a href="/users/forgot_password/new">Forgot your password?</a>
          )}
        </Form>
      </section>
    );
  if (view === "forgot" || view === "password")
    return (
      <section className="auth">
        {view === "password" && (
          <>
            <h1>Password and passkeys</h1>
            <Passkey register />
            {keys.map((k) => (
              <Form
                key={k.id}
                action="passkey"
                fields={{ remove: k.id }}
                label="Remove passkey"
              >
                Registered{" "}
                {new Date(Number(k.created)).toISOString().slice(0, 10)}
              </Form>
            ))}
          </>
        )}
        {sent ? (
          <p>Check your email for a reset link if you have an account.</p>
        ) : view === "forgot" && !token ? (
          <Form action="reset" label="Send reset link">
            <input required type="email" name="email" placeholder="Email" />
          </Form>
        ) : (
          <Form
            action={token ? "recover" : "password"}
            fields={{ token }}
            label="Save and log in again"
          >
            {!token && (
              <input
                type="password"
                required
                name="current"
                placeholder="Current password"
              />
            )}
            <input
              type="password"
              required
              minLength="8"
              name="password"
              placeholder="New password"
            />
          </Form>
        )}
      </section>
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
  return (
    <>
      <h1>{view === "profile" ? "Profile" : "Settings"}</h1>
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
