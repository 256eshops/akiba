import { ChevronRight, GraduationCap } from "lucide-react";
import { coursePath, fileUrl } from "../../lib/scholar/model";

export default function CourseLinks({ courses, edit = false, more }) {
  if (!courses?.length) return null;
  return (
    <section className="sc-recent" aria-label="LMS courses">
      <div>
        <h2>LMS courses</h2>
        {edit && <a href="/scholar/studio">Course studio →</a>}
        {more && <a href={more}>View all →</a>}
      </div>
      {courses.map((c) => (
        <a key={c.id} href={coursePath(c.id) + (edit ? "/edit" : "")}>
          {c.cover ? (
            <img src={fileUrl(c.cover)} alt="" />
          ) : (
            <GraduationCap size={24} />
          )}
          <span>
            <strong>{c.title}</strong>
            <small>
              {edit
                ? c.blocked
                  ? "Suspended"
                  : c.accepting
                    ? c.published === c.revision
                      ? "Published"
                      : "Published · Draft changes"
                    : "Draft"
                : c.product
                  ? "With purchase"
                  : "Free"}{" "}
              · {edit ? "Edit course" : c.instructor}
            </small>
          </span>
          <ChevronRight size={16} />
        </a>
      ))}
    </section>
  );
}
