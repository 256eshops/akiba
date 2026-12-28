import { randomUUID } from "node:crypto";
import { transaction, profilesReady } from "../db";
import { lockVendor, lockDraftOwner, approvalMessage } from "../vendors";
import { requireValue as check } from "../ak-config";
import {
  courseRow,
  courseCategory,
  requireOwner,
  staffAccess,
  text,
  uuid,
  products,
  entitled,
  enrollment,
} from "./access";
import { lessons, levels, lessonTypes, progressFor, unlocked } from "./model";

const list = (v, n) => {
  check(
    Array.isArray(v) && v.length <= n,
    "Too many items or missing curriculum.",
  );
  return v;
};
const mark = (n) => {
  check(
    Number.isInteger(n) && n >= 0 && n <= 100,
    "Enter a score from 0 to 100.",
  );
  return n;
};
function question(q, publish) {
  const choices = list(q?.choices, 6).map((v) => text(v, 400, publish));
  check(
    choices.length >= 2 &&
      Number.isInteger(q.answer) &&
      q.answer >= 0 &&
      q.answer < choices.length,
    "Select a correct answer.",
  );
  if (publish)
    check(
      new Set(choices).size === choices.length,
      "Give each quiz option a different answer.",
    );
  return { prompt: text(q.prompt, 600, publish), choices, answer: q.answer };
}

async function validate(run, row, input, publish) {
  const seen = new Set(),
    refs = new Map();
  function key(id) {
    check(
      typeof id === "string" && uuid.test(id) && !seen.has(id),
      "Duplicate or invalid curriculum item.",
    );
    seen.add(id);
    return id;
  }
  function asset(value, purpose) {
    if (!value) return null;
    check(
      typeof value.id === "string" &&
        uuid.test(value.id) &&
        (!refs.has(value.id) || refs.get(value.id).purpose === purpose),
      "Invalid attachment.",
    );
    const file = refs.get(value.id) || { id: value.id, purpose };
    refs.set(file.id, file);
    return file;
  }
  check(input && levels.includes(input.level), "Choose a course level.");
  const course = {
    category: await courseCategory(run, input.category),
    title: text(input.title, 120, true),
    summary: text(input.summary, 2400, publish),
    instructor: text(input.instructor, 100, publish),
    subject: text(input.subject, 80),
    language: text(input.language, 50, publish),
    level: input.level,
    outcomes: text(input.outcomes, 1500),
    requirements: text(input.requirements, 1000),
    cover: asset(input.cover, "cover"),
    linear: input.linear === true,
    certify: input.certify === true,
    product: text(input.product, 64),
    sections: list(input.sections, 40).map((section) => {
      const items = list(section?.lessons, 60).map((l) => {
        check(lessonTypes.includes(l?.type), "Choose a lesson type.");
        const lesson = {
          id: key(l.id),
          title: text(l.title, 150, publish),
          type: l.type,
          body: text(l.body, 30000),
          video: asset(l.video, "video"),
          files: list(l.files, 8)
            .map((f) => asset(f, "file"))
            .filter(Boolean),
          link: text(l.link, 1500),
          minutes: Number(l.minutes || 0),
        };
        check(
          Number.isInteger(lesson.minutes) &&
            lesson.minutes >= 0 &&
            lesson.minutes <= 1440,
          "Enter lesson minutes from 0 to 1440.",
        );
        check(
          !lesson.link ||
            (/^https:\/\//i.test(lesson.link) && URL.canParse(lesson.link)),
          "Use an HTTPS resource link.",
        );
        if (l.type !== "Lesson") {
          lesson.pass = mark(l.pass);
          check(lesson.pass > 0, "Set a pass mark of at least 1%.");
        }
        if (l.type === "Quiz") {
          lesson.questions = list(l.questions, 50).map((q) =>
            question(q, publish),
          );
          check(
            !publish || lesson.questions.length,
            "Add a question to each quiz.",
          );
        } else if (publish) {
          check(
            l.type === "Lesson"
              ? lesson.body ||
                  lesson.video ||
                  lesson.files.length ||
                  lesson.link
              : lesson.body,
            "Add content or instructions to " + lesson.title + ".",
          );
        }
        return lesson;
      });
      check(!publish || items.length, "Add a lesson to each section.");
      return {
        id: key(section.id),
        title: text(section.title, 120, publish),
        lessons: items,
      };
    }),
  };
  check(
    lessons(course).length <= 200 && refs.size <= 400,
    "Limit the course to 200 lessons and 400 files.",
  );
  if (publish)
    check(course.sections.length, "Add a section before publishing.");
  if (course.product && publish)
    check(
      (await products(run, row.owner, course.product)).length,
      "Choose one of your published paid products.",
    );
  if (refs.size) {
    const ids = [...refs.keys()];
    const rows = await run(
      "SELECT id,purpose,filename,mime,bytes FROM ak_sc_files WHERE course=$1 AND owner=$2 AND ready=1 AND id IN (" +
        ids.map((_, i) => "$" + (i + 3)).join(",") +
        ")",
      row.id,
      row.owner,
      ...ids,
    );
    check(
      rows.length === refs.size,
      "Upload each file to this course before saving.",
    );
    for (const f of rows) {
      const ref = refs.get(f.id);
      check(f.purpose === ref.purpose, "Incorrect file type.");
      Object.assign(ref, f);
    }
  }
  check(
    JSON.stringify(course).length < 750000,
    "Shorten the course text or split it into two courses.",
  );
  return course;
}

async function edit(run, user, body) {
  const { action, id } = body;
  check(
    user.roles.includes("vendor") && (await lockDraftOwner(run, user.id)),
    "Seller access required.",
    403,
  );
  if (action === "create") {
    const courseId = randomUUID();
    const draft = {
      title: text(body.title, 120, true),
      category: await courseCategory(run, body.category),
      summary: text(body.summary, 2400),
      instructor: text(body.instructor, 100),
      subject: "",
      language: "English",
      level: levels[0],
      outcomes: "",
      requirements: "",
      linear: true,
      certify: true,
      product: "",
      sections: [],
    };
    await run(
      "INSERT INTO ak_sc_courses(id,owner,draft,updated) VALUES($1,$2,$3,$4)",
      courseId,
      user.id,
      JSON.stringify(draft),
      Date.now(),
    );
    return { id: courseId };
  }
  const row = await courseRow(run, id, true);
  requireOwner(user, row);
  check(!row.blocked, "Course suspended by a reviewer.", 403);
  check(
    row.revision === body.revision,
    "The course changed in another window. Reload before saving.",
    409,
  );
  if (action === "pause") {
    await run(
      "UPDATE ak_sc_courses SET accepting=0,revision=revision+1 WHERE id=$1",
      id,
    );
    return { revision: row.revision + 1 };
  }
  const publish = action === "publish";
  const course = await validate(run, row, body.course, publish);
  const data = JSON.stringify(course);
  let edition = row.edition;
  if (publish) {
    check(
      user.canSell && (await lockVendor(run, user.id)),
      approvalMessage,
      403,
    );
    edition = randomUUID();
    await run(
      "INSERT INTO ak_sc_editions(id,course,syllabus,search_text,revision,created) VALUES($1,$2,$3,$4,$5,$6)",
      edition,
      id,
      data,
      [
        course.title,
        course.instructor,
        course.subject,
        course.language,
        course.summary,
      ]
        .join(" ")
        .toLowerCase(),
      row.revision + 1,
      Date.now(),
    );
  }
  await run(
    "UPDATE ak_sc_courses SET draft=$2,revision=revision+1,updated=$3,edition=$4,accepting=$5 WHERE id=$1",
    id,
    data,
    Date.now(),
    edition,
    publish ? 1 : row.accepting,
  );
  return { revision: row.revision + 1, course };
}

function learnerName(body) {
  const name = text(body.name, 100, true);
  check(!/[\r\n]/.test(name) && name.length >= 2, "Enter your full name.");
  return name;
}

async function saveLearner(run, user, body) {
  if (!(await profilesReady(run))) {
    // Name-only enrollment is independent of optional profile storage.
    check(
      body.action === "enroll" &&
        !body.country &&
        !body.institution &&
        !body.goal,
      "Learner profiles are temporarily unavailable. Reload and try again.",
      503,
    );
    return;
  }
  const name = learnerName(body);
  const country = text(body.country, 80),
    institution = text(body.institution, 120),
    goal = text(body.goal, 300);
  await run(
    `INSERT INTO ak_learner_profiles(member,name,country,institution,goal,updated)
  VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(member) DO UPDATE SET name=excluded.name,
  country=CASE WHEN $7=1 THEN excluded.country ELSE ak_learner_profiles.country END,
  institution=CASE WHEN $8=1 THEN excluded.institution ELSE ak_learner_profiles.institution END,
  goal=CASE WHEN $9=1 THEN excluded.goal ELSE ak_learner_profiles.goal END,updated=excluded.updated`,
    user.id,
    name,
    country,
    institution,
    goal,
    Date.now(),
    Number(body.country !== undefined),
    Number(body.institution !== undefined),
    Number(body.goal !== undefined),
  );
  return { ok: true };
}

async function join(run, user, body) {
  const row = await courseRow(run, body.id, true);
  check(row.listed && row.edition, "Enrollment is closed.", 403);
  check(
    row.owner !== user.id,
    "Use the instructor preview for your own course.",
  );
  const course = JSON.parse(row.syllabus);
  check(
    await entitled(run, user.id, course.product),
    "Purchase this course with your AKIBA account first.",
    403,
  );
  const name = learnerName(body);
  const [joined] = await run(
    "INSERT INTO ak_sc_enrollments(course,learner,edition,name,started) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING learner",
    row.id,
    user.id,
    row.edition,
    name,
    Date.now(),
  );
  if (joined) await saveLearner(run, user, body);
  return { id: row.id };
}

async function study(run, user, body) {
  const { action, id, lesson } = body;
  const reviewing = ["grade", "reply"].includes(action);
  if (reviewing) requireOwner(user, await courseRow(run, id));
  const learner = reviewing ? text(body.learner, 80, true) : user.id;
  const n = await enrollment(run, id, learner, true);
  const item = lessons(n.course).find((l) => l.id === lesson);
  check(
    item && unlocked(n.course, n.progress, lesson),
    "Complete the earlier lessons first.",
    403,
  );
  const step = (n.progress[lesson] ??= {});
  if (action === "note") step.note = text(body.note, 3000);
  else if (action === "bookmark") step.bookmark = !!body.bookmark;
  else if (action === "ask") {
    check(
      !step.question || step.reply,
      "Your question is waiting for a reply.",
    );
    step.question = text(body.question, 1200, true);
    step.reply = "";
  } else if (action === "reply") {
    check(step.question, "No question to answer.");
    step.reply = text(body.reply, 1200, true);
  } else {
    check(!step.done, "Already completed.", 409);
    if (action === "complete") {
      check(item.type === "Lesson", "This activity must be graded.");
      step.done = true;
    } else if (action === "quiz") {
      check(
        item.type === "Quiz" &&
          Array.isArray(body.answers) &&
          body.answers.length === item.questions.length,
        "Answer every question.",
      );
      let correct = 0;
      item.questions.forEach((q, i) => {
        const a = body.answers[i];
        check(
          Number.isInteger(a) && a >= 0 && a < q.choices.length,
          "Answer every question.",
        );
        if (a === q.answer) correct++;
      });
      step.attempts = (step.attempts || 0) + 1;
      step.score = Math.round((correct * 10000) / item.questions.length) / 100;
      step.done = step.score >= item.pass;
    } else if (action === "submit") {
      check(
        item.type === "Assignment" && !step.pending,
        "Assignment unavailable.",
      );
      const response = text(body.response, 6000);
      let file = null;
      if (body.file) {
        [file] = await run(
          "SELECT id,filename,bytes,mime FROM ak_sc_files WHERE id=$1 AND owner=$2 AND course=$3 AND purpose='submission' AND ready=1",
          text(body.file, 36, true),
          user.id,
          id,
        );
        check(file, "Invalid submission.", 403);
      }
      check(response || file, "Add your response or attach a file.");
      Object.assign(step, {
        response,
        file,
        pending: true,
        submitted: randomUUID(),
        score: null,
        feedback: "",
      });
    } else {
      check(
        action === "grade" &&
          item.type === "Assignment" &&
          step.pending &&
          step.submitted === body.submitted,
        "Submission already reviewed or changed.",
        409,
      );
      step.score = mark(body.score);
      step.feedback = text(body.feedback, 2000);
      step.pending = false;
      step.done = step.score >= item.pass;
    }
  }
  if (step.done && !step.finished) step.finished = Date.now();
  const stats = progressFor(n.course, n.progress);
  if (stats.percent === 100 && !n.completed) {
    n.completed = Date.now();
    if (n.course.certify) n.certificate = randomUUID();
  }
  await run(
    "UPDATE ak_sc_enrollments SET progress=$3,completed=$4,certificate=$5,needs_review=$6 WHERE course=$1 AND learner=$2",
    id,
    learner,
    JSON.stringify(n.progress),
    n.completed,
    n.certificate,
    Number(
      Object.values(n.progress).some(
        (a) => a.pending || (a.question && !a.reply),
      ),
    ),
  );
  return { done: !!step.done, score: step.score, certificate: n.certificate };
}

export function act(user, body) {
  check(user, "Sign in first.", 401);
  return transaction(async (run) => {
    const { action, id } = body;
    if (["create", "save", "publish", "pause"].includes(action))
      return edit(run, user, body);
    if (action === "moderate") {
      check(staffAccess(user), "Reviewer access required.", 403);
      const row = await courseRow(run, id, true);
      check(
        row.edition && typeof body.blocked === "boolean",
        "Select a published course.",
      );
      const blocked = Number(body.blocked);
      await run("UPDATE ak_sc_courses SET blocked=$2 WHERE id=$1", id, blocked);
      await run(
        "INSERT INTO ak_sc_reviews VALUES($1,$2,$3,$4,$5,$6)",
        randomUUID(),
        id,
        user.id,
        blocked,
        text(body.reason, 500, true),
        Date.now(),
      );
      return { ok: true };
    }
    if (action === "profile") return saveLearner(run, user, body);
    if (action === "enroll") return join(run, user, body);
    return study(run, user, body);
  });
}
