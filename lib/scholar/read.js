import { member, query, profilesReady } from "../db";
import { databaseConfigured } from "../database-config.mjs";
import { publicCategories } from "../category-data";
import { termsFor, priceConditions, discoveryOptions } from "../discovery";
import {
  available,
  editionJson,
  safe,
  courseRow,
  requireOwner,
  enrollment,
  entitled,
  products,
  staffAccess,
  uuid,
} from "./access";
import { lessons, unlocked, progressFor } from "./model";

export async function certificate(code) {
  if (typeof code !== "string" || !uuid.test(code)) return null;
  const [row] = await query(
    "SELECT n.certificate,n.name,n.completed,e.syllabus FROM ak_sc_enrollments n JOIN ak_sc_editions e ON n.edition=e.id JOIN ak_sc_courses c ON c.id=n.course WHERE n.certificate=$1 AND n.completed IS NOT NULL AND " +
      safe,
    code,
  );
  if (!row) return null;
  const { title, instructor } = JSON.parse(row.syllabus);
  return {
    code,
    title,
    instructor,
    name: row.name,
    completed: Number(row.completed),
  };
}

function overview(course) {
  const items = lessons(course);
  const {
    title,
    level,
    language,
    instructor,
    summary,
    cover,
    subject,
    certify,
    product,
  } = course;
  return {
    title,
    level,
    language,
    instructor,
    summary,
    category: course.category || "scholar",
    cover: cover || null,
    subject,
    certify,
    product,
    count: items.length,
    minutes: items.reduce((s, l) => s + l.minutes, 0),
  };
}
function outline(course, progress) {
  return {
    ...course,
    sections: course.sections.map((s) => ({
      ...s,
      lessons: s.lessons.map((l) => {
        const { id, type, title, minutes } = l;
        if (!progress || !unlocked(course, progress, id))
          return { id, type, title, minutes, locked: true };
        if (type !== "Quiz") return l;
        return {
          ...l,
          questions: l.questions.map(({ prompt, choices }) => ({
            prompt,
            choices,
          })),
        };
      }),
    })),
  };
}

export async function rowsFor(
  view,
  user,
  search,
  offset,
  { category = "", categoryRows = [], limit = 24, filters = {}, sort } = {},
) {
  if (view === "studio") {
    const rows = await query(
      "SELECT c.id,c.draft,c.accepting,c.blocked,c.revision,e.revision AS published,(SELECT count(*) FROM ak_sc_enrollments n WHERE n.course=c.id) AS enrolled FROM ak_sc_courses c LEFT JOIN ak_sc_editions e ON c.edition=e.id WHERE c.owner=$1 ORDER BY c.updated DESC,c.id LIMIT $3 OFFSET $2",
      user.id,
      offset,
      limit + 1,
    );
    return rows.map(({ draft, ...row }) => ({
      ...row,
      ...overview(JSON.parse(draft)),
    }));
  }
  if (view === "learning") {
    const rows = await query(
      "SELECT n.course AS id,e.syllabus,n.progress,n.certificate FROM ak_sc_enrollments n JOIN ak_sc_editions e ON n.edition=e.id JOIN ak_sc_courses c ON c.id=n.course WHERE n.learner=$1 AND " +
        safe +
        " ORDER BY n.started DESC,n.course LIMIT 25 OFFSET $2",
      user.id,
      offset,
    );
    return rows.map(({ syllabus, progress, ...row }) => {
      const course = JSON.parse(syllabus);
      return {
        ...row,
        ...overview(course),
        ...progressFor(course, JSON.parse(progress)),
      };
    });
  }
  const audit = view === "admin";
  if (!audit && !databaseConfigured()) return [];
  const values = [];
  const param = (value) => {
    values.push(value);
    return "$" + values.length;
  };
  const where = [
    "e.search_text LIKE " +
      param("%" + search.toLowerCase().replace(/[!_%]/g, "!$&") + "%") +
      " ESCAPE '!'",
  ];
  let branches;
  if (category && !audit) {
    if (!categoryRows.some((row) => row.path === category)) return [];
    // Match the same category branches as downloads. Compare the published
    // category once, even when this collection has many linked roots.
    branches = termsFor(category, categoryRows).map(
      (term) =>
        `(branch.path=${param(term)} OR branch.path LIKE ${param(term + "/%")})`,
    );
  }
  if (!audit) where.push(available(branches));
  let joins = "";
  const product = `(${editionJson()}->>'product')`;
  if (filters.language)
    where.push(`(${editionJson()}->>'language')=${param(filters.language)}`);
  if (filters.verified)
    where.push(
      "EXISTS (SELECT 1 FROM ak_wallets w WHERE w.member=c.owner AND w.verified=1)",
    );
  if (filters.price === "free") {
    if (filters.currency) return []; // Free enrollment has no checkout currency.
    where.push(`coalesce(${product},'')=''`);
  }
  if (
    filters.price === "paid" ||
    filters.currency ||
    sort === "price" ||
    sort === "highest"
  ) {
    joins = ` LEFT JOIN products p ON p.id=${product} AND p.owner=c.owner LEFT JOIN ak_listings ak ON ak.product=p.id`;
    if (filters.currency) where.push("p.id IS NOT NULL");
    if (filters.price !== "free")
      where.push(...priceConditions(filters, param));
  }
  const order =
    sort === "price" || sort === "highest"
      ? "CASE WHEN ak.slug IS NULL THEN 1 ELSE 0 END,coalesce(p.price,0) " +
        (sort === "price" ? "ASC" : "DESC") +
        ","
      : "";
  const result = await query(
    "SELECT c.id,c.blocked,c.accepting,e.syllabus" +
      (audit ? ",m.email AS seller" : "") +
      " FROM ak_sc_courses c JOIN ak_sc_editions e ON c.edition=e.id JOIN members m ON c.owner=m.id" +
      joins +
      " WHERE " +
      where.join(" AND ") +
      " ORDER BY " +
      order +
      "c.updated DESC,c.id LIMIT " +
      param(limit + 1) +
      " OFFSET " +
      param(offset),
    ...values,
  );
  return result.map(({ syllabus, ...row }) => ({
    ...overview(JSON.parse(syllabus)),
    ...row,
  }));
}

function gradeBook(n) {
  const course = JSON.parse(n.syllabus),
    progress = JSON.parse(n.progress);
  return {
    learner: n.learner,
    name: n.name,
    started: Number(n.started),
    edition: n.edition,
    certificate: n.certificate,
    ...progressFor(course, progress),
    activities: lessons(course).map((l) => {
      const { note, bookmark, ...step } = progress[l.id] || {};
      return {
        id: l.id,
        title: l.title,
        type: l.type,
        ...(l.type === "Assignment"
          ? { instructions: l.body, pass: l.pass }
          : {}),
        ...step,
      };
    }),
  };
}

export async function schoolPage(
  { req, res, params, query: q },
  admin = false,
) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  const [part, sub, extra] = params?.parts || [];
  const id = uuid.test(part) ? part : "";
  const view = admin ? "admin" : id ? sub || "course" : part || "catalog";
  const missing = { notFound: true };
  if (
    extra ||
    (!admin &&
      !(id
        ? ["course", "edit", "students", "learn", "review"].includes(view)
        : part === "verify"
          ? uuid.test(sub)
          : !sub && ["catalog", "studio", "learning", "new"].includes(view)))
  )
    return missing;
  const user = await member(req);
  let categoryRows = [],
    category = "";
  if (["new", "edit", "catalog"].includes(view)) {
    categoryRows = await publicCategories();
    if (view !== "edit" && q.category) {
      if (
        typeof q.category !== "string" ||
        !categoryRows.some((r) => r.path === q.category)
      )
        return missing;
      category = q.category;
    }
  }
  const vendor = ["edit", "new", "students", "studio"].includes(view);
  if (!user && !["catalog", "course", "verify"].includes(view)) {
    const path = admin
      ? "/admin/courses"
      : "/scholar/" +
        params.parts.join("/") +
        (view === "new" && category
          ? "?category=" + encodeURIComponent(category)
          : "");
    return {
      redirect: {
        destination: "/login?next=" + encodeURIComponent(path),
        permanent: false,
      },
    };
  }
  if (vendor && !user.roles.includes("vendor"))
    return { redirect: { destination: "/account", permanent: false } };
  if (["admin", "review"].includes(view) && !staffAccess(user)) return missing;
  const search = String(q.q || "")
    .trim()
    .slice(0, 100);
  const requestedPage = Math.max(
    1,
    Math.min(parseInt(q.page, 10) || 1, 100000),
  );
  const props = { user, view, id, search, category, categoryRows };
  try {
    if (user && ["course", "learning"].includes(view)) {
      const ready = await profilesReady();
      const [profile] = ready
        ? await query(
            "SELECT name,country,institution,goal FROM ak_learner_profiles WHERE member=$1",
            user.id,
          )
        : [];
      const [customer] = profile
        ? []
        : await query(
            "SELECT full_name FROM ak_customers WHERE member=$1",
            user.id,
          );
      props.name = profile?.name || customer?.full_name || "";
      if (ready) props.learnerProfile = profile || { name: props.name };
    }
    if (["catalog", "studio", "learning", "admin"].includes(view)) {
      const page = requestedPage;
      const options = view === "catalog" ? discoveryOptions(q) : {};
      const rows = await rowsFor(view, user, search, (page - 1) * 24, {
        category,
        categoryRows,
        ...options,
      });
      return {
        props: {
          ...props,
          ...options,
          rows: rows.slice(0, 24),
          page,
          more: rows.length > 24,
        },
      };
    }
    if (view === "verify") {
      const record = await certificate(sub);
      return record ? { props: { ...props, record } } : missing;
    }
    if (view === "new") {
      const [profile] = await query(
        "SELECT full_name FROM ak_customers WHERE member=$1",
        user.id,
      );
      props.name = profile?.full_name || "";
      return { props };
    }
    if (view === "learn") {
      const n = await enrollment(query, id, user.id);
      return {
        props: {
          ...props,
          course: outline(n.course, n.progress),
          progress: n.progress,
          certificate: n.certificate,
          initial: String(q.lesson || ""),
        },
      };
    }
    const row = await courseRow(query, id);
    if (view === "edit" || view === "students") {
      requireOwner(user, row);
      if (view === "edit")
        return {
          props: {
            ...props,
            revision: row.revision,
            accepting: !!row.accepting,
            blocked: !!row.blocked,
            course: JSON.parse(row.draft),
            products: await products(query, user.id),
          },
        };
      const pending = q.review === "1";
      const [counts] = await query(
        "SELECT count(*) AS total,coalesce(sum(needs_review),0) AS waiting,count(completed) AS finished FROM ak_sc_enrollments WHERE course=$1",
        id,
      );
      const total = Number(counts.total),
        waiting = Number(counts.waiting);
      const pages = Math.max(1, Math.ceil((pending ? waiting : total) / 12));
      const page = Math.min(requestedPage, pages);
      const people = await query(
        "SELECT n.*,e.syllabus FROM ak_sc_enrollments n JOIN ak_sc_editions e ON n.edition=e.id WHERE n.course=$1 AND n.needs_review>=$2 ORDER BY n.started DESC,n.learner LIMIT 12 OFFSET $3",
        id,
        Number(pending),
        (page - 1) * 12,
      );
      return {
        props: {
          ...props,
          title: JSON.parse(row.draft).title,
          students: people.map(gradeBook),
          total,
          waiting,
          finished: Number(counts.finished),
          page,
          pages,
          pending,
        },
      };
    }
    if (view === "review")
      return row.edition
        ? {
            props: {
              ...props,
              course: JSON.parse(row.syllabus),
              blocked: !!row.blocked,
            },
          }
        : missing;
    const [student] = user
      ? await query(
          "SELECT 1 AS active FROM ak_sc_enrollments WHERE learner=$1 AND course=$2",
          user.id,
          id,
        )
      : [];
    if (!row.listed) {
      if (student && row.accessible)
        return {
          redirect: {
            destination: "/scholar/" + id + "/learn",
            permanent: false,
          },
        };
      return missing;
    }
    const course = JSON.parse(row.syllabus);
    const [offer] = course.product
      ? await products(query, row.owner, course.product)
      : [];
    return {
      props: {
        ...props,
        course: outline(course),
        mine: row.owner === user?.id,
        enrolled: !!student,
        offer: offer || null,
        eligible: await entitled(query, user?.id, course.product),
      },
    };
  } catch (e) {
    if (e.http === 403 && view === "learn")
      return { props: { ...props, view: "locked" } };
    if (e.http === 403 || e.http === 404) return missing;
    throw e;
  }
}
