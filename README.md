# Course Enrollment Management System (FSD-23)

A full-stack application for students to enroll in courses and instructors to manage courses and view enrollments.

## Tech stack
- Frontend: React + Vite
- Backend: Node.js + Express
- Database: SQLite (persistent local database file)
- Authentication: JWT + bcrypt password hashing

## Requirements
- Node.js 18+
- npm

## Run locally

### 1. Start the backend
```bash
cd backend
npm install
```
Copy `.env.example` to `.env` and set a long random `JWT_SECRET`.

```bash
npm run dev
```
Backend runs at `http://localhost:5000`.

### 2. Start the frontend
Open a second terminal:
```bash
cd frontend
npm install
npm run dev
```
Open the Vite URL shown in the terminal (normally `http://localhost:5173`).

The SQLite database is created automatically at `backend/data/course_enrollment.db`. It persists between restarts.

## First use
1. Register an account and choose either **STUDENT** or **INSTRUCTOR**.
2. Log in.
3. An instructor can create courses with a start date.
4. A student can enroll only before the course start date.
5. The student can see enrollment status; the instructor can see enrolled students.

For a real production deployment, do not allow public users to self-select the INSTRUCTOR role. Replace this with an administrator-controlled instructor approval process, use HTTPS, set a secure JWT secret, and configure persistent database storage.

## Main API endpoints

All protected endpoints require:
`Authorization: Bearer <token>`

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Register |
| POST | `/api/auth/login` | Public | Login |
| GET | `/api/courses` | Logged-in users | List courses |
| POST | `/api/courses` | INSTRUCTOR | Create course |
| GET | `/api/courses/:id/students` | INSTRUCTOR (course owner) | List enrolled students |
| POST | `/api/enrollments` | STUDENT | Enroll in a course |
| GET | `/api/enrollments/my` | STUDENT | View own enrollments |

## Database tables
- `users`: id, name, email, password_hash, role, created_at
- `courses`: id, instructor_id, title, description, start_date, created_at
- `enrollments`: id, student_id, course_id, status, enrolled_at

Unique constraints prevent duplicate email accounts and duplicate course enrollments.

## Important business rule
The backend checks the course start date before inserting an enrollment. An enrollment is rejected when the current date is on or after the course start date. The check is performed by the API, not just by the frontend.

## Project structure
```text
course-enrollment-management-system/
├── backend/
│   ├── data/
│   ├── src/
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   ├── index.html
│   └── package.json
└── README.md
```
