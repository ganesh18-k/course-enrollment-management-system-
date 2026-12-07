import { useEffect, useState } from "react";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

async function request(path, options = {}, token) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Request failed.");
  return data;
}

export default function App() {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem("cem_session")); } catch { return null; }
  });
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "STUDENT" });
  const [courses, setCourses] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [students, setStudents] = useState({});
  const [courseForm, setCourseForm] = useState({ title: "", description: "", start_date: "" });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const user = session?.user;
  const token = session?.token;

  function updateForm(key, value) { setForm(old => ({ ...old, [key]: value })); }
  function notify(text, isError = false) { setMessage(isError ? "" : text); setError(isError ? text : ""); }

  async function refresh() {
    if (!token) return;
    try {
      const c = await request("/courses", {}, token);
      setCourses(c);
      if (user?.role === "STUDENT") setEnrollments(await request("/enrollments/my", {}, token));
    } catch (e) { notify(e.message, true); }
  }

  useEffect(() => { if (token) refresh(); }, [token]);

  async function authenticate(e) {
    e.preventDefault(); setLoading(true); notify("");
    try {
      const data = await request(`/auth/${mode === "login" ? "login" : "register"}`, {
        method: "POST", body: JSON.stringify(form)
      });
      localStorage.setItem("cem_session", JSON.stringify(data));
      setSession(data);
      notify(`Welcome, ${data.user.name}.`);
    } catch (e) { notify(e.message, true); }
    finally { setLoading(false); }
  }

  function logout() {
    localStorage.removeItem("cem_session"); setSession(null);
    setCourses([]); setEnrollments([]); setStudents({}); notify("You have logged out.");
  }

  async function createCourse(e) {
    e.preventDefault(); notify(""); setLoading(true);
    try {
      await request("/courses", { method: "POST", body: JSON.stringify(courseForm) }, token);
      setCourseForm({ title: "", description: "", start_date: "" });
      notify("Course created successfully."); await refresh();
    } catch (e) { notify(e.message, true); }
    finally { setLoading(false); }
  }

  async function enroll(courseId) {
    notify(""); setLoading(true);
    try {
      const data = await request("/enrollments", { method: "POST", body: JSON.stringify({ course_id: courseId }) }, token);
      notify(data.message); await refresh();
    } catch (e) { notify(e.message, true); }
    finally { setLoading(false); }
  }

  async function showStudents(courseId) {
    notify("");
    try {
      const data = await request(`/courses/${courseId}/students`, {}, token);
      setStudents(old => ({ ...old, [courseId]: data }));
    } catch (e) { notify(e.message, true); }
  }

  if (!session) return (
    <main className="auth-shell">
      <section className="auth-card">
        <div className="brand-mark">CE</div>
        <p className="eyebrow">LEARNING PORTAL</p>
        <h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
        <p className="muted">Course Enrollment Management System</p>
        <form onSubmit={authenticate} className="form">
          {mode === "register" && <label>Full name<input required value={form.name} onChange={e => updateForm("name", e.target.value)} placeholder="Your name" /></label>}
          <label>Email address<input type="email" required value={form.email} onChange={e => updateForm("email", e.target.value)} placeholder="you@example.com" /></label>
          <label>Password<input type="password" minLength="8" required value={form.password} onChange={e => updateForm("password", e.target.value)} placeholder="At least 8 characters" /></label>
          {mode === "register" && <label>Register as<select value={form.role} onChange={e => updateForm("role", e.target.value)}><option value="STUDENT">Student</option><option value="INSTRUCTOR">Instructor</option></select></label>}
          <button disabled={loading}>{loading ? "Please wait..." : mode === "login" ? "Log in" : "Create account"}</button>
        </form>
        {error && <p className="alert error">{error}</p>}
        <p className="switch">{mode === "login" ? "New here?" : "Already registered?"} <button className="link" onClick={() => { setMode(mode === "login" ? "register" : "login"); notify(""); }}> {mode === "login" ? "Create an account" : "Log in"}</button></p>
        <p className="tiny">Assignment demo · FSD-23</p>
      </section>
    </main>
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand"><div className="brand-mark small">CE</div><div><strong>CourseHub</strong><span>Enrollment portal</span></div></div>
        <div className="user-area"><div className="user-meta"><strong>{user.name}</strong><span>{user.role}</span></div><button className="secondary" onClick={logout}>Log out</button></div>
      </header>
      <main className="content">
        <div className="page-heading"><div><p className="eyebrow">DASHBOARD</p><h1>{user.role === "STUDENT" ? "Explore your courses" : "Instructor workspace"}</h1><p className="muted">{user.role === "STUDENT" ? "Browse available learning opportunities and track your enrollments." : "Publish courses and keep track of your enrolled students."}</p></div><span className="role-pill">{user.role}</span></div>
        {message && <p className="alert success">{message}</p>}
        {error && <p className="alert error">{error}</p>}

        {user.role === "INSTRUCTOR" && <section className="panel create-panel">
          <div><p className="eyebrow">NEW COURSE</p><h2>Create a course</h2><p className="muted">Set the course start date. Students cannot enroll on or after that date.</p></div>
          <form onSubmit={createCourse} className="course-form">
            <label>Course title<input required value={courseForm.title} onChange={e => setCourseForm({ ...courseForm, title: e.target.value })} placeholder="e.g. Full Stack Development" /></label>
            <label>Description<textarea rows="2" value={courseForm.description} onChange={e => setCourseForm({ ...courseForm, description: e.target.value })} placeholder="What will students learn?" /></label>
            <label>Start date<input type="date" required value={courseForm.start_date} onChange={e => setCourseForm({ ...courseForm, start_date: e.target.value })} /></label>
            <button disabled={loading}>Create course</button>
          </form>
        </section>}

        {user.role === "STUDENT" && <section className="stats-row"><div className="stat-card"><span>MY ENROLLMENTS</span><strong>{enrollments.length}</strong></div><div className="stat-card"><span>AVAILABLE COURSES</span><strong>{courses.filter(c => !c.is_enrolled && new Date(`${c.start_date}T00:00:00`) > new Date(new Date().toDateString())).length}</strong></div></section>}

        <section className="section-head"><div><p className="eyebrow">{user.role === "STUDENT" ? "CATALOGUE" : "YOUR CATALOGUE"}</p><h2>{user.role === "STUDENT" ? "Available courses" : "Courses you manage"}</h2></div><button className="secondary" onClick={refresh}>Refresh</button></section>
        <div className="course-grid">
          {courses.length === 0 && <div className="empty">No courses yet. {user.role === "INSTRUCTOR" ? "Create your first course above." : "Check back soon."}</div>}
          {courses.map(course => {
            const enrolled = Boolean(course.is_enrolled);
            const closed = new Date(`${course.start_date}T00:00:00`) <= new Date(new Date().toDateString());
            return <article className="course-card" key={course.id}>
              <div className="course-art"><span>COURSE</span><strong>{course.title.slice(0, 1).toUpperCase()}</strong></div>
              <div className="course-body">
                <div className="course-top"><span className="tag">{course.start_date}</span>{user.role === "STUDENT" && enrolled && <span className="status">ENROLLED</span>}</div>
                <h3>{course.title}</h3><p className="description">{course.description || "No course description provided."}</p>
                <div className="course-info"><span>Instructor: {course.instructor_name}</span><span>{course.enrolled_count} enrolled</span></div>
                {user.role === "STUDENT" && <button className={enrolled || closed ? "secondary full" : "full"} disabled={enrolled || closed || loading} onClick={() => enroll(course.id)}>{enrolled ? "Already enrolled" : closed ? "Enrollment closed" : "Enroll now"}</button>}
                {user.role === "INSTRUCTOR" && <button className="secondary full" onClick={() => showStudents(course.id)}>View enrolled students</button>}
                {user.role === "INSTRUCTOR" && students[course.id] && <div className="student-list"><strong>Enrolled students ({students[course.id].length})</strong>{students[course.id].length === 0 ? <p className="muted">No students enrolled yet.</p> : students[course.id].map(s => <p key={s.id}>{s.name} <small>{s.email}</small></p>)}</div>}
              </div>
            </article>;
          })}
        </div>

        {user.role === "STUDENT" && <><section className="section-head enrolled-head"><div><p className="eyebrow">LEARNING</p><h2>My enrolled courses</h2></div></section>
          <div className="panel table-panel">
            {enrollments.length === 0 ? <p className="muted">You have not enrolled in any courses yet.</p> : <div className="table-wrap"><table><thead><tr><th>Course</th><th>Instructor</th><th>Start date</th><th>Status</th></tr></thead><tbody>{enrollments.map(e => <tr key={e.enrollment_id}><td>{e.title}</td><td>{e.instructor_name}</td><td>{e.start_date}</td><td><span className="status">{e.status}</span></td></tr>)}</tbody></table></div>}
          </div>
        </>}
      </main>
      <footer>CourseHub · FSD-23 Course Enrollment Management System</footer>
    </div>
  );
}
