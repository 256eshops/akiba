export const levels = ["All levels", "Beginner", "Intermediate", "Advanced"];
export const lessonTypes = ["Lesson", "Quiz", "Assignment"];
export const lessons = (course) => course.sections.flatMap((s) => s.lessons);
export function progressFor(course, progress) {
  const items = lessons(course);
  const done = items.filter((l) => progress[l.id]?.done).length;
  return {
    done,
    total: items.length,
    percent: items.length ? Math.floor((done * 100) / items.length) : 0,
  };
}
export function unlocked(course, progress, id) {
  for (const item of lessons(course)) {
    if (item.id === id) return true;
    if (course.linear && !progress[item.id]?.done) return false;
  }
  return false;
}
export const formats = {
  mp4: "video/mp4",
  webm: "video/webm",
  mp3: "audio/mpeg",
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  zip: "application/zip",
  txt: "text/plain",
};
export const mediaKinds = {
  video: ["mp4", "webm"],
  cover: ["png", "jpg", "jpeg", "webp"],
  file: Object.keys(formats).filter((k) => !["mp4", "webm"].includes(k)),
};
export const fileLimit = (purpose) =>
  purpose === "cover" ? 10 : purpose === "video" ? 100 : 25;
export function fileUrl(file) {
  return "/api/scholar/media?id=" + file.id;
}
export const coursePath = (id) => "/scholar/" + id;

// Keep the same category, sort and marketplace filters when browsing more courses.
export function courseFilters({ filters, category, sort }) {
  const options = { ...filters, category, sort };
  delete options.kind;
  if (sort === "recent") delete options.sort;
  return Object.fromEntries(
    Object.entries(options).filter(([, value]) => value),
  );
}
