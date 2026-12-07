# Tables and Relations (the project's ER diagram)

The **Course Enrollment Management System** stores its data in **3 tables** in a local SQLite database named `course_enrollment.db`. This page describes each table, its fields, the foreign-key references, and how students and courses are connected. It is the relational-database version of a collections diagram.

| Table | Created in | What it holds |
|---|---|---|
| `users` | `backend/src/db.js` | Student and instructor accounts, login email, password hash and role |
| `courses` | `backend/src/db.js` | Courses created by instructors, including title, description and start date |
| `enrollments` | `backend/src/db.js` | The link between a student and a course, with enrollment status and time |

The database file is created at `backend/data/course_enrollment.db`. SQLite foreign-key enforcement is enabled by `db.pragma("foreign_keys = ON")`.

## Why each table exists

Each table answers a separate question the application must answer.

| Table | Why it exists (its job) | Without it | Written when | Read when |
|---|---|---|---|---|
| `users` | Knows **who** can log in and whether the account is a `STUDENT` or `INSTRUCTOR`. It stores a bcrypt password hash. | No registration, login, role checks, instructor ownership or student identity. | registration | login; course listing; course creation; enrollment; enrolled-student listing |
| `courses` | Stores **what can be enrolled in** and which instructor owns each course. | There is no course catalogue and no course start date to validate. | an instructor creates a course | course catalogue; course detail/listing; enrollment validation; instructor's student list |
| `enrollments` | Records **which student joined which course**, including status and enrollment time. | The application cannot show a student's enrollments or list students in a course. | a student successfully enrolls | student's enrollment page; instructor's enrolled-student list; course enrollment count |

`enrollments` is a separate table because the student-to-course relationship is many-to-many and the relationship itself has data (`status` and `enrolled_at`).

---

## The diagram

**How to read it**

- A **box** is a SQLite table.
- `PK` means primary key; `FK` means foreign key; `UK` means unique constraint.
- A **dashed line** represents a foreign-key reference between tables.
- `1:M` means one-to-many; `M:M` means many-to-many.
- `ON DELETE CASCADE` means deleting a referenced user or course also deletes the related course or enrollment rows, as defined in the schema.

![Course Enrollment Management System tables and relations](collections-diagram.svg)

The picture above is [collections-diagram.svg](collections-diagram.svg), stored next to this Markdown page. Open the SVG in a browser or image viewer and zoom in to read the field names.

<details>
<summary><b>Edit the diagram</b> (Mermaid source)</summary>

The following Mermaid ER diagram is an editable text version. GitHub and VS Code with a Mermaid preview extension can render it.

```mermaid
erDiagram
    USERS {
        INTEGER id PK
        TEXT name
        TEXT email UK
        TEXT password_hash
        TEXT role "STUDENT or INSTRUCTOR"
        TEXT created_at
    }

    COURSES {
        INTEGER id PK
        INTEGER instructor_id FK
        TEXT title
        TEXT description
        TEXT start_date
        TEXT created_at
    }

    ENROLLMENTS {
        INTEGER id PK
        INTEGER student_id FK
        INTEGER course_id FK
        TEXT status
        TEXT enrolled_at
    }

    USERS ||--o{ COURSES : "instructor creates"
    USERS ||--o{ ENROLLMENTS : "student enrolls"
    COURSES ||--o{ ENROLLMENTS : "course has enrollments"
```

</details>

---

## Every relation, one row each

| # | Relation | Type | Field | Kind | Meaning |
|---|---|---|---|---|---|
| 1 | users → courses (instructor) | **1:M** | `courses.instructor_id` | Foreign key | Each course has exactly one instructor; an instructor can create zero or many courses. |
| 2 | users → enrollments (student) | **1:M** | `enrollments.student_id` | Foreign key | Each enrollment belongs to exactly one student; a student can have zero or many enrollments. |
| 3 | courses → enrollments | **1:M** | `enrollments.course_id` | Foreign key | Each enrollment belongs to exactly one course; a course can have zero or many enrollments. |
| 4 | students ↔ courses | **M:M** | Through `enrollments.student_id` and `enrollments.course_id` | Junction table | A student can enroll in many courses and a course can have many students. |

## 1:1, 1:M and M:M in this project

| Type | Meaning | Example here | How SQLite stores it |
|---|---|---|---|
| **1:1** | One A has at most one B, and one B belongs to one A. | No separate 1:1 table relationship is defined in the current schema. | Not used as a separate relationship. |
| **1:M** | One A has many B; each B belongs to one A. | One instructor creates many courses. | A foreign key is stored on the many-side table (`courses.instructor_id`). |
| **1:M** | One A has many B; each B belongs to one A. | One student has many enrollment records. | `enrollments.student_id` references `users.id`. |
| **M:M** | Many A records can relate to many B records. | Students and courses. | A junction table (`enrollments`) stores one row for each student-course pairing. |

**Why students ↔ courses is M:M:** one student can enroll in several courses, while each course can have several enrolled students. `enrollments` resolves this into two 1:M relationships and stores information about the enrollment itself.

---

## Embed or reference: why each choice

This project uses a relational database, so it does not embed nested documents like a MongoDB design. It uses foreign keys instead.

| Data | Choice | Why |
|---|---|---|
| Course's instructor | **Foreign key** (`courses.instructor_id`) | The course refers to the account that created it; instructor details remain in `users`. |
| Enrollment's student | **Foreign key** (`enrollments.student_id`) | The enrollment refers to the student account without duplicating user details. |
| Enrollment's course | **Foreign key** (`enrollments.course_id`) | The enrollment refers to the course without duplicating course details. |
| Enrollment status and time | **Columns in `enrollments`** | These values describe the relationship between one student and one course. |

## Important constraints and business rules

- `users.email` is `UNIQUE` and uses `COLLATE NOCASE`, so duplicate email addresses are rejected without case sensitivity.
- `users.role` is restricted by a `CHECK` constraint to `STUDENT` or `INSTRUCTOR`.
- `courses.instructor_id` references `users.id` with `ON DELETE CASCADE`.
- `enrollments.student_id` and `enrollments.course_id` are foreign keys with `ON DELETE CASCADE`.
- `UNIQUE(student_id, course_id)` prevents the same student enrolling in the same course twice.
- Enrollment is accepted only **before** the course start date. The backend compares today's UTC date with `courses.start_date` and rejects enrollment when today is on or after that date.
- Only an authenticated `INSTRUCTOR` can create courses and view students for a course they own. Only an authenticated `STUDENT` can enroll and view their own enrollments.
- Passwords are hashed with bcrypt. The password hash is not returned in the safe user response.

## Check the relations yourself

The following SQL queries can be run against `backend/data/course_enrollment.db` using a SQLite client.

**Show each course with its instructor:**

```sql
SELECT c.id, c.title, u.name AS instructor_name, u.email
FROM courses AS c
JOIN users AS u ON u.id = c.instructor_id
ORDER BY c.id;
```

**Show each student and the courses they enrolled in:**

```sql
SELECT u.name AS student_name, c.title AS course_title,
       e.status, e.enrolled_at
FROM enrollments AS e
JOIN users AS u ON u.id = e.student_id
JOIN courses AS c ON c.id = e.course_id
ORDER BY e.enrolled_at DESC;
```

**Count enrollments per course (including courses with zero enrollments):**

```sql
SELECT c.id, c.title, COUNT(e.id) AS enrolled_count
FROM courses AS c
LEFT JOIN enrollments AS e ON e.course_id = c.id
GROUP BY c.id, c.title
ORDER BY c.id;
```

**Check for broken foreign-key references:**

```sql
PRAGMA foreign_key_check;
```

A healthy database should return no rows from `PRAGMA foreign_key_check`.

---

## Implementation files

| File | Responsibility |
|---|---|
| `backend/src/db.js` | Creates the SQLite database, enables foreign keys and defines all three tables and constraints. |
| `backend/src/server.js` | Registration, login, course creation/listing, enrollment and enrollment queries. |
| `backend/src/middleware.js` | JWT authentication and role-based authorization. |
| `backend/.env.example` | Environment variable template, including the JWT secret setting. |

**Scope note:** This page describes the schema and behavior present in the supplied project files. It does not add MongoDB collections or tables that are not implemented in the current application.
'''
open(os.path.join(WORK,'docs','collections-diagram.md'),'w',encoding='utf-8').write(MD)
