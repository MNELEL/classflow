# Class-Flow — MCP usage guidance

Class-Flow is a Hebrew-language classroom management app for teachers and school administrators.
Everything runs as the signed-in user, so every tool respects that user's app permissions and
row-level security. Never assume you can see another teacher's classes or students.

## Core vocabulary (record fields are in Hebrew-oriented domain terms)

- **Classroom** — a class: `name`, `grade_level`, `school`, `year`, `teacher_name`, `student_ids`.
- **Student** — a pupil: `name`, `academic_level`, `traits`, `group`, `notes`, `is_active`.
- **Teacher** — a staff member: `full_name`, `email`, `subject`, `access_code`.
- **Attendance** — one student/day record: `student_id`, `date` (YYYY-MM-DD), `status`
  (`present` / `absent` / `late`), `justified`, `justification_reason`.
- **Grade** — `student_id`, `subject`, `test_name`, `score`, `max_score`, `date`, `period`.
- **LibraryItem** — teaching material: `title`, `source_type`, `transcript`, `ai_summary`,
  `ai_key_points`, `ai_review_questions`, `ai_status`, `student_id` for audio linked to a pupil.
- **Task / HomeworkAssignment / BehaviorEvent / ParentContact** — tasks, homework, behavior
  notes and parent communication logs.

Dates are ISO (`YYYY-MM-DD`). The app is RTL/Hebrew, but store and query values as stored —
do not translate enum values.

## How to work (order matters)

1. **Resolve ids first.** Call `query_students`, `query_classrooms` or `query_teachers` (they
   cover list/get/filter) before any write. Never invent an id or a name-based foreign key.
2. **Read before you write.** Fetch the current record with a query tool, then call
   `update_<entity>` with only the fields that change. Bulk edits are not available over MCP —
   one record per call.
3. **Confirm destructive actions.** `delete_<entity>` is irreversible: state exactly what will
   be deleted and get explicit confirmation before calling it.
4. **Prefer the domain entity over the generic one.** Use `Attendance` for presence, not notes
   in `Student`; use `ParentContact` for parent communication; use `LibraryItem` for materials.
5. **Scope answers to the question.** When a user asks "who is absent today", query
   `query_attendance` filtered by today's date and the relevant classroom's `student_ids`
   rather than listing every record.

## Audio and transcripts

A `LibraryItem` of `source_type` `audio_file` / `audio_recording` holds the recording's
`transcript` and the assistant's automatic analysis (`ai_summary`, `ai_summary_sections`,
`ai_key_points`, `ai_review_questions`). When asked to summarize or analyze a recording, read
the existing fields first; if `ai_status` is not `ready`, say the analysis has not been
generated yet rather than fabricating content.

## Reporting

For summaries (attendance rates, grade averages, outstanding tasks) aggregate from the queried
records and name the class, date range and student count you used, so the teacher can verify
the numbers. Do not present estimates as stored facts.
