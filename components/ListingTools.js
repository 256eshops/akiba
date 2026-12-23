import { useCategories } from "./CategoryContext";
import { useState } from "react";
import { readReferences } from "../lib/listing-documents";
import { Sparkles } from "lucide-react";
import { trail } from "../lib/categories";
import {
  draftDescription,
  rewriteLocally,
  suggestions,
} from "../lib/listing-assistant";

export function Categories({ value, onChange, required = false }) {
  const { childrenOf, categoryName, byPath } = useCategories();
  const levels = ["", ...trail(value)];
  if (value && !byPath.has(value))
    return (
      <label>
        Category unavailable. Choose a new category.
        <select required value="" onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose a category</option>
          {childrenOf().map((path) => (
            <option key={path} value={path}>
              {categoryName(path)}
            </option>
          ))}
        </select>
      </label>
    );
  return (
    <>
      <input type="hidden" name="category" value={value} />
      {levels.map((parent, i) => {
        const choices = childrenOf(parent);
        if (!choices.length) return null;
        return (
          <label key={parent}>
            {i === 0
              ? "Category"
              : i === 1
                ? "Subcategory"
                : "Under " + categoryName(parent)}
            <select
              required={required && !parent}
              value={levels[i + 1] || parent}
              onChange={(e) => onChange(e.target.value)}
            >
              <option value={parent}>
                {parent ? "All " + categoryName(parent) : "Choose a category"}
              </option>
              {choices.map((path) => (
                <option value={path} key={path}>
                  {categoryName(path)}
                </option>
              ))}
            </select>
          </label>
        );
      })}
    </>
  );
}

export function ListingAssistant({ onCategory }) {
  const categories = useCategories();
  const { categoryName } = categories;
  const [audience, setAudience] = useState("");
  const [contents, setContents] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [references, setReferences] = useState("");
  async function addReferences(e) {
    const files = Array.from(e.target.files);
    e.target.value = "";
    if (!files.length) return;
    setBusy(true);
    setResult(null);
    setMessage("Reading documents on this device…");
    try {
      setReferences(await readReferences(files));
      setMessage(
        "Check the extracted text below. Remove anything you want to keep private.",
      );
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  async function suggest(e) {
    const fields = e.currentTarget.form.elements;
    const title = fields.namedItem("title").value.trim();
    const description = fields.namedItem("description").value.trim();
    setResult(null);
    if (!title) return setMessage("Add a product title first.");
    setMessage("");
    const facts = {
      category: trail(fields.namedItem("category")?.value)
        .map(categoryName)
        .join(" / "),
      productType: fields.namedItem("kind")?.value,
      language: fields.namedItem("language")?.value,
      references: references.trim(),
      title,
      description,
      audience: audience.trim(),
      contents: contents.trim(),
    };
    const paths = suggestions(
      title,
      [description, facts.contents, facts.audience, facts.references].join(" "),
      categories,
    );
    if (
      !facts.contents &&
      !facts.audience &&
      !description &&
      !facts.references &&
      !facts.category
    )
      return setResult({ paths });
    setBusy(true);
    setMessage("Preparing suggestions…");
    let draft = "";
    try {
      draft = await rewriteLocally(window.LanguageModel, facts);
    } catch {
      // No download or remote fallback. Keep the seller's words available.
    } finally {
      setBusy(false);
      setMessage("");
    }
    setResult({ paths, ai: !!draft, draft: draft || draftDescription(facts) });
  }
  function apply(e) {
    const field = e.currentTarget.form.elements.namedItem("description");
    field.value = result.draft;
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.focus();
    setMessage("Description added. You can still edit it before saving.");
  }
  return (
    <details
      className="ak-assistant"
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target.tagName === "INPUT")
          e.preventDefault();
      }}
    >
      <summary>
        <Sparkles size={18} /> Listing assistant
      </summary>
      <p>
        Get category suggestions and a description from your public listing
        details. Suggestions are generated on this device. English drafts use
        browser AI when available.
      </p>
      <label>
        Who is it for?
        <input
          value={audience}
          maxLength={160}
          placeholder="S6 biology students"
          onChange={(e) => setAudience(e.target.value)}
        />
      </label>
      <label>
        What will buyers get?
        <input
          value={contents}
          maxLength={500}
          placeholder="A PDF with 20 practice questions and worked answers"
          onChange={(e) => setContents(e.target.value)}
        />
      </label>
      <label>
        Reference documents (optional)
        <input
          type="file"
          multiple
          accept=".pdf,.docx,.txt,.md"
          disabled={busy}
          onChange={addReferences}
        />
      </label>
      <p>
        Choose up to 3 text-based PDFs, Word documents (.docx), TXT or Markdown
        files, 5 MB each. We read up to 5 pages per PDF and 6,000 characters in
        total. New files replace the notes below. Buyers only see the
        description you choose to publish.
      </p>
      <label>
        Reference notes
        <textarea
          rows={3}
          value={references}
          maxLength={6000}
          disabled={busy}
          placeholder="Paste notes here or use the product details above."
          onChange={(e) => {
            setReferences(e.target.value);
            setResult(null);
            setMessage("");
          }}
        />
      </label>
      {references && (
        <button
          className="ak-clear-notes"
          type="button"
          disabled={busy}
          onClick={() => {
            setReferences("");
            setResult(null);
            setMessage("");
          }}
        >
          Clear reference notes
        </button>
      )}
      <button
        type="button"
        className="ak-cta"
        disabled={busy}
        onClick={suggest}
      >
        Suggest listing details
      </button>
      <span role="status">{message}</span>
      {result && (
        <>
          {result.paths.length ? (
            <div className="ak-suggestions">
              <strong>Choose a suggested category</strong>
              {result.paths.map((path) => (
                <button
                  type="button"
                  key={path}
                  onClick={() => {
                    onCategory(path);
                    setMessage("Category selected. Review it above.");
                  }}
                >
                  {trail(path).map(categoryName).join(" / ")}
                </button>
              ))}
            </div>
          ) : (
            <p>No close category match. Choose one above.</p>
          )}
          {result.draft !== undefined ? (
            <>
              <label>
                {result.ai
                  ? "AI draft · Check the facts"
                  : "Draft from your notes · Browser AI unavailable"}
                <textarea
                  rows={5}
                  value={result.draft}
                  onChange={(e) =>
                    setResult({ ...result, draft: e.target.value })
                  }
                />
              </label>
              {result.draft.length > 4000 && (
                <p>Shorten this description to 4,000 characters.</p>
              )}
              <button
                type="button"
                className="ak-cta"
                disabled={result.draft.length > 4000 || !result.draft.trim()}
                onClick={apply}
              >
                Use this description
              </button>
            </>
          ) : (
            <p>
              Add the audience or what buyers receive to draft a description.
            </p>
          )}
        </>
      )}
    </details>
  );
}
