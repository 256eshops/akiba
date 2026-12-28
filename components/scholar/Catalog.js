import { useCategories } from "../CategoryContext";
import { useState } from "react";
import {
  GraduationCap,
  Plus,
  Search,
  ArrowRight,
  Award,
  BookOpen,
  LockKeyhole,
} from "lucide-react";
import { coursePath, courseFilters } from "../../lib/scholar/model";
import { Preview } from "./Editor";
import { Progress, Cover, CertLink, post, useTask } from "./Shared";

export function Moderate({ id, blocked }) {
  const { busy, error, run } = useTask();
  return (
    <form
      className="sc-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const reason = e.target.reason.value;
        run(async () => {
          await post({ action: "moderate", id, reason, blocked: !blocked });
          location.reload();
        });
      }}
    >
      <label>
        Moderation reason
        <input name="reason" required maxLength={500} />
      </label>
      {error}
      <button className="sc-outline" disabled={busy}>
        {blocked ? "Restore access" : "Suspend course"}
      </button>
    </form>
  );
}
export function Review({ id, course, blocked }) {
  return (
    <div className="sc-stack">
      <a href="/admin/courses">← Course reviews</a>
      <Preview course={course} />
      <Moderate id={id} blocked={blocked} />
    </div>
  );
}
function Card({ row, view }) {
  const studio = view === "studio",
    learning = view === "learning",
    admin = view === "admin";
  const path = coursePath(row.id);
  const target =
    path + (studio ? "/edit" : learning ? "/learn" : admin ? "/review" : "");
  return (
    <article className="sc-card">
      {!admin && (
        <a href={target} aria-label={row.title}>
          <Cover course={row} />
        </a>
      )}
      <div className="sc-stack">
        <div className="sc-row">
          <span className="sc-kicker">{row.subject || row.level}</span>
          {studio || admin ? (
            <small>
              {row.blocked
                ? "Suspended"
                : row.accepting
                  ? "Published"
                  : "Private"}
              {studio && row.accepting && row.published !== row.revision
                ? " · Draft changes"
                : ""}
            </small>
          ) : (
            !learning && <b>{row.product ? "With purchase" : "Free"}</b>
          )}
        </div>
        <h3>
          <a href={target}>{row.title}</a>
        </h3>
        <p>
          {row.instructor} {admin && " · " + row.seller}
        </p>
        <small>
          {row.count} {row.count === 1 ? "activity" : "activities"}{" "}
          {row.minutes > 0 && " · " + row.minutes + " min"} · {row.language}
          {row.certify && " · Certificate"}
        </small>
        {learning && <Progress {...row} />}
        <div className="sc-row">
          <a href={target}>
            {studio
              ? "Edit course"
              : learning
                ? row.percent === 100
                  ? "Review course"
                  : "Continue"
                : admin
                  ? "Review course"
                  : "View course"}{" "}
            <ArrowRight size={16} />
          </a>
          {studio && (
            <a href={path + "/students"}>Gradebook ({row.enrolled})</a>
          )}
          {row.certificate && <CertLink code={row.certificate} />}
        </div>
      </div>
    </article>
  );
}
function LearnerFields({ profile }) {
  return (
    <div className="sc-stack">
      <small>These optional details are private to you.</small>
      <label>
        Country
        <input
          name="country"
          autoComplete="country-name"
          defaultValue={profile.country}
          maxLength={80}
        />
      </label>
      <label>
        School or organisation
        <input
          name="institution"
          autoComplete="organization"
          defaultValue={profile.institution}
          maxLength={120}
        />
      </label>
      <label>
        Learning goal
        <textarea
          name="goal"
          defaultValue={profile.goal}
          rows={3}
          maxLength={300}
        />
      </label>
    </div>
  );
}

function LearnerProfile({ profile }) {
  const { busy, error, run } = useTask();
  const [saved, setSaved] = useState(false);
  return (
    <details className="sc-panel" id="profile">
      <summary>My learner profile</summary>
      <form
        method="post"
        className="sc-stack"
        onChange={() => setSaved(false)}
        onSubmit={(e) => {
          e.preventDefault();
          const fields = Object.fromEntries(new FormData(e.currentTarget));
          setSaved(false);
          run(async () => {
            await post({ action: "profile", ...fields });
            setSaved(true);
          });
        }}
      >
        <label>
          Full name
          <input
            name="name"
            autoComplete="name"
            defaultValue={profile.name}
            minLength={2}
            maxLength={100}
            required
          />
        </label>
        <small>
          This name is used for new enrollments. Existing courses and
          certificates keep the name you used when you enrolled.
        </small>
        <LearnerFields profile={profile} />
        {error}
        <button className="ak-cta" disabled={busy}>
          Save learner profile
        </button>
        {saved && <p role="status">Learner profile saved.</p>}
      </form>
    </details>
  );
}

export function Catalog({
  learnerProfile,
  view,
  user,
  rows,
  search,
  page,
  more,
  category = "",
  filters,
  sort,
}) {
  const { categoryName } = useCategories();
  const filter = courseFilters({ filters, category, sort });
  const query = filter.category
    ? "?category=" + encodeURIComponent(category)
    : "";
  const studio = view === "studio",
    learning = view === "learning",
    admin = view === "admin";
  const pageUrl = (p) =>
    "?" + new URLSearchParams({ ...filter, q: search, page: p });
  return (
    <div className="sc-stack">
      {view === "catalog" ? (
        <>
          <a href={"/discover" + query}>
            ← {filter.category ? categoryName(category) : "Explore"}
          </a>
          <section className="sc-hero">
            <div>
              <span className="sc-kicker">AKIBA Scholar</span>
              <h1>{filter.category ? categoryName(category) : "Courses"}</h1>
              <p>Learn at your own pace with AKIBA instructors.</p>
            </div>
            <img src="/images/collections/scholar.webp" alt="" />
          </section>
        </>
      ) : (
        !admin && <h1>{studio ? "Course studio" : "My learning"}</h1>
      )}
      {!admin && (
        <div className="sc-tools">
          {(studio || learning) && <a href="/scholar">Browse courses</a>}
          {!learning && !studio && (
            <a href="/scholar/learning">
              <GraduationCap size={18} />
              My learning
            </a>
          )}
          {!learning && user?.vendorStatus !== "suspended" && (
            <a href={"/scholar/new" + query} className="ak-cta">
              <Plus size={17} />
              Create course
            </a>
          )}
        </div>
      )}
      {learning && learnerProfile && (
        <LearnerProfile profile={learnerProfile} />
      )}
      {(admin || view === "catalog") && (
        <form className="sc-search">
          {Object.entries(filter).map(([name, value]) => (
            <input type="hidden" key={name} name={name} value={value} />
          ))}
          <Search size={18} />
          <input
            type="search"
            aria-label="Search courses"
            name="q"
            defaultValue={search}
            placeholder="Search courses"
          />
          <button className="ak-cta">Search</button>
        </form>
      )}
      {!!Object.keys(filter).length && (
        <a href="/scholar">Browse all courses →</a>
      )}
      {rows.length ? (
        <div className="sc-grid">
          {rows.map((r) => (
            <Card key={r.id} row={r} view={view} />
          ))}
        </div>
      ) : (
        <div className="sc-panel sc-empty sc-stack">
          <BookOpen size={30} />
          <h2>
            {search
              ? "No matching courses"
              : studio
                ? "Create your first course"
                : learning
                  ? "Your learning starts here"
                  : "No published courses yet"}
          </h2>
          {search ? (
            <a href={admin ? "/admin/courses" : "/scholar" + query}>
              Clear search
            </a>
          ) : studio ? (
            <p>
              Build sections, upload resources and set the rules for completion.
            </p>
          ) : learning ? (
            <a href="/scholar">Find a course →</a>
          ) : (
            !admin && <a href={"/discover" + query}>Explore products →</a>
          )}
        </div>
      )}
      {(page > 1 || more) && (
        <div className="sc-row">
          {page > 1 && <a href={pageUrl(page - 1)}>← Previous</a>}
          {more && <a href={pageUrl(page + 1)}>Next →</a>}
        </div>
      )}
    </div>
  );
}

export function Course({
  course,
  id,
  user,
  name,
  learnerProfile,
  mine,
  enrolled,
  eligible,
  offer,
}) {
  const { run, busy, error } = useTask();
  const path = coursePath(id);
  return (
    <div className="sc-stack">
      <a href="/scholar">← All courses</a>
      <div className="sc-detail">
        <div className="sc-stack">
          <Cover course={course} />
          <span className="sc-kicker">{course.subject || "AKIBA Scholar"}</span>
          <h1>{course.title}</h1>
          <strong>By {course.instructor}</strong>
          <p className="sc-prose">{course.summary}</p>
          {course.outcomes && (
            <>
              <h2>What you’ll learn</h2>
              <p className="sc-prose">{course.outcomes}</p>
            </>
          )}
          {course.requirements && (
            <>
              <h2>Before you start</h2>
              <p className="sc-prose">{course.requirements}</p>
            </>
          )}
        </div>
        <aside className="sc-panel sc-stack">
          <h2>
            {course.product
              ? offer?.price || "Purchase required"
              : "Free enrollment"}
          </h2>
          <p>
            {course.level} · {course.language}
          </p>
          <p>
            {course.linear
              ? "Complete each activity in order."
              : "Study the activities in any order."}
          </p>
          {course.certify && (
            <strong className="sc-success">
              <Award size={19} /> Certificate of completion
            </strong>
          )}
          {mine ? (
            <a className="ak-cta" href={path + "/edit"}>
              Edit course
            </a>
          ) : enrolled ? (
            <a className="ak-cta" href={path + "/learn"}>
              Continue learning
            </a>
          ) : !user ? (
            <>
              <a
                className="ak-cta"
                href={"/login?next=" + encodeURIComponent(path)}
              >
                Sign in to enroll
              </a>
              <a href={"/signup?next=" + encodeURIComponent(path)}>
                Create account
              </a>
            </>
          ) : !eligible ? (
            offer ? (
              <>
                <p>
                  Buy {offer.title} while signed in. Return here after payment
                  to enroll.
                </p>
                <a
                  className="ak-cta"
                  target="_blank"
                  rel="noopener"
                  href={"/l/" + offer.id}
                >
                  View product · {offer.price}
                </a>
                <a href={path}>Check payment</a>
              </>
            ) : (
              <p>New purchases are unavailable.</p>
            )
          ) : (
            <form
              method="post"
              className="sc-stack"
              onSubmit={(e) => {
                e.preventDefault();
                const fields = Object.fromEntries(
                  new FormData(e.currentTarget),
                );
                run(async () => {
                  await post({ action: "enroll", id, ...fields });
                  location.assign(path + "/learn");
                });
              }}
            >
              <label>
                Full name
                <input
                  required
                  name="name"
                  minLength={2}
                  maxLength={100}
                  defaultValue={name}
                />
              </label>
              <small>
                Your instructor will see this name.{" "}
                {course.certify &&
                  "It will appear on your certificate and its shareable verification page."}
              </small>
              {learnerProfile && (
                <>
                  <details>
                    <summary>Learner profile (optional)</summary>
                    <LearnerFields profile={learnerProfile} />
                  </details>
                  <small>
                    We save these details in My learning for your next course.
                  </small>
                </>
              )}
              {error}
              <button disabled={busy} className="ak-cta">
                Enroll now
              </button>
            </form>
          )}
          <a href="/support">Get support</a>
        </aside>
      </div>
      <h2>Course content</h2>
      {course.sections.map((s, i) => (
        <section className="sc-panel" key={s.id}>
          <h3>
            {i + 1}. {s.title}
          </h3>
          {s.lessons.map((l) => (
            <div className="sc-outline-row" key={l.id}>
              <LockKeyhole size={15} />
              <b>{l.title}</b>
              <small>
                {l.type} {l.minutes > 0 && " · " + l.minutes + " min"}
              </small>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
export function Verification({ record }) {
  const [copied, set] = useState(false);
  return (
    <div className="sc-stack sc-narrow">
      <article className="sc-award">
        <span className="sc-kicker">AKIBA Scholar</span>
        <Award size={48} />
        <h1>Certificate of Completion</h1>
        <p>This certifies that</p>
        <h2>{record.name}</h2>
        <p>has successfully completed</p>
        <h2>{record.title}</h2>
        <strong>Instructor · {record.instructor}</strong>
        <p>
          {new Date(record.completed).toLocaleDateString("en-GB", {
            dateStyle: "long",
            timeZone: "Africa/Kampala",
          })}
        </p>
        <small>Verified · {record.code}</small>
      </article>
      <div className="sc-tools">
        <a
          className="ak-cta"
          href={"/api/scholar/certificate?id=" + record.code}
        >
          Download PDF
        </a>
        <button
          className="sc-outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(location.href);
              set(true);
            } catch {
              window.prompt("Copy this verification link", location.href);
            }
          }}
        >
          {copied ? "Link copied" : "Copy verification link"}
        </button>
      </div>
    </div>
  );
}
