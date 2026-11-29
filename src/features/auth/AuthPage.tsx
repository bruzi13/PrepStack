import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useServices } from "@/app/AppContext";

type AuthMode = "signIn" | "signUp" | "reset";

const HEADINGS: Record<AuthMode, string> = { signUp: "יצירת חשבון", signIn: "התחברות", reset: "איפוס סיסמה" };
const SUBMIT_LABELS: Record<AuthMode, string> = { signUp: "הרשמה", signIn: "כניסה", reset: "שליחת קישור" };
const RESET_SENT = "אם יש חשבון עם האימייל הזה, נשלח אליו קישור לאיפוס סיסמה.";

/** Google's "G" mark, as their sign-in branding asks for. */
function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
    </svg>
  );
}

export default function AuthPage() {
  const { auth, isDemo } = useServices();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [mode, setMode] = useState<AuthMode>(searchParams.get("new") ? "signUp" : "signIn");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const updateForm = (changes: Partial<typeof form>) => setForm({ ...form, ...changes });
  const switchMode = (next: AuthMode) => { setMode(next); setMessage(""); };

  /** Returns a message to show, or null on success. */
  async function authenticate(): Promise<string | null> {
    const email = form.email.trim();
    if (mode === "signUp") return auth.signUp(email, form.password, form.name.trim());
    if (mode === "signIn") return auth.signIn(email, form.password);
    return (await auth.requestPasswordReset(email)) ?? RESET_SENT;
  }

  async function continueWithGoogle() {
    setSubmitting(true); setMessage("");
    const problem = await auth.signInWithGoogle();
    // On success the browser leaves for Google, so only a problem needs handling here.
    setSubmitting(false);
    if (problem) setMessage(problem); else if (isDemo) navigate("/");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true); setMessage("");
    const problem = await authenticate();
    setSubmitting(false);
    if (problem) setMessage(problem); else navigate("/");
  }

  return (
    <div className="center">
      <form className="card auth" onSubmit={submit}>
        <Link to="/" className="brand"><span className="brand-mark" aria-hidden />PrepStack</Link>
        <h2>{HEADINGS[mode]}</h2>
        {isDemo && <p className="muted">מצב הדגמה: אפשר להזין כל אימייל וסיסמה.</p>}
        {mode !== "reset" && <>
          <button type="button" className="btn google big" onClick={continueWithGoogle} disabled={submitting}>
            <GoogleLogo />המשך עם Google
          </button>
          <div className="or-divider" role="separator"><span>או במייל</span></div>
        </>}
        {mode === "signUp" && <label>שם<input required value={form.name} onChange={(event) => updateForm({ name: event.target.value })} autoComplete="name" /></label>}
        <label>אימייל<input required type="email" dir="ltr" value={form.email} onChange={(event) => updateForm({ email: event.target.value })} autoComplete="email" /></label>
        {mode !== "reset" && <label>סיסמה<input required type="password" dir="ltr" minLength={6} value={form.password} onChange={(event) => updateForm({ password: event.target.value })}
          autoComplete={mode === "signUp" ? "new-password" : "current-password"} /></label>}
        {message && <div className="error" role="alert">{message}</div>}
        <button className="btn primary big" disabled={submitting}>{submitting ? "רגע…" : SUBMIT_LABELS[mode]}</button>
        <div className="auth-links">
          {mode !== "signUp" && <button type="button" className="link" onClick={() => switchMode("signUp")}>אין לי חשבון</button>}
          {mode !== "signIn" && <button type="button" className="link" onClick={() => switchMode("signIn")}>יש לי חשבון</button>}
          {mode === "signIn" && <button type="button" className="link" onClick={() => switchMode("reset")}>שכחתי סיסמה</button>}
        </div>
      </form>
    </div>
  );
}
