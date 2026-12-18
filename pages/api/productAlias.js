export default function handler(req, res) {
  const { id, ...rest } = req.query;
  const query = new URLSearchParams(rest).toString();
  res.redirect(
    301,
    "/l/" + encodeURIComponent(id) + (query ? "?" + query : ""),
  );
}
