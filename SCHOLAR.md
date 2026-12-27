# AKIBA Scholar courses

Scholar adapts the self-paced learning workflows in Tusoma Languages
(`scof256/dante-school`, revision `0ea05fa448d1d9f8b1ee7fab296010feb2e4f2f9`).
The reference points are the course, learner and assessment services in
`src/modules/lms/server`, the student learning player and the assignment
submission guide. AKIBA uses its own WorkOS sessions, seller policy, database,
checkout and navigation. No AI services, prompts or keys are involved.
This change adds course tools to AKIBA. It does not import accounts or course
content from Tusoma.

## Teach a course

1. Open **Vendor → My products → New product**. Set **Product type** to
   **LMS course** and choose any active category or subcategory. You can also
   select a category first and tap **Create LMS course** without losing it.
   Revision Courses remains a regular subcategory for courses and downloads.
   Enter a title and instructor name.
   Choose **Continue to course builder** to save a private draft.
   You can also start from **Explore → any category → Create course** or
   **Vendor → Course studio**. Find recent drafts in **My products** and
   all your courses in **Course studio**.
2. In **Details**, review the category, description, subject, language, level,
   outcomes and prerequisites. Optionally add a cover. Published courses appear
   in the selected category and its parent categories.
3. In **Curriculum**, group activities into sections. Use the arrows to reorder
   sections, activities and quiz questions. A lesson can include text, an
   HTTPS link, an uploaded video and up to eight downloadable resources.
   Give each quiz question two to six choices and select its correct answer.
   Add assignment instructions and set each assessment's pass mark.
4. In **Settings**, choose free enrollment or link one published one-time
   AKIBA product you own. Buyers should sign in for checkout and return to
   the course to enroll. Existing qualifying buyers also have access.
   The product sets the price. The course has no separate checkout.
5. Choose sequential or flexible access and whether to issue certificates.
   Check **Preview**, save a draft or publish. The same seller verification
   setting applies to product, event and course publishing. Saving edits
   leaves the published course unchanged. Publishing an update creates
   a new edition for future enrollments. Current learners keep their edition.
   **Pause new enrollments** hides the listing while existing learners continue.
6. Share the published course URL. Open **Gradebook → Needs review** for
   learner questions and assignment submissions. Enter a score and feedback.
   Learners can resubmit after an unsuccessful grade.

## Learn and verify

Browse `/scholar`. Open a course and enroll with the name to appear on the
certificate. **Customer → My learning** at `/scholar/learning` shows progress,
courses and certificates. Use the course outline to switch activities.
Mark lessons complete, retry quizzes, submit assignments as text or files,
and ask the instructor questions. Notes and bookmarks are private.

All activities must be completed, including a passing score on every assessment.
When certificates are enabled, completion issues one shareable verification URL
and a downloadable PDF with a QR code. The public record includes the supplied
learner name, course, instructor, date and certificate ID. Anyone with the link
can view it. It confirms course completion. Learner names are self-reported.
The web record preserves Unicode names. The PDF uses standard Latin fonts.

## Administration and rollout

- Apply `supabase/migrations/20261227190000_scholar.sql` after the existing
  migrations, before deploying these routes. The six tables use the private
  `akiba` schema, row security and revoked public client privileges. SQLite
  initializes the shared tables automatically for local development.
- The active marketplace category controls course visibility. Older courses
  without a category remain in Scholar. The `AKIBA_STORES` setting limits
  UGX file delivery profiles. Configure `APP_URL` for the verification URL.
- Admins and vendor reviewers use **Admin → Scholar courses** at
  `/admin/courses`. Open a published course to inspect its material. Enter
  a reason to suspend or restore it. Holds block learning, public verification
  and new enrollment. The review log records the staff member, reason and time.
- Each course supports 40 sections and 200 activities in total. Videos are
  MP4 or WebM up to 100 MiB each. Use browser-compatible codecs. Covers are
  JPEG, PNG or WebP up to 10 MiB. Resources and assignment attachments
  support PDF, Office Open XML documents, images, MP3, ZIP and text, up to
  25 MiB each. Video playback supports byte ranges. There is no transcoding.
- Uploads use 1 MiB parts stored as base64, following AKIBA's database-backed
  file model. Budget roughly one third extra space before database overhead.
  Monitor database capacity, transfer, abandoned files and backups as courses grow.
  Retain files referenced by drafts, any published edition and submissions.
  Type checks do not provide malware scanning.
- Run `npm run build` then `npm test`. The Scholar tests exercise enrollment,
  access control, uploads, ranges, grading, privacy, purchases, refunds, holds,
  edition changes, verification and PDF generation with isolated test accounts.
