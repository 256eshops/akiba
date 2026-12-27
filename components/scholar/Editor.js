import { useState, useEffect } from "react";
import {
  ArrowUp,
  ArrowDown,
  Trash2,
  Plus,
  FileText,
  ClipboardCheck,
  BookOpen,
  Eye,
} from "lucide-react";
import { Categories } from "../Categories";
import { VerificationNotice } from "../SellerHome";
import {
  lessons,
  lessonTypes,
  levels,
  coursePath,
  fileUrl,
} from "../../lib/scholar/model";
import { Upload, Attachment, Media, post, useTask } from "./Shared";

export function NewCourse({ name, category }) {
  const [path, setPath] = useState(category);
  const { error, busy, run } = useTask();
  return (
    <form
      className="sc-panel sc-stack sc-narrow"
      onSubmit={(e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget));
        run(async () => {
          const { id } = await post({ action: "create", ...data });
          location.assign(coursePath(id) + "/edit");
        });
      }}
    >
      <span className="sc-kicker">AKIBA Scholar</span>
      <h1>Create a course</h1>
      <p>
        Start with a private draft. Add lessons, videos and assessments before
        you publish.
      </p>
      <label>
        Course title
        <input
          name="title"
          placeholder="e.g. Bookkeeping for small businesses"
          maxLength={120}
          required
        />
      </label>
      <label>
        Instructor name
        <input name="instructor" defaultValue={name} maxLength={100} required />
        <small>Shown on the course page and certificates.</small>
      </label>
      <Categories required scholarOnly value={path} onChange={setPath} />
      {error}
      <button className="ak-cta" disabled={busy}>
        Create draft
      </button>
    </form>
  );
}
function changeAt(items, index, item) {
  return items.map((v, i) => (i === index ? item : v));
}
function Controls({ index, items, set, label }) {
  const move = (d) => {
    const result = items.slice();
    result.splice(index + d, 0, ...result.splice(index, 1));
    set(result);
  };
  return (
    <div className="sc-controls">
      <button
        type="button"
        title={"Move " + label + " up"}
        disabled={!index}
        onClick={() => move(-1)}
      >
        <ArrowUp size={16} />
      </button>
      <button
        type="button"
        title={"Move " + label + " down"}
        disabled={index === items.length - 1}
        onClick={() => move(1)}
      >
        <ArrowDown size={16} />
      </button>
      <button
        type="button"
        title={"Remove " + label}
        onClick={() => {
          if (confirm("Remove this " + label + " from the draft?"))
            set(items.filter((_, i) => i !== index));
        }}
      >
        <Trash2 size={16} />
      </button>
    </div>
  );
}
const question = () => ({ prompt: "", choices: ["", ""], answer: 0 });
function Questions({ lesson, patch }) {
  const set = (questions) => patch({ questions });
  return (
    <>
      {lesson.questions.map((q, i) => {
        const update = (v) =>
          set(changeAt(lesson.questions, i, { ...q, ...v }));
        return (
          <div className="sc-box sc-stack" key={i}>
            <div className="sc-row">
              <b>Question {i + 1}</b>
              <Controls
                index={i}
                items={lesson.questions}
                set={set}
                label="question"
              />
            </div>
            <label>
              Question text
              <textarea
                rows={2}
                value={q.prompt}
                maxLength={600}
                onChange={(e) => update({ prompt: e.target.value })}
              />
            </label>
            <small>Select the correct answer with the circle.</small>
            {q.choices.map((c, j) => (
              <div key={j} className="sc-choice">
                <input
                  aria-label={"Correct answer " + (j + 1)}
                  type="radio"
                  name={lesson.id + "-" + i}
                  checked={q.answer === j}
                  onChange={() => update({ answer: j })}
                />
                <input
                  aria-label={"Option " + (j + 1)}
                  placeholder={"Option " + (j + 1)}
                  maxLength={400}
                  value={c}
                  onChange={(e) =>
                    update({ choices: changeAt(q.choices, j, e.target.value) })
                  }
                />
                {q.choices.length > 2 && (
                  <button
                    aria-label="Remove option"
                    onClick={() =>
                      update({
                        choices: q.choices.filter((_, k) => k !== j),
                        answer:
                          q.answer === j
                            ? 0
                            : q.answer > j
                              ? q.answer - 1
                              : q.answer,
                      })
                    }
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
            {q.choices.length < 6 && (
              <button
                className="sc-link"
                onClick={() => update({ choices: [...q.choices, ""] })}
              >
                + Add option
              </button>
            )}
          </div>
        );
      })}
      <button
        className="sc-outline"
        onClick={() => set([...lesson.questions, question()])}
      >
        + Add question
      </button>
    </>
  );
}

function EditLesson({ lesson, patch, upload, controls }) {
  const [initiallyOpen] = useState(!lesson.title);
  return (
    <details className="sc-lesson" open={initiallyOpen}>
      <summary>
        {lesson.type} · {lesson.title || "Untitled"}
      </summary>
      <div className="sc-stack">
        {controls}
        <label>
          Activity title
          <input
            value={lesson.title}
            maxLength={150}
            onChange={(e) => patch({ title: e.target.value })}
          />
        </label>
        <label>
          Duration in minutes
          <input
            type="number"
            min="0"
            max="1440"
            value={lesson.minutes || ""}
            placeholder="Optional"
            onChange={(e) => patch({ minutes: Number(e.target.value) })}
          />
        </label>
        <label>
          {lesson.type === "Lesson" ? "Lesson text" : "Instructions"}
          <textarea
            rows={6}
            value={lesson.body}
            maxLength={30000}
            onChange={(e) => patch({ body: e.target.value })}
          />
        </label>
        {lesson.video ? (
          <>
            <video controls preload="metadata" src={fileUrl(lesson.video)} />
            <Attachment
              file={lesson.video}
              remove={() => patch({ video: null })}
            />
          </>
        ) : (
          <Upload
            {...upload}
            purpose="video"
            onFile={(video) => patch({ video })}
          />
        )}
        <label>
          Resource link
          <input
            type="url"
            placeholder="https://"
            maxLength={1500}
            value={lesson.link}
            onChange={(e) => patch({ link: e.target.value })}
          />
        </label>
        {lesson.files.map((f) => (
          <Attachment
            key={f.id}
            file={f}
            remove={() =>
              patch({ files: lesson.files.filter((x) => x.id !== f.id) })
            }
          />
        ))}
        {lesson.files.length < 8 && (
          <Upload
            {...upload}
            purpose="file"
            onFile={(f) => patch({ files: [...lesson.files, f] })}
          />
        )}
        {lesson.type !== "Lesson" && (
          <label>
            Pass mark (%)
            <input
              type="number"
              min="1"
              max="100"
              value={lesson.pass || ""}
              onChange={(e) => patch({ pass: Number(e.target.value) })}
            />
          </label>
        )}
        {lesson.type === "Quiz" && <Questions lesson={lesson} patch={patch} />}
      </div>
    </details>
  );
}

function Curriculum({ course, patch, upload }) {
  const set = (sections) => patch({ sections });
  return (
    <>
      {!course.sections.length && (
        <p>
          Group lessons into sections. Start with an introduction or the first
          topic.
        </p>
      )}
      {course.sections.map((section, i) => {
        const update = (v) =>
          set(changeAt(course.sections, i, { ...section, ...v }));
        const setItems = (items) => update({ lessons: items });
        return (
          <section key={section.id} className="sc-panel sc-stack">
            <div className="sc-row">
              <span className="sc-kicker">Section {i + 1}</span>
              <Controls
                items={course.sections}
                index={i}
                set={set}
                label="section"
              />
            </div>
            <label>
              Section title
              <input
                value={section.title}
                placeholder="e.g. Getting started"
                maxLength={120}
                onChange={(e) => update({ title: e.target.value })}
              />
            </label>
            {section.lessons.map((lesson, j) => (
              <EditLesson
                key={lesson.id}
                lesson={lesson}
                upload={upload}
                patch={(v) =>
                  setItems(changeAt(section.lessons, j, { ...lesson, ...v }))
                }
                controls={
                  <Controls
                    items={section.lessons}
                    index={j}
                    set={setItems}
                    label="activity"
                  />
                }
              />
            ))}
            <div className="sc-tools">
              {lessonTypes.map((type, n) => {
                const Icon = [BookOpen, ClipboardCheck, FileText][n];
                return (
                  <button
                    key={type}
                    className="sc-outline"
                    onClick={() =>
                      setItems([
                        ...section.lessons,
                        {
                          type,
                          id: crypto.randomUUID(),
                          title: "",
                          minutes: 0,
                          body: "",
                          link: "",
                          files: [],
                          pass: 70,
                          questions: [question()],
                        },
                      ])
                    }
                  >
                    <Icon size={16} />
                    Add {type.toLowerCase()}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
      <button
        className="sc-outline"
        onClick={() =>
          set([
            ...course.sections,
            { id: crypto.randomUUID(), title: "", lessons: [] },
          ])
        }
      >
        <Plus size={17} />
        Add section
      </button>
    </>
  );
}

export function Preview({ course }) {
  return (
    <div className="sc-stack">
      {course.cover && (
        <img
          className="sc-image"
          src={fileUrl(course.cover)}
          alt="Course cover"
        />
      )}
      <h2>{course.title}</h2>
      <p>
        {course.instructor} · {course.level} · {course.language}
      </p>
      <p className="sc-prose">{course.summary}</p>
      {course.sections.map((s) => (
        <section className="sc-panel sc-stack" key={s.id}>
          <h3>{s.title}</h3>
          {s.lessons.map((l) => (
            <details className="sc-lesson" key={l.id}>
              <summary>
                {l.type} · {l.title}
              </summary>
              <div className="sc-stack">
                <Media lesson={l} />
                {l.questions?.map((q, i) => (
                  <div key={i}>
                    <strong>{q.prompt}</strong>
                    {q.choices.map((c, j) => (
                      <p key={j}>
                        {j === q.answer ? "✓ " : "○ "}
                        {c}
                      </p>
                    ))}
                  </div>
                ))}
              </div>
            </details>
          ))}
        </section>
      ))}
    </div>
  );
}

export function Editor({
  id,
  user,
  revision,
  course: initial,
  accepting,
  products,
  blocked,
}) {
  const [course, set] = useState(initial),
    [rev, setRev] = useState(revision),
    [tab, select] = useState(0);
  const [dirty, change] = useState(false),
    [live, setLive] = useState(accepting),
    [status, say] = useState(""),
    [uploading, setUpload] = useState(false);
  const { run, busy, error } = useTask();
  const patch = (v) => {
    set((prev) => ({ ...prev, ...v }));
    change(true);
    say("");
  };
  const upload = { course: id, onBusy: setUpload };
  useEffect(() => {
    if (!dirty && !uploading) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, uploading]);
  function save(action) {
    say("");
    run(async () => {
      const result = await post({ action, id, course, revision: rev });
      setRev(result.revision);
      if (action === "pause") {
        setLive(false);
        say("New enrollments paused.");
        return;
      }
      set(result.course);
      change(false);
      if (action === "publish") {
        setLive(true);
        say("Course published.");
      } else say("Draft saved.");
    });
  }
  const count = lessons(course).length;
  const field = (k, label, max, rows = 0) => {
    const props = {
      value: course[k],
      maxLength: max,
      onChange: (e) => patch({ [k]: e.target.value }),
    };
    return (
      <label>
        {label}
        {rows ? <textarea {...props} rows={rows} /> : <input {...props} />}
      </label>
    );
  };
  return (
    <div className="sc-stack sc-edit">
      <div className="sc-row">
        <a href="/scholar/studio">← Course studio</a>
        <span className="sc-kicker">
          {blocked ? "On hold" : live ? "Published" : "Private"}
        </span>
      </div>
      <h1>{course.title || "Edit course"}</h1>
      <div className="sc-row">
        <span>
          {course.sections.length}{" "}
          {course.sections.length === 1 ? "section" : "sections"} · {count}{" "}
          {count === 1 ? "activity" : "activities"}
        </span>
        <a href={coursePath(id) + "/students"}>Gradebook →</a>
      </div>
      <fieldset disabled={busy || uploading || blocked} className="sc-stack">
        <div className="sc-tabs">
          {["Details", "Curriculum", "Settings", "Preview"].map((t, i) => (
            <button key={t} aria-pressed={i === tab} onClick={() => select(i)}>
              {t}
            </button>
          ))}
        </div>
        {tab === 0 && (
          <div className="sc-panel sc-stack">
            {field("title", "Course title", 120)}
            {field("instructor", "Instructor name", 100)}
            <Categories
              required
              scholarOnly
              value={course.category || "scholar"}
              onChange={(category) => patch({ category })}
            />
            {field("summary", "Course description", 2400, 4)}
            <div className="sc-split">
              {field("subject", "Subject", 80)}
              {field("language", "Language", 50)}
            </div>
            <label>
              Level
              <select
                value={course.level}
                onChange={(e) => patch({ level: e.target.value })}
              >
                {levels.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </label>
            {field("outcomes", "What learners will achieve", 1500, 3)}
            {field("requirements", "Prerequisites", 1000, 2)}
            {course.cover ? (
              <>
                <img
                  src={fileUrl(course.cover)}
                  className="sc-image"
                  alt="Course cover"
                />
                <button
                  className="sc-link"
                  onClick={() => patch({ cover: null })}
                >
                  Remove cover
                </button>
              </>
            ) : (
              <Upload
                {...upload}
                purpose="cover"
                onFile={(cover) => patch({ cover })}
              />
            )}
            <button className="sc-outline" onClick={() => select(1)}>
              Build curriculum →
            </button>
          </div>
        )}
        {tab === 1 && <Curriculum {...{ course, patch, upload }} />}
        {tab === 2 && (
          <div className="sc-panel sc-stack">
            <h2>Enrollment</h2>
            <label>
              Access
              <select
                value={course.product}
                onChange={(e) => patch({ product: e.target.value })}
              >
                <option value="">Free enrollment</option>
                {course.product &&
                  !products.some((p) => p.id === course.product) && (
                    <option value={course.product}>Product unavailable</option>
                  )}
                {products.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.title} · {p.price}
                  </option>
                ))}
              </select>
            </label>
            <p>
              For paid access, link one of your published, one-time products.
              Existing buyers can enroll too.{" "}
              <a href="/create" target="_blank" rel="noopener">
                Create a product ↗
              </a>
            </p>
            <label className="sc-choice">
              <input
                type="checkbox"
                checked={course.linear}
                onChange={(e) => patch({ linear: e.target.checked })}
              />
              Complete activities in order
            </label>
            <label className="sc-choice">
              <input
                type="checkbox"
                checked={course.certify}
                onChange={(e) => patch({ certify: e.target.checked })}
              />
              Issue completion certificates
            </label>
            <p>
              All activities are required. Learners can retry quizzes and
              resubmit assignments after feedback. Published updates apply to
              new enrollments.
            </p>
            {live && (
              <button className="sc-outline" onClick={() => save("pause")}>
                Pause new enrollments
              </button>
            )}
          </div>
        )}
        {tab === 3 && <Preview course={course} />}
      </fieldset>
      {blocked ? (
        <p role="alert">
          Publishing is paused by an administrator.{" "}
          <a href="/support?view=vendor">Contact support</a>
        </p>
      ) : (
        <VerificationNotice user={user} />
      )}
      {live && (
        <a href={coursePath(id)}>
          <Eye size={17} /> View published course
        </a>
      )}
      {!blocked && (
        <div className="sc-actions">
          {error}
          <small role="status">
            {uploading
              ? "Uploading…"
              : busy
                ? "Saving…"
                : status || (dirty ? "Unsaved changes" : "")}
          </small>
          <div className="sc-tools">
            <button
              className="sc-outline"
              disabled={busy || uploading}
              onClick={() => save("save")}
            >
              Save draft
            </button>
            {user.canSell && (
              <button
                className="ak-cta"
                disabled={busy || uploading}
                onClick={() => save("publish")}
              >
                {live ? "Publish updates" : "Publish course"}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
