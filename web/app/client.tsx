"use client";
import { Studio, Recovery, SharePage } from "./studio";
import "./studio.css";
import { Landing, Mark } from "./public";
import { useState, useEffect, useRef, useCallback } from "react";
import type { FormEvent, DragEvent, ChangeEvent } from "react";

type User = { id: string; name: string; email: string; role: string };
type Session = { token: string; user: User };
const sampleText = `NORTHSTAR STUDIO — EMPLOYEE HANDBOOK
Version 1.2 — Sample document (fictional)
Annual leave
Full-time employees receive 25 paid vacation days per year. Vacation requests must be submitted at least 14 calendar days before the first day of leave.
Remote work
Employees may work remotely up to three days per week with manager approval. Core collaboration hours are 10:00 to 15:00 Central European Time.
Expense reimbursement
Business expenses must be submitted within 30 days with an itemized receipt. The daily meal allowance is EUR 35.
Information security
Use multi-factor authentication for company accounts. Report suspected security incidents to the IT team immediately. Confidential client files must be stored only in approved company systems.
Professional development
Each employee has an annual learning budget of EUR 600 for relevant books, courses and certification fees.`;
async function request<T>(
  path: string,
  token?: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (token) headers.set("Authorization", "Bearer " + token);
  if (options.body && !(options.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  const r = await fetch("/api/" + path, { ...options, headers });
  if (!r.ok) {
    let message =
      r.status === 401
        ? "Your session expired. Please sign in again."
        : r.status === 429
          ? "Too many requests. Please try again in a minute."
          : "Something went wrong.";
    try {
      const data = await r.json();
      message = data.error || data.detail || message;
    } catch {}
    throw new Error(typeof message === "string" ? message : "Invalid request.");
  }
  return (r.status === 204 ? undefined : await r.json()) as T;
}
function Brand() {
  return (
    <div className="brand">
      <span className="brand-symbol">
        <i />
        <i />
        <i />
      </span>
      <span>
        documind<span className="brand-dot">.</span>
      </span>
    </div>
  );
}

type Identity = {
  initialize: (o: {
    client_id: string;
    callback: (r: { credential: string }) => void;
  }) => void;
  renderButton: (
    el: HTMLElement,
    opts: Record<string, string | number>,
  ) => void;
};
function GoogleButton({
  id,
  submit,
}: {
  id: string;
  submit: (token: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const callback = useRef(submit);
  useEffect(() => {
    callback.current = submit;
  }, [submit]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!id) return;
    const show = () => {
      const api = (
        window as Window & { google?: { accounts: { id: Identity } } }
      ).google?.accounts.id;
      if (!api || !ref.current) return;
      api.initialize({
        client_id: id,
        callback: (r) => {
          if (ref.current) callback.current(r.credential);
        },
      });
      ref.current.replaceChildren();
      api.renderButton(ref.current, {
        theme: "outline",
        size: "large",
        text: "continue_with",
        width: Math.min(398, ref.current.clientWidth),
      });
    };
    const script =
      document.querySelector<HTMLScriptElement>("#google-login") ||
      document.createElement("script");
    const fail = () => setFailed(true);
    script.addEventListener("load", show);
    script.addEventListener("error", fail);
    if (!script.id) {
      script.id = "google-login";
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      document.head.appendChild(script);
    } else show();
    return () => {
      script.removeEventListener("load", show);
      script.removeEventListener("error", fail);
    };
  }, [id]);
  return id ? (
    <div className="google-login" ref={ref}>
      {failed ? "Google sign-in is unavailable." : null}
    </div>
  ) : null;
}

export default function Client({ entry }: { entry: string }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">(
      entry === "register" ? "register" : "login",
    ),
    [email, setEmail] = useState(""),
    [name, setName] = useState(""),
    [password, setPassword] = useState("");

  const [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  const [shared, setShared] = useState("");
  const [recover, setRecover] = useState(false);
  const token = session?.token;
  useEffect(() => {
    try {
      const id = new URLSearchParams(location.search).get("share");
      if (id) {
        setShared(id);
        return;
      }
      const cached = sessionStorage.getItem("documind-session");
      if (cached) setSession(JSON.parse(cached));
    } catch {}
  }, []);
  function signout() {
    sessionStorage.removeItem("documind-session");
    setSession(null);
    if (entry !== "home") location.replace("/login");
    resetAuth();
  }
  const [googleId, setGoogleId] = useState("");
  const [challenge, setChallenge] = useState("");
  const [credential, setCredential] = useState("");
  const [link, setLink] = useState(false);
  const [code, setCode] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    setDark(localStorage.getItem("dmTheme") === "dark");
  }, []);
  useEffect(() => {
    if (entry !== "home" || session)
      document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  useEffect(() => {
    if (
      entry !== "home" &&
      !token &&
      !new URLSearchParams(location.search).has("share")
    )
      request<{ googleId?: string }>("auth/options")
        .then((x) => setGoogleId(x.googleId || ""))
        .catch(() => {});
  }, [token, session?.user.role]);
  useEffect(() => {
    if (!cooldown) return;
    const id = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);
  function resetAuth() {
    setCredential("");
    setLink(false);
    setEmail("");
    setPassword("");
    setChallenge("");
    setCode("");
    setError("");
  }
  async function authenticate(
    e?: FormEvent,
    demo = false,
    googleToken = "",
    resend = false,
  ) {
    e?.preventDefault();
    if (busy) return;
    setBusy("auth");
    setError("");
    try {
      const verify = challenge && !resend;
      const path = demo
        ? "demo"
        : verify
          ? "verify"
          : googleToken || credential
            ? "google"
            : authMode;
      const data = verify
        ? { challenge, code }
        : path === "google"
          ? {
              credential: googleToken || credential,
              password: link ? password : undefined,
            }
          : { email, name, password };
      const result = await request<
        | Session
        | { challenge: string; email: string }
        | { linkRequired: true; email: string }
      >("auth/" + path, undefined, {
        method: "POST",
        body: demo ? undefined : JSON.stringify(data),
      });
      if ("linkRequired" in result) {
        setCredential(googleToken || credential);
        setEmail(result.email);
        setPassword("");
        setLink(true);
        return;
      }
      if ("challenge" in result) {
        setCredential(googleToken || credential);
        setEmail(result.email);
        setChallenge(result.challenge);
        setCode("");
        setCooldown(60);
        return;
      }
      sessionStorage.setItem("documind-session", JSON.stringify(result));
      if (entry === "home") {
        location.replace("/");
        return;
      }
      setSession(result);
      if (entry !== "admin" && location.pathname !== "/")
        window.history.replaceState(null, "", "/");
      resetAuth();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  const themeButton = (
    <button
      type="button"
      className="theme-button"
      aria-label="Toggle dark mode"
      onClick={() => {
        localStorage.setItem("dmTheme", dark ? "light" : "dark");
        setDark(!dark);
      }}
    >
      {dark ? "☀" : "☾"}
    </button>
  );

  if (shared) return <SharePage id={shared} />;
  if (recover) return <Recovery back={() => setRecover(false)} />;
  if (!session && entry === "home")
    return (
      <Landing
        demo={() => authenticate(undefined, true)}
        busy={!!busy}
        error={error}
      />
    );
  if (!session)
    return (
      <main className="auth-shell">
        <section className="auth-visual">
          <a href="/" className="back41">
            <Mark />
          </a>
          <div className="auth-hero">
            <div className="auth-pre">YOUR WORKSPACE</div>
            <h1>
              {authMode === "login"
                ? "Pick up where you left off."
                : "Make your first document useful."}
            </h1>
            <p>Keep your reading, questions and study sets together.</p>
            <div className="paperAuth">
              <small>FIELD NOTES　 /　 04</small>
              <h2>How do glaciers move?</h2>
              <p>
                Gravity pulls ice downhill. The ice slowly deforms and can also
                slide over its bed.
              </p>
              <span>Alpine field guide　 ·　 p. 12</span>
            </div>
          </div>
          <footer>DocuMind AI　 /　 Document workspace</footer>
        </section>
        <section className="auth-panel">
          <div className="theme-login">{themeButton}</div>
          <div className="auth-form">
            <div className="auth-mobile">
              <a href="/" className="back41">
                <Mark />
              </a>
            </div>{" "}
            {challenge || link ? (
              <>
                <h2>{challenge ? "Check your inbox" : "Link your account"}</h2>
                <p>
                  {challenge
                    ? "Enter the six-digit code sent to " +
                      email +
                      ". It expires in 10 minutes."
                    : "Enter your existing DocuMind password to link " +
                      email +
                      " to Google."}
                </p>
                {error && (
                  <div role="alert" className="error">
                    {error}
                  </div>
                )}
                <form onSubmit={(e) => authenticate(e)}>
                  {challenge ? (
                    <label>
                      Verification code
                      <input
                        autoFocus
                        autoComplete="one-time-code"
                        inputMode="numeric"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        required
                        value={code}
                        onChange={(e) =>
                          setCode(e.target.value.replace(/\D/g, ""))
                        }
                      />
                    </label>
                  ) : (
                    <label>
                      DocuMind password
                      <input
                        type="password"
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                    </label>
                  )}
                  <button className="primary wide" disabled={!!busy}>
                    {busy
                      ? "Please wait…"
                      : challenge
                        ? "Verify email"
                        : "Link and sign in"}
                  </button>
                  {challenge && (
                    <button
                      className="text-btn"
                      type="button"
                      disabled={!!busy || cooldown > 0}
                      onClick={() => authenticate(undefined, false, "", true)}
                    >
                      {cooldown
                        ? "Resend in " + cooldown + "s"
                        : "Send new code"}
                    </button>
                  )}
                  <button
                    className="secondary"
                    type="button"
                    disabled={!!busy}
                    onClick={resetAuth}
                  >
                    Back
                  </button>
                </form>
              </>
            ) : (
              <>
                <h2>
                  {authMode === "login"
                    ? "Welcome back"
                    : "Create your workspace"}
                </h2>
                <p>
                  {authMode === "login"
                    ? "Sign in to search your documents and ask AI questions."
                    : "Start organizing and exploring your documents."}
                </p>
                {error && (
                  <div role="alert" className="error">
                    {error}
                  </div>
                )}
                <form onSubmit={(e) => authenticate(e)}>
                  {authMode === "register" && (
                    <label>
                      Name
                      <input
                        required
                        minLength={2}
                        maxLength={100}
                        value={name}
                        autoComplete="name"
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your name"
                      />
                    </label>
                  )}
                  <label>
                    Email
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      required
                      placeholder="you@example.com"
                    />
                  </label>
                  <label>
                    Password
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete={
                        authMode === "login"
                          ? "current-password"
                          : "new-password"
                      }
                      minLength={authMode === "register" ? 10 : undefined}
                      maxLength={128}
                      required
                      placeholder="Enter your password"
                    />
                  </label>
                  <button className="primary wide" disabled={!!busy}>
                    {busy
                      ? "Please wait…"
                      : authMode === "login"
                        ? "Sign in"
                        : "Create account"}
                  </button>
                </form>
                {authMode === "login" && (
                  <button
                    className="text-btn"
                    style={{ marginTop: 12 }}
                    onClick={() => setRecover(true)}
                  >
                    Forgot password?
                  </button>
                )}
                <div className="auth-or">or</div>
                <GoogleButton
                  id={googleId}
                  submit={(g) => authenticate(undefined, false, g)}
                />
                <button
                  className="secondary wide"
                  disabled={!!busy}
                  onClick={() => authenticate(undefined, true)}
                >
                  Try an isolated demo <span>↗</span>
                </button>
                <p className="auth-toggle">
                  {authMode === "login"
                    ? "New to DocuMind?"
                    : "Already have an account?"}{" "}
                  <button
                    className="text-btn"
                    onClick={() => {
                      setAuthMode(authMode === "login" ? "register" : "login");
                      setPassword("");
                      setError("");
                    }}
                  >
                    {authMode === "login" ? "Create an account" : "Sign in"}
                  </button>
                </p>
              </>
            )}
            <div className="legal41">
              <a href="/">Home</a> · <a href="/terms">Terms</a> ·{" "}
              <a href="/privacy">Privacy</a> · <a href="/contact">Help</a>
            </div>
          </div>
        </section>
      </main>
    );

  return (
    <Studio
      key={session.user.id}
      token={session.token}
      signout={signout}
      theme={themeButton}
      sample={sampleText}
    />
  );
}
