"use client";
import { useState, useEffect, type ReactNode } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  BookOpen,
  MessagesSquare,
  Layers,
  Sun,
  Moon,
  Menu,
  X,
  FileText,
  Check,
  ChevronDown,
  Sparkles,
  Play,
  LockKeyhole,
} from "lucide-react";
export function Mark() {
  return (
    <span className="mark41">
      <img src="/icon.svg" width="32" height="32" alt="" />
      documind<span>.</span>
    </span>
  );
}
export function Frame({ children }: { children: ReactNode }) {
  const [dark, toggle] = useState(false),
    [open, menu] = useState(false);
  useEffect(() => {
    const d = document.documentElement.classList.contains("dark");
    toggle(d);
  }, []);
  return (
    <div className="pub">
      <header>
        <div className="bound bar">
          <a aria-label="DocuMind home" href="/">
            <Mark />
          </a>
          <nav className={open ? "expanded" : ""} onClick={() => menu(false)}>
            <a href="/#features">Features</a>
            <a href="/pricing">Pricing</a>
            <a href="/faq">FAQ</a>
            <a href="/contact">Contact</a>
          </nav>
          <div className="barBtns">
            <button
              aria-label="Switch theme"
              onClick={() => {
                toggle(!dark);
                document.documentElement.classList.toggle("dark", !dark);
                localStorage.setItem("dmTheme", dark ? "light" : "dark");
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <a href="/login">Sign in</a>
            <a className="cta" href="/register">
              Get started <ArrowUpRight />
            </a>
            <button
              aria-label="Navigation"
              aria-expanded={open}
              className="navToggle"
              onClick={() => menu(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main>{children}</main>
      <footer className="bound">
        <a href="/">
          <Mark />
        </a>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
        <a href="/cookies">Cookies</a>
        <button onClick={() => window.dispatchEvent(new Event("dm:privacy"))}>
          Cookie settings
        </button>
        <a href="/contact">Contact</a>
        <a href="https://hmesinovic.dev/">Hasan Mesinovic ↗</a>
      </footer>
    </div>
  );
}
const questions = [
  [
    "How do glaciers move?",
    "Gravity pulls ice downhill. The ice slowly deforms and can also slide over its bed.",
    "12",
    "Ice moves downslope under gravity through internal deformation and sliding at the glacier bed.",
  ],
  [
    "What is a moraine?",
    "A ridge of rock and sediment left behind by moving ice.",
    "18",
    "Debris carried by the ice accumulates in ridges called moraines.",
  ],
  [
    "Why is glacier ice blue?",
    "Dense ice absorbs red light more strongly, leaving more blue light to reach your eyes.",
    "23",
    "Red wavelengths are absorbed more readily as light travels through dense ice.",
  ],
];
function Scene() {
  const [i, pick] = useState(0),
    [shown, show] = useState(false),
    [q, a, p, quote] = questions[i];
  return (
    <div className="scene">
      <div className="page41">
        <div className="file41">
          <FileText /> Alpine field guide.pdf <Check />
        </div>
        <div className="mountain" />
        <small>FIELD NOTES　 /　 CHAPTER 04</small>
        <h3>Glaciers and ice</h3>
        <i />
        <i />
        <i />
      </div>
      <div className="reply41">
        <small>
          <Sparkles /> DOCUMIND　 /　 EXAMPLE
        </small>
        <div key={i} className="change41">
          <h3>{q}</h3>
          <p>{a}</p>
        </div>
        <button
          className="cite41"
          aria-expanded={shown}
          onClick={() => show(!shown)}
        >
          <FileText /> Source · p. {p} <ChevronDown />
        </button>
        {shown && <blockquote>{quote}</blockquote>}
        <div className="next41">
          <span>0{i + 1}　/　03</span>
          <button
            onClick={() => {
              pick((i + 1) % 3);
              show(false);
            }}
          >
            Next question <ArrowRight />
          </button>
        </div>
      </div>
    </div>
  );
}
export const faq = [
  [
    "Can I try DocuMind without an account?",
    "Choose Try the demo on the homepage. Load the sample handbook in your isolated workspace. Demo accounts expire after 72 hours by default, so save important work in a regular account.",
  ],
  [
    "Which files can I upload?",
    "PDF, DOCX, PPTX, XLSX, TXT, Markdown, JPG and PNG are supported by default. Extraction quality depends on the file. The Free plan allows files up to 4 MB each.",
  ],
  [
    "How do I check an answer?",
    "Expand Sources below a reply and select a citation to read the passage. Ordinary tools sample passages. Full summary processes the document in groups and can take several AI calls.",
  ],
  [
    "Who can read my documents?",
    "Your library is private by default. People you invite can read shared text. Anyone with a valid share link and its optional password can open that content. AI tools send relevant text to a model provider.",
  ],
  [
    "Why did I get an excerpt instead of an AI answer?",
    "When generation is unavailable, ordinary questions can return a short matching excerpt. Check the daily counter and try again later. Provider capacity is shared across accounts.",
  ],
  [
    "My verification code hasn't arrived. What should I do?",
    "Check your spam folder and email spelling. Wait a minute before requesting another code. Use the newest code within ten minutes. If delivery still fails, use Contact. Never include a password or verification code.",
  ],
  [
    "Can I delete my data?",
    "Account lets you export metadata and chats, end sessions and request deletion. Download original files separately. To permanently remove a file, delete it from Trash.",
  ],
];
export function Questions({ short = false }: { short?: boolean }) {
  return (
    <div className="questions">
      {faq.slice(0, short ? 3 : faq.length).map(([q, a]) => (
        <details key={q}>
          <summary>
            {q}
            <ChevronDown />
          </summary>
          <p>{a}</p>
        </details>
      ))}
    </div>
  );
}
export function Landing({
  demo,
  busy,
  error,
}: {
  demo: () => void;
  busy: boolean;
  error: string;
}) {
  return (
    <Frame>
      <div className="hero41">
        <div className="bound intro">
          <div>
            <span className="kicker41">
              <i /> AI DOCUMENT WORKSPACE
            </span>
            <h1>
              Ask your files.
              <br />
              <em>See the source.</em>
            </h1>
            <p>
              Turn PDFs, slides and notes into answers you can check. Follow
              each citation, compare documents or build a quiz from your
              reading.
            </p>
            <div className="actions41">
              <a className="cta" href="/register">
                Start for free <ArrowRight />
              </a>
              <button className="cta outline41" disabled={busy} onClick={demo}>
                <Play />
                {busy ? "Opening…" : "Try the demo"}
              </button>
            </div>
            {error ? (
              <p role="alert">{error}</p>
            ) : (
              <small>
                <LockKeyhole /> No card required · Demo includes a sample file
              </small>
            )}
          </div>
          <Scene />
        </div>
      </div>
      <section className="bound features41" id="features">
        <span className="kicker41">WORKFLOW</span>
        <h2>From first read to final review</h2>
        <div className="three">
          {[
            [
              MessagesSquare,
              "Ask a follow-up",
              "Keep the context of your conversation. Open a citation to check the exact passage.",
            ],
            [
              Layers,
              "Compare up to four files",
              "Find differences between reports, extract tables and organize your files by folder or tag.",
            ],
            [
              BookOpen,
              "Test what you know",
              "Generate flashcards or a practice exam, then revisit the questions you missed.",
            ],
          ].map(([Icon, title, desc]: any, i) => (
            <article key={i}>
              <Icon />
              <h3>{title}</h3>
              <p>{desc}</p>
            </article>
          ))}
        </div>
        <a className="alink" href="/pricing">
          Compare plans <ArrowRight />
        </a>
      </section>
      <section className="bound faq41">
        <div>
          <span className="kicker41">FAQ</span>
          <h2>Before you start</h2>
          <a className="alink" href="/faq">
            All questions <ArrowRight />
          </a>
        </div>
        <Questions short />
      </section>
    </Frame>
  );
}
export function Pricing() {
  return (
    <>
      <div className="three">
        {["Free", "Pro", "Premium"].map((name, i) => (
          <article key={name}>
            <span className="kicker41">{name}</span>
            <h2>
              {["€0", "€4.99", "€9.99"][i]} <small>/ month</small>
            </h2>
            {[
              [5, 100, 500][i] + " documents",
              [4, 25, 50][i] + " MB per file",
              [5, 50, 150][i] + " AI requests per day",
              "Chat, citations and study sets",
            ].map((t) => (
              <p className="benefit" key={t}>
                <Check />
                {t}
              </p>
            ))}
            <a className="cta" href={i ? "/contact" : "/register"}>
              {i ? "Request test access" : "Start for free"} <ArrowRight />
            </a>
          </article>
        ))}
      </div>
      <p>
        Pro and Premium show example monthly prices in a test environment. No
        real payments are collected. These are default limits. Your workspace
        shows your current allowance. Shared AI capacity and provider limits
        also apply.
      </p>
    </>
  );
}
export function Contact() {
  const [status, set] = useState(""),
    [busy, wait] = useState(false);
  return (
    <form
      className="contact41"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = e.currentTarget;
        wait(true);
        set("");
        try {
          const r = await fetch("/api/auth/contact", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(Object.fromEntries(new FormData(f))),
          });
          if (!r.ok)
            throw Error(
              r.status === 429
                ? "Too many requests. Please try later."
                : "Contact is unavailable. Please retry later or use Support in your workspace.",
            );
          set("Message received. Check your email for a reply from the team.");
          f.reset();
        } catch (e) {
          set((e as Error).message);
        } finally {
          wait(false);
        }
      }}
    >
      <label>
        Your email
        <input
          name="value"
          type="email"
          required
          maxLength={254}
          placeholder="you@example.com"
        />
      </label>
      <label>
        Message
        <textarea
          required
          name="text"
          minLength={10}
          maxLength={2000}
          rows={6}
          placeholder="How can we help?"
        />
      </label>
      <input name="password" hidden autoComplete="off" tabIndex={-1} />
      <p>
        Our administrators will see your message and email address. Leave out
        passwords, codes and private document text.{" "}
        <a href="/privacy">Privacy policy</a>
      </p>
      <button disabled={busy} className="cta">
        {busy ? "Sending…" : "Send message"} <ArrowRight />
      </button>
      <p role="status">{status}</p>
    </form>
  );
}
