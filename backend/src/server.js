import "dotenv/config";
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import db from "./db.js";
import { authenticate, allowRoles } from "./middleware.js";

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 24) {
  console.error("Set JWT_SECRET in backend/.env (at least 24 characters).");
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 5000;
app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:5173" }));
app.use(express.json());

const safeUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });
const createToken = (u) => jwt.sign(safeUser(u), process.env.JWT_SECRET, { expiresIn: "8h" });

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

app.post("/api/auth/register", async (req, res) => {
  try {
    const { name, email, password, role } = req.body || {};
    if (!name?.trim() || !email?.trim() || !password || !["STUDENT", "INSTRUCTOR"].includes(role)) {
      return res.status(400).json({ message: "Name, email, password, and a valid role are required." });
    }
    if (password.length < 8) return res.status(400).json({ message: "Password must contain at least 8 characters." });
    const passwordHash = await bcrypt.hash(password, 12);
    const result = db.prepare(
      "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)"
    ).run(name.trim(), email.trim().toLowerCase(), passwordHash, role);
    const user = db.prepare("SELECT id, name, email, role FROM users WHERE id = ?").get(result.lastInsertRowid);
    res.status(201).json({ token: createToken(user), user: safeUser(user) });
  } catch (error) {
    if (String(error).includes("UNIQUE constraint failed")) return res.status(409).json({ message: "An account with this email already exists." });
    console.error(error);
    res.status(500).json({ message: "Could not register account." });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ message: "Email and password are required." });
  const user = db.prepare("SELECT * FROM users WHERE email = ? COLLATE NOCASE").get(email.trim());
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ message: "Incorrect email or password." });
  }
  res.json({ token: createToken(user), user: safeUser(user) });
});

app.get("/api/courses", authenticate, (req, res) => {
  const courses = db.prepare(`
    SELECT c.id, c.title, c.description, c.start_date, c.created_at,
           u.name AS instructor_name,
           (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS enrolled_count,
           EXISTS(SELECT 1 FROM enrollments e WHERE e.course_id = c.id AND e.student_id = ?) AS is_enrolled
    FROM courses c JOIN users u ON u.id = c.instructor_id
    ORDER BY c.start_date ASC, c.id DESC
  `).all(req.user.id);
  res.json(courses);
});

app.post("/api/courses", authenticate, allowRoles("INSTRUCTOR"), (req, res) => {
  const { title, description = "", start_date } = req.body || {};
  if (!title?.trim() || !start_date || !/^\d{4}-\d{2}-\d{2}$/.test(start_date)) {
    return res.status(400).json({ message: "A course title and valid start date (YYYY-MM-DD) are required." });
  }
  const parsed = new Date(`${start_date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== start_date) {
    return res.status(400).json({ message: "Please provide a real calendar date." });
  }
  const result = db.prepare(
    "INSERT INTO courses (instructor_id, title, description, start_date) VALUES (?, ?, ?, ?)"
  ).run(req.user.id, title.trim(), String(description).trim(), start_date);
  res.status(201).json(db.prepare(`
    SELECT c.id, c.title, c.description, c.start_date, u.name AS instructor_name
    FROM courses c JOIN users u ON u.id = c.instructor_id WHERE c.id = ?
  `).get(result.lastInsertRowid));
});

app.get("/api/courses/:id/students", authenticate, allowRoles("INSTRUCTOR"), (req, res) => {
  const course = db.prepare("SELECT id FROM courses WHERE id = ? AND instructor_id = ?").get(req.params.id, req.user.id);
  if (!course) return res.status(404).json({ message: "Course not found or not owned by you." });
  const students = db.prepare(`
    SELECT u.id, u.name, u.email, e.status, e.enrolled_at
    FROM enrollments e JOIN users u ON u.id = e.student_id
    WHERE e.course_id = ? ORDER BY e.enrolled_at DESC
  `).all(req.params.id);
  res.json(students);
});

app.post("/api/enrollments", authenticate, allowRoles("STUDENT"), (req, res) => {
  const { course_id } = req.body || {};
  if (!Number.isInteger(Number(course_id))) return res.status(400).json({ message: "A valid course_id is required." });

  const enroll = db.transaction(() => {
    const course = db.prepare("SELECT id, start_date FROM courses WHERE id = ?").get(Number(course_id));
    if (!course) return { error: "Course not found.", code: 404 };

    // Compare calendar dates in UTC. Enrollment is closed on the start date itself.
    const today = new Date().toISOString().slice(0, 10);
    if (today >= course.start_date) return { error: "Enrollment is closed. The course start date has arrived or passed.", code: 400 };

    try {
      const result = db.prepare(
        "INSERT INTO enrollments (student_id, course_id) VALUES (?, ?)"
      ).run(req.user.id, course.id);
      return { id: result.lastInsertRowid };
    } catch (error) {
      if (String(error).includes("UNIQUE constraint failed")) return { error: "You are already enrolled in this course.", code: 409 };
      throw error;
    }
  });

  try {
    const result = enroll();
    if (result.error) return res.status(result.code).json({ message: result.error });
    res.status(201).json({ message: "Enrollment successful.", enrollment_id: result.id });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Could not complete enrollment." });
  }
});

app.get("/api/enrollments/my", authenticate, allowRoles("STUDENT"), (req, res) => {
  const rows = db.prepare(`
    SELECT e.id AS enrollment_id, e.status, e.enrolled_at,
           c.id AS course_id, c.title, c.description, c.start_date,
           u.name AS instructor_name
    FROM enrollments e
    JOIN courses c ON c.id = e.course_id
    JOIN users u ON u.id = c.instructor_id
    WHERE e.student_id = ?
    ORDER BY e.enrolled_at DESC
  `).all(req.user.id);
  res.json(rows);
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ message: "Unexpected server error." });
});

app.listen(PORT, () => console.log(`Backend running at http://localhost:${PORT}`));
