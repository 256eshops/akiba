import { useRef, useState } from "react";
import { FileDown, UploadCloud, X, ArrowRight, Award } from "lucide-react";
import { fileUrl, fileLimit, mediaKinds } from "../../lib/scholar/model";
import { chunkBytes } from "../../lib/uganda";

export async function post(body, path = "course") {
  const res = await fetch("/api/scholar/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await res.json().catch(() => null);
  if (!res.ok || !result)
    throw Error(result?.error || "Please check your connection and try again.");
  return result;
}
export function useTask() {
  const working = useRef(false);
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  async function run(fn) {
    if (working.current) return;
    working.current = true;
    set(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(e.message || "Please try again.");
    } finally {
      working.current = false;
      set(false);
    }
  }
  return {
    run,
    busy,
    error: error && (
      <p role="alert" className="sc-error">
        {error}
      </p>
    ),
  };
}
export function Upload({ course, purpose, onFile, onBusy }) {
  const [status, set] = useState("");
  const { busy, error, run } = useTask();
  const input = useRef(null);
  const ext = mediaKinds[purpose === "submission" ? "file" : purpose];
  const label = {
    cover: "Upload cover",
    video: "Upload video",
    file: "Add resource",
    submission: "Attach file",
  }[purpose];
  async function send(file) {
    if (!file) return;
    if (!file.size || file.size > fileLimit(purpose) * chunkBytes)
      throw Error("Choose a non-empty file within the size limit.");
    onBusy?.(true);
    try {
      const { id } = await post(
        {
          action: "begin",
          id: course,
          filename: file.name,
          purpose,
          bytes: file.size,
        },
        "upload",
      );
      for (let i = 0; i < file.size; i += chunkBytes) {
        set("Uploading " + Math.floor((100 * i) / file.size) + "%");
        const data = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result.split(",")[1]);
          reader.onerror = () => reject(Error("Could not read file."));
          reader.readAsDataURL(file.slice(i, i + chunkBytes));
        });
        await post(
          { action: "part", id, part: i / chunkBytes, data },
          "upload",
        );
      }
      set("Preparing file…");
      onFile(await post({ action: "finish", id }, "upload"));
    } finally {
      set("");
      onBusy?.(false);
    }
  }
  return (
    <div className="sc-upload">
      <input
        type="file"
        hidden
        ref={input}
        accept={ext.map((e) => "." + e).join(",")}
        aria-label={label}
        onChange={(e) => {
          const file = e.target.files[0];
          e.target.value = "";
          run(() => send(file));
        }}
      />
      <button
        type="button"
        className="sc-outline"
        disabled={busy}
        onClick={() => input.current.click()}
      >
        <UploadCloud size={17} />
        {busy ? status || "Starting…" : label}
      </button>
      <small>
        {ext.join(", ").toUpperCase()} · {fileLimit(purpose)} MiB max
      </small>
      {error}
    </div>
  );
}
export function Attachment({ file, remove }) {
  return (
    <div className="sc-row">
      <a href={fileUrl(file)} download={file.filename}>
        <FileDown size={17} /> {file.filename}
      </a>
      {remove && (
        <button
          type="button"
          aria-label={"Remove " + file.filename}
          onClick={remove}
        >
          <X size={17} />
        </button>
      )}
    </div>
  );
}
export function Cover({ course }) {
  return (
    <div className={"sc-cover" + (course.cover ? "" : " sc-illustration")}>
      <img
        src={
          course.cover
            ? fileUrl(course.cover)
            : "/images/collections/scholar.webp"
        }
        alt=""
      />
    </div>
  );
}
export function Progress({ percent, done, total }) {
  return (
    <div className="sc-progress">
      <div className="sc-row">
        <span>
          {done} of {total} complete
        </span>
        <b>{percent}%</b>
      </div>
      <progress value={percent} max="100" />
    </div>
  );
}
export function CertLink({ code }) {
  return (
    <a className="sc-outline" href={"/scholar/verify/" + code}>
      <Award size={18} />
      View certificate <ArrowRight size={16} />
    </a>
  );
}
export function Media({ lesson }) {
  return (
    <>
      {lesson.video && (
        <video
          controls
          playsInline
          preload="metadata"
          src={fileUrl(lesson.video)}
          aria-label={lesson.title}
        />
      )}
      {lesson.body && <div className="sc-prose">{lesson.body}</div>}
      {lesson.link && /^https:\/\//i.test(lesson.link) && (
        <a href={lesson.link} rel="noopener noreferrer" target="_blank">
          Open lesson link ↗
        </a>
      )}
      {lesson.files.map((file) => (
        <div key={file.id}>
          {file.mime === "audio/mpeg" && (
            <audio controls preload="none" src={fileUrl(file)} />
          )}
          <Attachment file={file} />
        </div>
      ))}
    </>
  );
}
