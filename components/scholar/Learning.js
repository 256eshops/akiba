import { useState, useRef, useEffect } from "react";
import {
  CircleCheck,
  Lock,
  Bookmark,
  PlayCircle,
  ChevronRight,
} from "lucide-react";
import { lessons, progressFor, coursePath } from "../../lib/scholar/model";
import {
  Attachment,
  CertLink,
  Progress,
  Media,
  Upload,
  post,
  useTask,
} from "./Shared";

function Journal({ step, send, busy }) {
  const [note, setNote] = useState(step.note || "");
  return (
    <section className="sc-panel sc-stack">
      <details>
        <summary>Private notes</summary>
        <div className="sc-stack">
          <label>
            Only you can read this note
            <textarea
              rows={4}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={3000}
            />
          </label>
          <button
            disabled={busy}
            className="sc-outline"
            onClick={() => send("note", { note })}
          >
            Save note
          </button>
        </div>
      </details>
      <details open={!!step.question}>
        <summary>Ask the instructor</summary>
        {step.question && (
          <div className="sc-box">
            <p>{step.question}</p>
            <strong>{step.reply || "Waiting for a reply"}</strong>
          </div>
        )}
        {(!step.question || step.reply) && (
          <form
            className="sc-stack"
            onSubmit={(e) => {
              e.preventDefault();
              send("ask", { question: e.target.question.value });
            }}
          >
            <label>
              {step.reply
                ? "Replace this exchange with a new question"
                : "Question"}
              <textarea name="question" required rows={3} maxLength={1200} />
            </label>
            <button disabled={busy} className="sc-outline">
              Send question
            </button>
          </form>
        )}
      </details>
    </section>
  );
}
function Quiz({ item, step, send, busy }) {
  return (
    <form
      className="sc-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        send("quiz", {
          answers: item.questions.map((_, i) => Number(form.get("q" + i))),
        });
      }}
    >
      <p>Pass mark · {item.pass}%</p>
      {item.questions.map((q, i) => (
        <fieldset key={i} className="sc-stack sc-box">
          <legend>
            {i + 1}. {q.prompt}
          </legend>
          {q.choices.map((c, j) => (
            <label key={j} className="sc-choice">
              <input type="radio" value={j} required name={"q" + i} />
              {c}
            </label>
          ))}
        </fieldset>
      ))}
      <button className="ak-cta" disabled={busy}>
        {step.attempts ? "Retry quiz" : "Submit quiz"}
      </button>
    </form>
  );
}
function Assignment({ id, item, step, send, busy }) {
  const [file, set] = useState(null),
    [sending, uploading] = useState(false);
  return (
    <div className="sc-stack">
      <p>Pass mark · {item.pass}%</p>
      {step.submitted && (
        <div className="sc-box sc-stack">
          <strong>
            {step.pending ? "Waiting for review" : "Last submission"}
          </strong>
          {step.response && <p>{step.response}</p>}
          {step.file && <Attachment file={step.file} />}
          {step.feedback && <p>Instructor feedback · {step.feedback}</p>}
        </div>
      )}
      {!step.pending && !step.done && (
        <form
          className="sc-stack"
          onSubmit={(e) => {
            e.preventDefault();
            send("submit", {
              response: e.target.response.value,
              file: file?.id,
            });
          }}
        >
          <label>
            Your response
            <textarea
              rows={5}
              name="response"
              maxLength={6000}
              defaultValue={step.response}
              required={!file}
            />
          </label>
          {file ? (
            <Attachment file={file} remove={() => set(null)} />
          ) : (
            <Upload
              course={id}
              purpose="submission"
              onFile={set}
              onBusy={uploading}
            />
          )}
          <button className="ak-cta" disabled={busy || sending}>
            Submit assignment
          </button>
        </form>
      )}
    </div>
  );
}

export function Player({ id, course, progress: start, initial, certificate }) {
  const menu = useRef(null);
  useEffect(() => {
    menu.current.open = window.matchMedia("(min-width: 820px)").matches;
  }, []);
  const [progress, update] = useState(start);
  const [notice, say] = useState("");
  const flat = lessons(course);
  const item =
    flat.find((l) => l.id === initial && !l.locked) ||
    flat.find((l) => !l.locked && !progress[l.id]?.done) ||
    flat[0];
  const index = flat.indexOf(item);
  const step = progress[item.id] || {};
  const stats = progressFor(course, progress);
  const { run, busy, error } = useTask();
  const url = (lesson) => coursePath(id) + "/learn?lesson=" + lesson;
  function send(action, data = {}) {
    say("");
    run(async () => {
      await post({ action, id, lesson: item.id, ...data });
      if (["ask", "note", "bookmark"].includes(action)) {
        update({
          ...progress,
          [item.id]: {
            ...step,
            ...data,
            ...(action === "ask" ? { reply: "" } : {}),
          },
        });
        say(
          action === "ask"
            ? "Question sent."
            : action === "note"
              ? "Note saved."
              : data.bookmark
                ? "Activity saved."
                : "Bookmark removed.",
        );
      } else location.assign(url(item.id));
    });
  }
  return (
    <div className="sc-stack">
      <a href="/scholar/learning">← My learning</a>
      <div className="sc-row">
        <h1>{course.title}</h1>
        {certificate && <CertLink code={certificate} />}
      </div>
      <Progress {...stats} />
      {stats.done === stats.total && (
        <strong role="status">Course completed</strong>
      )}
      <div className="sc-player">
        <aside className="sc-panel">
          <details ref={menu} className="sc-outline-list">
            <summary>
              Course content · {index + 1} of {flat.length}
            </summary>
            {course.sections.map((section) => (
              <div key={section.id}>
                <h3>{section.title}</h3>
                {section.lessons.map((l) => {
                  const p = progress[l.id],
                    Icon = p?.done ? CircleCheck : l.locked ? Lock : PlayCircle;
                  return (
                    <a
                      key={l.id}
                      href={l.locked ? undefined : url(l.id)}
                      aria-current={l.id === item.id ? "step" : undefined}
                      aria-disabled={l.locked}
                    >
                      <Icon size={17} />
                      {l.title}
                      {p?.bookmark && <Bookmark size={14} />}
                    </a>
                  );
                })}
              </div>
            ))}
          </details>
        </aside>
        <div className="sc-stack">
          <article className="sc-panel sc-stack">
            <div className="sc-row">
              <span className="sc-kicker">
                {item.type} {index + 1}
                {item.minutes ? " · " + item.minutes + " min" : ""}
              </span>
              <button
                className="sc-link"
                disabled={busy}
                aria-pressed={!!step.bookmark}
                onClick={() => send("bookmark", { bookmark: !step.bookmark })}
              >
                <Bookmark
                  size={16}
                  fill={step.bookmark ? "currentColor" : "none"}
                />
                {step.bookmark ? "Saved" : "Bookmark"}
              </button>
            </div>
            <h2>{item.title}</h2>
            {step.done && (
              <strong className="sc-success">
                <CircleCheck size={18} /> Completed
              </strong>
            )}
            {step.score != null && (
              <p role="status">
                {step.done ? "Passed" : "Try again"} · {step.score}%{" "}
                {step.attempts && " · Attempts " + step.attempts}
              </p>
            )}
            <Media lesson={item} />
            {!step.done && item.type === "Quiz" && (
              <Quiz {...{ item, step, send, busy }} />
            )}
            {item.type === "Assignment" && (
              <Assignment {...{ id, item, step, send, busy }} />
            )}
            {!step.done && item.type === "Lesson" && (
              <button
                disabled={busy}
                className="ak-cta"
                onClick={() => send("complete")}
              >
                Mark complete
              </button>
            )}
            <div className="sc-row">
              {index > 0 && <a href={url(flat[index - 1].id)}>← Previous</a>}
              {flat[index + 1] && !flat[index + 1].locked && (
                <a className="sc-outline" href={url(flat[index + 1].id)}>
                  Next activity <ChevronRight size={16} />
                </a>
              )}
            </div>
          </article>
          {error}
          <p role="status">{notice}</p>
          <Journal {...{ step, send, busy }} />
        </div>
      </div>
    </div>
  );
}

export function Gradebook({
  id,
  title,
  students,
  total,
  waiting,
  finished,
  pending,
  page,
  pages,
}) {
  const { run, busy, error } = useTask();
  function send(action, student, item, e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => {
      await post({
        action,
        id,
        learner: student.learner,
        lesson: item.id,
        submitted: item.submitted,
        ...data,
        score: Number(data.score),
      });
      location.reload();
    });
  }
  const pageUrl = (p) => "?review=" + Number(pending) + "&page=" + p;
  function needsReview(a) {
    return a.pending || (a.question && !a.reply);
  }

  return (
    <section className="sc-stack">
      <a href={coursePath(id) + "/edit"}>← Course studio</a>
      <span className="sc-kicker">Gradebook</span>
      <h1>{title}</h1>
      <p>
        {finished} of {total} learners completed the course.
      </p>
      <nav aria-label="Filter learners" className="sc-tabs">
        <a aria-current={!pending ? "page" : undefined} href="?review=0">
          Learners · {total}
        </a>
        <a aria-current={pending ? "page" : undefined} href="?review=1">
          Needs review · {waiting}
        </a>
      </nav>
      {error}
      {!students.length && (
        <p>
          {pending
            ? "All caught up."
            : "Enrollments, scores and submitted work will appear here."}
        </p>
      )}
      {students.map((s) => (
        <details key={s.learner} className="sc-panel">
          <summary>
            {s.name} · {s.percent}% complete
          </summary>
          <div className="sc-stack">
            <Progress {...s} />
            {s.certificate && <CertLink code={s.certificate} />}
            {s.activities
              .filter((a) => !pending || needsReview(a))
              .map((a) => (
                <div key={a.id} className="sc-stack sc-box">
                  <div className="sc-row">
                    <b>{a.title}</b>
                    <small>
                      {a.done
                        ? "Completed"
                        : a.pending
                          ? "Needs grading"
                          : "In progress"}{" "}
                      {a.score != null && " · " + a.score + "%"}{" "}
                      {a.attempts && " · Attempts " + a.attempts}
                    </small>
                  </div>
                  {a.submitted && (
                    <>
                      <p>{a.instructions}</p>
                      <strong>Submission</strong>
                      <p className="sc-prose">{a.response}</p>
                      {a.file && <Attachment file={a.file} />}
                    </>
                  )}
                  {a.feedback && <p>Feedback · {a.feedback}</p>}
                  {a.pending && (
                    <form
                      className="sc-stack"
                      onSubmit={(e) => send("grade", s, a, e)}
                    >
                      <label>
                        Score out of 100 · pass mark {a.pass}%
                        <input
                          type="number"
                          required
                          min="0"
                          max="100"
                          name="score"
                        />
                      </label>
                      <label>
                        Feedback
                        <textarea name="feedback" maxLength={2000} required />
                      </label>
                      <button disabled={busy} className="ak-cta">
                        Return grade
                      </button>
                    </form>
                  )}
                  {a.question && (
                    <>
                      <strong>Learner question</strong>
                      <p>{a.question}</p>
                      {a.reply ? (
                        <p>{a.reply}</p>
                      ) : (
                        <form
                          className="sc-stack"
                          onSubmit={(e) => send("reply", s, a, e)}
                        >
                          <label>
                            Reply
                            <textarea name="reply" required maxLength={1200} />
                          </label>
                          <button disabled={busy} className="ak-cta">
                            Send reply
                          </button>
                        </form>
                      )}
                    </>
                  )}
                </div>
              ))}
          </div>
        </details>
      ))}
      {pages > 1 && (
        <div className="sc-row">
          {page > 1 && <a href={pageUrl(page - 1)}>← Previous</a>}
          <span>
            Page {page} of {pages}
          </span>
          {page < pages && <a href={pageUrl(page + 1)}>Next →</a>}
        </div>
      )}
    </section>
  );
}
