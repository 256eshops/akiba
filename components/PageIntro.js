import { ArrowRight } from "lucide-react";

export function Print({ art }) {
  return <i aria-hidden="true" className="ak-print" data-art={art} />;
}

export function PageIntro({ title, description, art, children }) {
  return (
    <div className="ak-intro">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <Print art={art} />
      {children}
    </div>
  );
}

export function EmptyCollection({
  title,
  description,
  art = "journal",
  href = "/discover",
  action = "Explore products",
}) {
  return (
    <div className="ak-empty">
      <Print art={art} />
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      {action && (
        <a href={href} className="ak-cta btn">
          {action}
          <ArrowRight size={17} />
        </a>
      )}
    </div>
  );
}
