import { useAction } from "./Uganda";

export default function VendorForm({ children, id }) {
  const { run, error, busy } = useAction();
  function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const action = e.nativeEvent.submitter?.value || "apply";
    for (const k of ["accept", "identity", "payout"])
      data[k] = data[k] === "yes";
    run(async () => {
      const response = await fetch("/api/v1/vendor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, action, id }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || "Could not save changes.");
      if (id) location.reload();
      else location.assign("/account?apply=1");
    });
  }
  return (
    <form onSubmit={submit} className="ug-stack">
      <fieldset className="ug-stack ak-vendor-fields" disabled={busy}>
        {children}
      </fieldset>
      {error}
    </form>
  );
}
