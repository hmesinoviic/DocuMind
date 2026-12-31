"use client";
import { useState as state, useEffect, useRef, type ReactNode } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import {
  LayoutDashboard,
  Library,
  MessagesSquare,
  BookOpen,
  UsersRound,
  Settings,
  ShieldCheck,
  LifeBuoy,
  CreditCard,
  LogOut,
  Upload,
  Star,
  Search,
  Menu,
  X,
  Sun,
  Bell,
  Send,
  FileText,
  Plus,
  ArrowUpRight,
  ChevronRight,
  Folder,
  Copy,
  Printer,
  ThumbsUp,
  ThumbsDown,
  RefreshCw,
  Pencil,
  Square,
  Pin,
  Trash2,
  Download,
  Share2,
  ArrowLeft,
  Sparkles,
  Check,
  Clock3,
  Bookmark,
  Globe2,
} from "lucide-react";
import { Admin, Billing } from "./management";
import { Study } from "./study";
export type Data = Record<string, any>;
export type Doc = {
  id: string;
  name: string;
  size: number;
  createdAt: string;
  folder: string;
  tags: string;
  favorite: boolean;
  trashed: boolean;
  language: string;
  pageCount: number;
  chunkCount: number;
};
export type Run = (
  tool: string,
  prompt: string,
  id: string,
  extra?: Data,
) => Promise<Data>;
export type Act = (action: string, data?: Data) => Promise<Data>;
const pages = [
  "Overview",
  "Library",
  "Chat",
  "Study",
  "Team",
  "Inbox",
  "Account",
  "Plans",
  "Support",
  "Admin",
];
const icons = [
  LayoutDashboard,
  Library,
  MessagesSquare,
  BookOpen,
  UsersRound,
  Bell,
  Settings,
  CreditCard,
  LifeBuoy,
  ShieldCheck,
];
const labels: Record<string, string[]> = {
  bs: [
    "Pregled",
    "Biblioteka",
    "Razgovori",
    "Učenje",
    "Tim",
    "Obavijesti",
    "Račun",
    "Paketi",
    "Podrška",
    "Upravljanje",
  ],
  de: [
    "Übersicht",
    "Bibliothek",
    "Chats",
    "Lernen",
    "Team",
    "Mitteilungen",
    "Konto",
    "Tarife",
    "Hilfe",
    "Verwaltung",
  ],
};
export const size = (n: number) =>
  n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.ceil(n / 1024) + " KB";
export const date = (s: string) =>
  s
    ? new Date(s).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";
const safe = (s: string) => {
  try {
    return JSON.parse(s);
  } catch {
    return {};
  }
};
export async function api(
  path: string,
  token = "",
  data?: any,
  method?: string,
) {
  const form = data instanceof FormData;
  const res = await fetch(path.startsWith("https://") ? path : "/api/" + path, {
    method: method || (data ? "POST" : "GET"),
    headers: {
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(!form && data ? { "Content-Type": "application/json" } : {}),
    },
    body: form ? data : data ? JSON.stringify(data) : undefined,
    cache: "no-store",
  });
  const body = await res.json().catch(() => null);
  if (!res.ok)
    throw Error(
      body?.error ||
        body?.detail ||
        (res.status === 401
          ? "Session ended. Please sign in again."
          : "Request failed (" + res.status + ")."),
    );
  return body;
}
export function Overlay({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog className="overlay4" ref={ref} onCancel={close}>
      <div className="row apart">
        <h2>{title}</h2>
        <button onClick={close} aria-label="Close">
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function SharePage({ id }: { id: string }) {
  const [data, set] = state<Data>(),
    [error, fail] = state(""),
    [password, pw] = state("");
  async function read() {
    try {
      set(await api("auth/shared", "", { id, password }));
      fail("");
    } catch (e) {
      fail((e as Error).message);
    }
  }
  useEffect(() => {
    read();
  }, []);
  return (
    <div className="studio shareView">
      <article className="box">
        <a href="/">DocuMind / Shared</a>
        {data ? (
          <>
            <h1>{data.title}</h1>
            <div style={{ whiteSpace: "pre-wrap" }}>{data.text}</div>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              read();
            }}
          >
            <p>{error || "Checking link…"}</p>
            <input
              type="password"
              value={password}
              onChange={(e) => pw(e.target.value)}
              placeholder="Link password"
            />
            <button className="accent">Open</button>
          </form>
        )}
      </article>
    </div>
  );
}
export function Recovery({ back }: { back: () => void }) {
  const [value, email] = state(""),
    [challenge, set] = state(""),
    [message, msg] = state(""),
    [password, pw] = state(""),
    [code, otp] = state(""),
    [busy, wait] = state(false),
    [done, finish] = state(false);
  return (
    <div className="studio shareView">
      <form
        className="box"
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          try {
            const r = await api("auth/recover", "", {
              action: challenge ? "reset" : "request",
              value,
              challenge,
              password,
              code,
            });
            if (r.challenge) {
              set(r.challenge);
              msg(
                "If an account exists, check your inbox. Codes expire after 10 minutes.",
              );
            } else {
              finish(true);
              msg("Password updated. Sign in again.");
            }
          } catch (e) {
            msg((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <h1>Reset password</h1>
        <p>{message}</p>
        {!done && (
          <>
            {challenge ? (
              <>
                <input
                  autoComplete="one-time-code"
                  placeholder="6-digit code"
                  required
                  pattern="[0-9]{6}"
                  onChange={(e) => otp(e.target.value)}
                />
                <input
                  autoComplete="new-password"
                  placeholder="New password · 10+ characters"
                  type="password"
                  required
                  minLength={10}
                  onChange={(e) => pw(e.target.value)}
                />
              </>
            ) : (
              <input
                type="email"
                placeholder="Your email"
                required
                onChange={(e) => email(e.target.value)}
              />
            )}
            <button className="accent" disabled={busy}>
              {challenge ? "Update password" : "Send code"}
            </button>
          </>
        )}
        <button type="button" onClick={back}>
          Back to sign in
        </button>
      </form>
    </div>
  );
}
export function Studio({
  token,
  signout,
  theme,
  sample,
}: {
  token: string;
  signout: () => void;
  theme: ReactNode;
  sample: string;
}) {
  const [page, view] = state("Overview"),
    [mobile, menu] = state(false),
    [me, setMe] = state<Data>(),
    [docs, files] = state<Doc[]>([]),
    [history, save] = state<Data[]>([]),
    [err, fail] = state(""),
    [notice, notify] = state(""),
    [busy, wait] = state(""),
    [thread, chat] = state(""),
    [scope, choose] = state(""),
    [draft, type] = state(""),
    [partial, stream] = state(""),
    [ask, asking] = state(""),
    [reader, read] = state<Data>(),
    [url, link] = state(""),
    [share, sharing] = state<Data>(),
    [auto, autoSet] = state(false),
    [lang, language] = state("Auto"),
    [detail, level] = state("Standard"),
    [ui, locale] = state("en"),
    [search, query] = state(""),
    [hits, find] = state<Data[]>([]),
    [mode, provider] = state(""),
    [compare, pair] = state<string[]>([]);
  const uploader = useRef<HTMLInputElement>(null),
    controller = useRef<AbortController | null>(null),
    init = useRef(false),
    bottom = useRef<HTMLDivElement>(null);
  const active = docs.filter((d) => !d.trashed);
  const nav = labels[ui] || pages;
  const row = (kind: string): Data[] =>
    me?.items?.filter((x: Data) => x.kind === kind) || [];
  function go(p: string) {
    menu(false);
    view(p);
    fail("");
    window.scrollTo(0, 0);
  }
  function error(e: unknown) {
    fail((e as Error).message || String(e));
  }
  async function load() {
    const w = await api("workspace", token);
    setMe(w);
    if (!init.current) {
      const pref = safe(
        w.items.find((x: Data) => x.kind === "preferences")?.body || "{}",
      );
      language(pref.lang || "Auto");
      level(pref.detail || "Standard");
      locale(pref.ui || "en");
      init.current = true;
      if (location.pathname.startsWith("/admin") && w.admin) view("Admin");
    }
    const [d, h] = await Promise.all([
      api("documents", token),
      api("history", token),
    ]);
    files(d);
    save(h);
  }
  useEffect(() => {
    load().catch(error);
    api("health", token)
      .then((r) => provider(r.mode))
      .catch(() => provider("offline"));
    return () => controller.current?.abort();
  }, []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => notify(""), 3800);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    if (page === "Chat" && thread)
      bottom.current?.scrollIntoView({ block: "nearest" });
  }, [partial, thread, page, history]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  const act: Act = async (action, data = {}) => {
    fail("");
    try {
      const r = await api("action", token, { action, ...data });
      if (action === "logoutAll" || (action === "deleteAccount" && r?.ok)) {
        signout();
        return r;
      }
      if (!r?.challenge) await load();
      return r || { ok: true };
    } catch (e) {
      error(e);
      return { error: (e as Error).message };
    }
  };
  function start(id = "", tid = "") {
    choose(id);
    chat(tid);
    type("");
    stream("");
    pair([]);
    go("Chat");
  }
  async function preview(id: string, index = 0) {
    try {
      const data = await api("read/" + id, token);
      link("");
      read({ ...data, id, index });
      if (
        docs.some((d) => d.id === id) &&
        data.name.toLowerCase().endsWith(".pdf")
      ) {
        const r = await fetch(
          (await origin()) + "/api/documents/" + id + "/download",
          { headers: { Authorization: "Bearer " + token } },
        );
        if (r.ok) link(URL.createObjectURL(await r.blob()));
      }
    } catch (e) {
      error(e);
    }
  }
  async function download(d: Doc) {
    try {
      const o = await origin();
      const r = await fetch(o + "/api/documents/" + d.id + "/download", {
        headers: { Authorization: "Bearer " + token },
      });
      if (!r.ok) throw Error("Unable to download file.");
      saveFile(await r.blob(), d.name);
    } catch (e) {
      error(e);
    }
  }
  async function origin() {
    return (await (await fetch("/connection")).json()).origin;
  }
  async function upload(list: File[]) {
    if (!list.length || busy) return;
    wait("Indexing");
    fail("");
    let id = "";
    try {
      for (const file of list) {
        if (file.size > me!.limits.mb * 1048576)
          throw Error("Your plan allows " + me!.limits.mb + " MB per file.");
        const f = new FormData();
        f.append("file", file);
        const base = file.size > 4000000 ? await origin() : "";
        const d = await api(
          base ? base + "/api/documents" : "documents",
          token,
          f,
        );
        id = d.id;
      }
      notify("Indexed " + list.length + " file(s)");
      go("Library");
      if (auto && list.length === 1) {
        start(id);
        await run(
          "summary",
          "Summarize the main points in five bullets with citations.",
          id,
          { thread: crypto.randomUUID() },
        );
      }
    } catch (e) {
      error(e);
    } finally {
      wait("");
      load().catch(error);
    }
  }
  const run: Run = async (tool, prompt, id, extra = {}) => {
    if (!prompt.trim() || busy) return {};
    const threadId = extra.thread || thread || crypto.randomUUID(),
      c = new AbortController();
    controller.current = c;
    wait("Generating");
    fail("");
    stream("");
    asking(prompt);
    if (!extra.silent) chat(threadId);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        signal: c.signal,
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          question: prompt,
          thread: threadId,
          stream: true,
          language: lang,
          length: detail,
          tool,
          documentId: id || null,
          ...extra,
        }),
      });
      if (!res.ok || !res.body)
        throw Error(
          (await res.json().catch(() => null))?.error || "Generation failed.",
        );
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let text = "",
        buffer = "",
        result: Data = {};
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines.filter(Boolean)) {
          const x = JSON.parse(line);
          if (x.done) result = x.done;
          else {
            text += x.delta || "";
            if (!extra.silent) stream(text);
          }
        }
      }
      if (!result.id) throw Error("Response interrupted. Retry your question.");
      if (!extra.silent) type("");
      return result;
    } catch (e) {
      if (c.signal.aborted) notify("Generation stopped");
      else error(e);
      return {};
    } finally {
      stream("");
      asking("");
      wait("");
      await load().catch(error);
    }
  };
  if (!me)
    return (
      <div className="studio shareView">
        <article className="box">
          <h2>DocuMind</h2>
          <p>{err || "Opening your workspace…"}</p>
          {err && <button onClick={signout}>Back to sign in</button>}
        </article>
      </div>
    );
  const chats = Array.from(
    new Map([...history].reverse().map((a) => [a.thread, a])).values(),
  ).sort(
    (a, b) =>
      Number(b.pinned) - Number(a.pinned) ||
      b.createdAt.localeCompare(a.createdAt),
  );
  const current = history.filter((a) => a.thread === thread).reverse();
  const launch = (tool: string, prompt: string, extra: Data = {}) =>
    run(tool, prompt, scope, { ...extra, thread: crypto.randomUUID() });
  const logout = () => {
    controller.current?.abort();
    api("action", token, { action: "remove", id: me.session }).catch(() => {});
    signout();
  };
  const shareBox = (id: string, kind = "document") =>
    sharing({ id, value: kind, days: 7, password: "" });
  const canStop = busy === "Generating";
  const addSample = () =>
    upload([
      new File([sample], "Northstar employee handbook.txt", {
        type: "text/plain",
      }),
    ]);
  const record = (d: Doc) => (
    <div className="file4" key={d.id}>
      <FileText />
      <button onClick={() => preview(d.id)}>
        {d.name}
        <small>
          {size(d.size)} · {d.language?.toUpperCase() || "Text"} ·{" "}
          {d.chunkCount} sections
        </small>
      </button>
      <button title="Ask AI" onClick={() => start(d.id)}>
        <MessagesSquare />
      </button>
    </div>
  );
  return (
    <div className="studio">
      {mobile && (
        <button
          className="shade4"
          onClick={() => menu(false)}
          aria-label="Close menu"
        />
      )}
      <aside className={mobile ? "open4" : ""}>
        <div className="logo4">
          <img src="/icon.svg" width="34" height="34" alt="" />
          documind<span>.</span>
        </div>
        <small>Workspace</small>
        {pages.map((p, i) => {
          const Icon = icons[i];
          if (p === "Admin" && !me.admin) return null;
          return (
            <button
              key={p}
              className={page === p ? "chosen" : ""}
              onClick={() => go(p)}
            >
              <Icon />
              {nav[i]}
              {p === "Inbox" && row("notice").length > 0 && (
                <b>{row("notice").length}</b>
              )}
            </button>
          );
        })}
        <div className="quota4">
          <div className="row apart">
            <strong>{me.plan}</strong>
            <small>Today</small>
          </div>
          <progress value={me.used} max={me.limits.queries} />
          <small>
            {me.used} / {me.limits.queries} AI requests
          </small>
        </div>
        <div className="row profile4">
          {me.avatar ? (
            <img src={me.avatar} alt="" />
          ) : (
            <strong>{me.name[0]}</strong>
          )}
          <button onClick={() => go("Account")}>{me.name}</button>
          <button aria-label="Sign out" onClick={logout}>
            <LogOut />
          </button>
        </div>
      </aside>
      <div className="stage">
        <header className="row apart">
          <button
            className="hamburger"
            aria-label="Menu"
            onClick={() => menu(true)}
          >
            <Menu />
          </button>
          <span>{nav[pages.indexOf(page)]}</span>
          <div className="row">
            {theme}
            <button aria-label="Notifications" onClick={() => go("Inbox")}>
              <Bell />
            </button>
            <button
              className="accent"
              disabled={!!busy}
              onClick={() => uploader.current?.click()}
            >
              <Upload />
              Upload
            </button>
          </div>
        </header>
        <input
          ref={uploader}
          type="file"
          hidden
          multiple
          accept=".pdf,.docx,.txt,.md,.xlsx,.pptx,.png,.jpg,.jpeg"
          onChange={(e) => {
            upload(Array.from(e.target.files || []));
            e.target.value = "";
          }}
        />
        <main>
          {me.announcement && <div className="banner4">{me.announcement}</div>}
          {err && (
            <div className="banner4 danger4" role="alert">
              {err}
              <button onClick={() => fail("")}>
                <X />
              </button>
            </div>
          )}
          {notice && (
            <div role="status" className="banner4">
              {notice}
            </div>
          )}
          {busy && (
            <div className="row status4">
              <span className="spin4" />
              {busy}…{" "}
              {canStop && (
                <button onClick={() => controller.current?.abort()}>
                  <Square />
                  Stop
                </button>
              )}
            </div>
          )}
          {page === "Overview" && (
            <>
              <div className="row apart">
                <div>
                  <div className="kicker">Personal workspace</div>
                  <h1>
                    {ui === "bs" ? "Zdravo" : ui === "de" ? "Hallo" : "Welcome"}
                    , {me.name.split(" ")[0]}.
                  </h1>
                </div>
                <span className="pill4">
                  {mode === "generative"
                    ? "AI connected"
                    : mode || "Connecting"}
                </span>
              </div>
              <div className="metric4">
                {[
                  ["Documents", active.length],
                  ["Conversations", chats.length],
                  ["Study sets", row("deck").length],
                  ["Storage", size(docs.reduce((s, d) => s + d.size, 0))],
                ].map(([k, v]) => (
                  <article className="box" key={k}>
                    <small>{k}</small>
                    <h2>{v}</h2>
                  </article>
                ))}
              </div>
              <div className="cols4">
                <section className="hero4">
                  <Sparkles />
                  <h2>Ask your documents.</h2>
                  <p>Find an answer, then open the exact passage behind it.</p>
                  <button onClick={() => start()}>
                    Start a chat <ArrowUpRight />
                  </button>
                </section>
                <section
                  className="box drop4"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    upload(Array.from(e.dataTransfer.files));
                  }}
                >
                  <Upload />
                  <h3>Drop files here</h3>
                  <small>PDF · Word · Excel · PowerPoint · text · images</small>
                  <button
                    className="outline"
                    onClick={() => uploader.current?.click()}
                  >
                    Browse files
                  </button>
                </section>
              </div>
              <label className="row">
                <input
                  type="checkbox"
                  checked={auto}
                  onChange={(e) => autoSet(e.target.checked)}
                />
                Summarize a single upload automatically using an external AI
                provider
              </label>
              <div className="cols4">
                <section className="box">
                  <div className="row apart">
                    <h2>Recent documents</h2>
                    <button onClick={() => go("Library")}>
                      View all <ChevronRight />
                    </button>
                  </div>
                  {active.slice(0, 5).map(record)}
                  {!active.length && (
                    <button
                      className="outline"
                      disabled={!!busy}
                      onClick={addSample}
                    >
                      Load sample document <Plus />
                    </button>
                  )}
                </section>
                <section className="box">
                  <h2>Recent chats</h2>
                  {chats.slice(0, 5).map((a) => (
                    <button
                      className="line4"
                      key={a.id}
                      onClick={() => start("", a.thread)}
                    >
                      <MessagesSquare />
                      {a.title || a.question.slice(0, 65)}
                    </button>
                  ))}
                  {!chats.length && <p>Your conversations will appear here.</p>}
                </section>
              </div>
            </>
          )}
          {page === "Library" && (
            <>
              <h1>Document library</h1>
              <form
                className="row"
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    find(
                      await api(
                        "search?q=" + encodeURIComponent(search),
                        token,
                      ),
                    );
                  } catch (e) {
                    error(e);
                  }
                }}
              >
                <input
                  required
                  className="grow"
                  placeholder="Search inside all documents"
                  value={search}
                  onChange={(e) => query(e.target.value)}
                />
                <button className="accent">
                  <Search />
                  Search
                </button>
              </form>
              {hits.length > 0 && (
                <div className="box">
                  <button onClick={() => find([])}>Clear results</button>
                  {hits.map((h, i) => (
                    <button
                      key={i}
                      className="line4"
                      onClick={() => preview(h.documentId, h.chunkIndex)}
                    >
                      {h.document} · {h.text.slice(0, 160)}
                    </button>
                  ))}
                </div>
              )}
              <LibraryView
                {...{
                  docs,
                  act,
                  preview,
                  start,
                  download,
                  shareBox,
                  token,
                  load,
                  folders: row("folder"),
                  addSample,
                }}
              />
            </>
          )}
          {page === "Chat" && (
            <>
              <div className="row apart">
                <h1>Ask AI</h1>
                <button
                  className="outline"
                  disabled={!!busy}
                  onClick={() => start(scope)}
                >
                  <Plus />
                  New chat
                </button>
              </div>
              <div className="chat4">
                <div className="box threads4">
                  <h3>Conversations</h3>
                  {chats.map((a) => (
                    <button
                      className={a.thread === thread ? "active4" : ""}
                      key={a.thread}
                      disabled={!!busy}
                      onClick={() => start("", a.thread)}
                    >
                      {a.pinned && <Pin />}
                      {a.title || a.question.slice(0, 48)}
                    </button>
                  ))}
                  {chats.length > 0 && (
                    <button
                      onClick={async () => {
                        if (confirm("Clear all chat history?")) {
                          await api("history", token, undefined, "DELETE");
                          start();
                          await load();
                        }
                      }}
                    >
                      Clear history
                    </button>
                  )}
                </div>
                <section className="box dialog4">
                  <div className="row">
                    <select
                      aria-label="Document scope"
                      className="grow"
                      value={scope}
                      disabled={!!busy}
                      onChange={(e) => start(e.target.value)}
                    >
                      <option value="">All documents</option>
                      {active.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                    {current.length > 0 && (
                      <>
                        <button
                          title="Rename chat"
                          onClick={() => {
                            const text = prompt("Chat name");
                            if (text)
                              act("renameChat", { value: thread, text });
                          }}
                        >
                          <Pencil />
                        </button>
                        <button
                          title="Pin chat"
                          onClick={() =>
                            act("pin", {
                              value: thread,
                              text: String(!current[0].pinned),
                            })
                          }
                        >
                          <Pin />
                        </button>
                        <button
                          title="Delete chat"
                          onClick={async () => {
                            if (confirm("Delete this conversation?")) {
                              await act("deleteChat", { value: thread });
                              start();
                            }
                          }}
                        >
                          <Trash2 />
                        </button>
                      </>
                    )}
                  </div>
                  {scope && (
                    <details open={!current.length}>
                      <summary>Document tools</summary>
                      <div className="row">
                        {Object.entries({
                          summary: "Summarize the main facts with citations",
                          full: "Summarize the entire document section by section",
                          facts: "Extract dates, people, amounts and decisions",
                          outline:
                            "Create a table of contents and section outline",
                          table: "Extract tables using Markdown tables",
                          suggest:
                            "Suggest 5 useful questions based on this material",
                          classify:
                            "Give 3 short tags separated by commas, no extra text",
                        }).map(([k, q]) => (
                          <button
                            className="outline"
                            key={k}
                            disabled={!!busy}
                            onClick={async () => {
                              const a = await launch(k, q);
                              if (
                                k === "classify" &&
                                a.answer &&
                                confirm("Apply tags: " + a.answer + "?")
                              )
                                act("tags", { id: scope, value: a.answer });
                            }}
                          >
                            {
                              {
                                summary: "Summarize",
                                full: "Full summary",
                                facts: "Key facts",
                                outline: "Outline",
                                table: "Tables",
                                suggest: "Questions",
                                classify: "Auto-tag",
                              }[k]
                            }
                          </button>
                        ))}
                        <button
                          className="outline"
                          disabled={!!busy}
                          onClick={() => {
                            const target = prompt(
                              "Translate selected passages to",
                              "Bosnian",
                            );
                            if (target)
                              launch(
                                "translate",
                                "Translate the selected passages to " + target,
                                { language: target },
                              );
                          }}
                        >
                          Translate
                        </button>
                      </div>
                      <small>
                        Tools sample passages. Full summary processes every
                        section and may take multiple provider calls.
                      </small>
                      {active.length > 1 && (
                        <details>
                          <summary>Compare up to four files</summary>
                          {active
                            .filter((d) => d.id !== scope)
                            .map((d) => (
                              <label className="row" key={d.id}>
                                <input
                                  type="checkbox"
                                  checked={compare.includes(d.id)}
                                  onChange={() =>
                                    pair(
                                      compare.includes(d.id)
                                        ? compare.filter((i) => i !== d.id)
                                        : [...compare, d.id].slice(0, 3),
                                    )
                                  }
                                />
                                {d.name}
                              </label>
                            ))}
                          <button
                            className="accent"
                            disabled={!compare.length || !!busy}
                            onClick={() =>
                              launch(
                                "compare",
                                "Compare similarities, differences and missing information by filename.",
                                {
                                  secondId: compare[0],
                                  more: compare.slice(1),
                                },
                              )
                            }
                          >
                            Compare
                          </button>
                        </details>
                      )}
                    </details>
                  )}
                  {!current.length && !ask && (
                    <div className="empty4">
                      <Sparkles />
                      <h2>What would you like to know?</h2>
                      <p>
                        {active.length
                          ? "Ask a specific question or choose a file above for document tools."
                          : "Upload your first document to begin."}
                      </p>
                    </div>
                  )}
                  {current.map((a) => (
                    <article key={a.id} className="turn4">
                      <div className="q4">{a.question}</div>
                      <div className="row">
                        <Sparkles />
                        <b>DocuMind</b>
                        <small>{a.mode}</small>
                      </div>
                      <Markdown
                        remarkPlugins={[gfm]}
                        skipHtml
                        components={{
                          img: () => null,
                          a: ({ children }) => <span>{children}</span>,
                        }}
                      >
                        {a.mode === "extractive"
                          ? a.answer.slice(0, 225)
                          : a.answer}
                      </Markdown>
                      {!!a.sources?.length && (
                        <details>
                          <summary>Sources ({a.sources.length})</summary>
                          {a.sources.map((s: Data, i: number) => (
                            <button
                              key={i}
                              onClick={() =>
                                preview(s.documentId, s.chunkIndex)
                              }
                            >
                              [{i + 1}] {s.document} ·{" "}
                              {s.page
                                ? "Page " + s.page
                                : "Section " + (s.chunkIndex + 1)}
                            </button>
                          ))}
                        </details>
                      )}
                      <div className="row tools4">
                        <button
                          title="Copy"
                          onClick={() =>
                            navigator.clipboard
                              .writeText(a.answer)
                              .then(() => notify("Copied"))
                              .catch(error)
                          }
                        >
                          <Copy />
                        </button>
                        <button
                          title="Edit as new question"
                          onClick={() => type(a.question)}
                        >
                          <Pencil />
                        </button>
                        <button
                          title="Regenerate"
                          disabled={!!busy}
                          onClick={() => run("ask", a.question, scope)}
                        >
                          <RefreshCw />
                        </button>
                        {[1, -1].map((n) => (
                          <button
                            key={n}
                            title={n === 1 ? "Helpful" : "Not helpful"}
                            className={a.rating === n ? "active4" : ""}
                            onClick={() =>
                              act("rate", {
                                id: a.id,
                                days: a.rating === n ? 0 : n,
                              })
                            }
                          >
                            {n === 1 ? <ThumbsUp /> : <ThumbsDown />}
                          </button>
                        ))}
                        <button
                          title="Share this answer"
                          onClick={() => shareBox(a.id, "chat")}
                        >
                          <Share2 />
                        </button>
                        <button
                          title="Print / Save PDF"
                          onClick={() => window.print()}
                        >
                          <Printer />
                        </button>
                      </div>
                    </article>
                  ))}
                  {ask && (
                    <article className="turn4">
                      <div className="q4">{ask}</div>
                      <p style={{ whiteSpace: "pre-wrap" }}>
                        {partial || "Thinking…"}
                      </p>
                    </article>
                  )}
                  <div ref={bottom} />
                  <form
                    className="composer4"
                    onSubmit={(e) => {
                      e.preventDefault();
                      run("ask", draft, scope);
                    }}
                  >
                    <textarea
                      value={draft}
                      maxLength={2000}
                      placeholder="Ask about your files…"
                      onChange={(e) => type(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          e.currentTarget.form?.requestSubmit();
                        }
                      }}
                    />
                    <div className="row">
                      <select
                        aria-label="Answer language"
                        value={lang}
                        onChange={(e) => language(e.target.value)}
                      >
                        {languages}
                      </select>
                      <select
                        aria-label="Detail"
                        value={detail}
                        onChange={(e) => level(e.target.value)}
                      >
                        {lengths}
                      </select>
                      {canStop ? (
                        <button
                          type="button"
                          onClick={() => controller.current?.abort()}
                        >
                          Stop
                        </button>
                      ) : (
                        <button
                          className="accent"
                          aria-label="Send"
                          disabled={!!busy || !active.length || !draft.trim()}
                        >
                          <Send />
                        </button>
                      )}
                    </div>
                  </form>
                  <small>
                    Selected passages and up to four previous turns may go to
                    the AI provider. Verify answers against sources.
                  </small>
                </section>
              </div>
            </>
          )}
          {page === "Study" && (
            <Study
              docs={active}
              run={run}
              act={act}
              decks={row("deck")}
              busy={!!busy}
            />
          )}
          {page === "Team" && (
            <>
              <h1>Shared workspace</h1>
              <div className="box">
                <h2>Shared with me</h2>
                {me.shared.map((d: Doc) => (
                  <button
                    className="line4"
                    key={d.id}
                    onClick={() => preview(d.id)}
                  >
                    {d.name}
                  </button>
                ))}
                {!me.shared.length && (
                  <p>Members can share a document from Library → Share.</p>
                )}
              </div>
              <div className="box">
                <h2>Invitations and links</h2>
                {[
                  ...row("link"),
                  ...row("invite").filter((x) => x.ownerId === me.id),
                ].map((x) => (
                  <div className="line4" key={x.id}>
                    <span>
                      {x.name} ·{" "}
                      {x.kind === "link"
                        ? x.body + " · " + date(x.expires)
                        : docs.find((d) => d.id === x.body)?.name}
                    </span>
                    {x.kind === "link" && (
                      <button
                        onClick={() =>
                          navigator.clipboard
                            .writeText(location.origin + "/?share=" + x.id)
                            .then(() => notify("Copied"))
                        }
                      >
                        Copy link
                      </button>
                    )}
                    <button onClick={() => act("remove", { id: x.id })}>
                      Revoke
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
          {page === "Inbox" && (
            <>
              <div className="row apart">
                <h1>Notifications</h1>
                <button onClick={() => act("clearNotices")}>Clear</button>
              </div>
              <div className="box">
                {row("notice").map((n) => (
                  <div key={n.id} className="line4">
                    <div>
                      <b>{n.name}</b>
                      <p>{n.body}</p>
                      <small>{date(n.created)}</small>
                    </div>
                    <button onClick={() => act("remove", { id: n.id })}>
                      <X />
                    </button>
                  </div>
                ))}
                {!row("notice").length && "All caught up."}
              </div>
            </>
          )}
          {page === "Support" && (
            <>
              <h1>Support</h1>
              <form
                className="box"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = e.currentTarget;
                  const r = await act("ticket", {
                    value: f.category.value,
                    text: f.message.value,
                  });
                  if (!r.error) f.reset();
                }}
              >
                <select name="category">
                  <option>Issue</option>
                  <option>Suggestion</option>
                  <option>Question</option>
                </select>
                <textarea
                  name="message"
                  maxLength={4000}
                  placeholder="Describe the issue without including passwords or keys."
                  required
                />
                <button className="accent">Send request</button>
              </form>
              {row("ticket").map((x) => (
                <article key={x.id} className="box">
                  <b>
                    {x.name} · {date(x.created)}
                  </b>
                  <p>{x.body}</p>
                  {row("reply")
                    .filter((n) => n.target === x.id)
                    .map((n) => (
                      <p key={n.id}>Support · {n.body}</p>
                    ))}
                </article>
              ))}
            </>
          )}
          {page === "Admin" && me.admin && <Admin token={token} />}
          {page === "Plans" && <Billing token={token} me={me} />}
          {page === "Account" && (
            <Account
              {...{
                me,
                act,
                token,
                notify,
                ui,
                locale,
                lang,
                language,
                detail,
                level,
                signout,
              }}
            />
          )}
        </main>
      </div>
      {reader && (
        <Overlay
          title={reader.name}
          close={() => {
            read(undefined);
            link("");
          }}
        >
          {url && (
            <iframe
              title="PDF"
              src={
                url +
                "#page=" +
                (reader.sections.find((s: Data) => s.index === reader.index)
                  ?.page || 1)
              }
            />
          )}
          <div className="passages4">
            {reader.sections.map((s: Data) => (
              <p
                ref={(node) => {
                  if (node && s.index === reader.index)
                    node.parentElement!.scrollTop = node.offsetTop - 16;
                }}
                key={s.index}
                className={s.index === reader.index ? "mark4" : ""}
              >
                <small>
                  {s.page ? "Page " + s.page : "Section " + (s.index + 1)}
                </small>
                {s.text}
              </p>
            ))}
          </div>
          <h3>Comments</h3>
          {me.comments
            .filter((c: Data) => c.target === reader.id)
            .map((c: Data) => (
              <p key={c.id}>
                <b>{c.name} </b>
                {c.body}
              </p>
            ))}
          <button
            onClick={async () => {
              const text = prompt("Add a comment");
              if (text) {
                const r = await act("comment", { id: reader.id, text });
                if (r.error) alert(r.error);
              }
            }}
          >
            Add comment
          </button>
        </Overlay>
      )}
      {share && (
        <Overlay title="Share" close={() => sharing(undefined)}>
          {me.demo ? (
            <p>Use a registered account for sharing.</p>
          ) : (
            <>
              <p>
                Anyone with this link can view{" "}
                {share.value === "chat"
                  ? "this question and answer"
                  : "the extracted document text"}{" "}
                until expiry or revocation.
              </p>
              <label>
                Days (1–30)
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={share.days}
                  onChange={(e) =>
                    sharing({ ...share, days: Number(e.target.value) })
                  }
                />
              </label>
              <input
                type="password"
                placeholder="Optional link password"
                onChange={(e) =>
                  sharing({ ...share, password: e.target.value })
                }
              />
              <button
                className="accent"
                onClick={async () => {
                  const r = await act("link", share);
                  if (r.link)
                    sharing({
                      ...share,
                      url: location.origin + "/?share=" + r.link,
                    });
                  else alert(r.error);
                }}
              >
                Create link
              </button>
              {share.url && (
                <input
                  readOnly
                  value={share.url}
                  onClick={(e) => e.currentTarget.select()}
                />
              )}
              {share.value === "document" && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const f = e.currentTarget;
                    const r = await act("invite", {
                      id: share.id,
                      value: f.email.value,
                      text: f.roleChoice.value,
                    });
                    if (r.error) alert(r.error);
                    else {
                      sharing(undefined);
                      notify("Shared in the member’s inbox");
                    }
                  }}
                >
                  <h3>Invite a verified member</h3>
                  <input
                    required
                    placeholder="Member email"
                    type="email"
                    name="email"
                  />
                  <select name="roleChoice">
                    <option>Viewer</option>
                    <option value="Editor">Editor · comment</option>
                  </select>
                  <button className="outline">Invite</button>
                </form>
              )}
            </>
          )}
        </Overlay>
      )}
    </div>
  );
}
const languages = [
  "Auto",
  "English",
  "Bosnian",
  "German",
  "Croatian",
  "Serbian",
  "Spanish",
  "French",
].map((x) => <option key={x}>{x}</option>);
const lengths = ["Brief", "Standard", "Detailed"].map((x) => (
  <option key={x}>{x}</option>
));
function saveFile(blob: Blob, name: string) {
  const a = document.createElement("a");
  const u = URL.createObjectURL(blob);
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1500);
}
function LibraryView({
  docs,
  act,
  preview,
  start,
  download,
  shareBox,
  token,
  load,
  folders,
  addSample,
}: {
  docs: Doc[];
  act: Act;
  preview: Function;
  start: Function;
  download: Function;
  shareBox: Function;
  token: string;
  load: Function;
  folders: Data[];
  addSample: Function;
}) {
  const [tab, set] = state("All"),
    [q, query] = state(""),
    [sort, order] = state("Newest"),
    [grid, toggle] = state(false),
    [folder, path] = state(""),
    [selected, select] = state<string[]>([]),
    [warning, fail] = state("");
  const paths = Array.from(
    new Set(
      [
        ...folders.map((x) => String(x.name)),
        ...docs.map((x) => x.folder),
      ].filter(Boolean),
    ),
  ).sort();
  const rows = docs
    .filter(
      (d) =>
        d.trashed === (tab === "Trash") &&
        (tab !== "Favorites" || d.favorite) &&
        (!folder || d.folder === folder || d.folder.startsWith(folder + "/")) &&
        (d.name + " " + d.tags).toLowerCase().includes(q.toLowerCase()),
    )
    .sort((a, b) =>
      sort === "Name"
        ? a.name.localeCompare(b.name)
        : sort === "Size"
          ? b.size - a.size
          : b.createdAt.localeCompare(a.createdAt),
    );
  async function batch(ids: string[], name: string) {
    const value =
      name === "move"
        ? prompt(
            "Folder path, e.g. University/Databases. Leave empty for root.",
            folder,
          )
        : "";
    if (
      value === null ||
      (name === "delete" &&
        !confirm(
          "Permanently delete the selected files and associated answers?",
        ))
    )
      return;
    try {
      for (const id of ids) {
        if (name === "delete")
          await api("documents/" + id, token, undefined, "DELETE");
        else await api("action", token, { id, action: name, value });
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      select([]);
      await load();
    }
  }
  return (
    <div className="box">
      <div className="row">
        {["All", "Favorites", "Trash"].map((t) => (
          <button
            className={t === tab ? "active4" : ""}
            key={t}
            onClick={() => {
              set(t);
              select([]);
              path("");
            }}
          >
            {t}
          </button>
        ))}
        <button className="outline" onClick={() => toggle(!grid)}>
          {grid ? "List" : "Grid"}
        </button>
        <button
          onClick={() => {
            const value = prompt("Folder path", folder ? folder + "/" : "");
            if (value) act("folder", { value });
          }}
        >
          <Folder />
          New folder
        </button>
      </div>
      <div className="row">
        <input
          className="grow"
          placeholder="Filter by name or tag"
          onChange={(e) => {
            query(e.target.value);
            select([]);
          }}
        />
        <select
          value={folder}
          onChange={(e) => {
            path(e.target.value);
            select([]);
          }}
        >
          <option value="">All folders</option>
          {paths.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <select value={sort} onChange={(e) => order(e.target.value)}>
          <option>Newest</option>
          <option>Name</option>
          <option>Size</option>
        </select>
      </div>
      {warning && <p>{warning}</p>}
      {rows.length > 0 && (
        <div className="row">
          <button
            onClick={() => select(selected.length ? [] : rows.map((d) => d.id))}
          >
            {selected.length ? "Clear selection" : "Select all"}
          </button>
          {!!selected.length && (
            <>
              {tab !== "Trash" && (
                <button onClick={() => batch(selected, "move")}>Move</button>
              )}
              <button
                onClick={() =>
                  batch(selected, tab === "Trash" ? "restore" : "trash")
                }
              >
                {tab === "Trash" ? "Restore" : "Trash"} ({selected.length})
              </button>
              {tab === "Trash" && (
                <button onClick={() => batch(selected, "delete")}>
                  Delete forever
                </button>
              )}
            </>
          )}
        </div>
      )}
      <div className={grid ? "grid4" : ""}>
        {rows.map((d) => (
          <article key={d.id} className="line4">
            <input
              aria-label={"Select " + d.name}
              type="checkbox"
              checked={selected.includes(d.id)}
              onChange={() =>
                select(
                  selected.includes(d.id)
                    ? selected.filter((x) => x !== d.id)
                    : [...selected, d.id],
                )
              }
            />
            <button
              className="grow fileName"
              disabled={d.trashed}
              onClick={() => preview(d.id)}
            >
              {d.name}
              <small>
                {size(d.size)} · {date(d.createdAt)} · {d.language} {d.folder}{" "}
                {d.tags}
              </small>
            </button>
            <div className="row">
              {d.trashed ? (
                <>
                  <button onClick={() => act("restore", { id: d.id })}>
                    Restore
                  </button>
                  <button onClick={() => batch([d.id], "delete")}>
                    Delete
                  </button>
                </>
              ) : (
                <>
                  <button
                    title="Favorite"
                    onClick={() => act("favorite", { id: d.id })}
                  >
                    <Star fill={d.favorite ? "orange" : "none"} />
                  </button>
                  <button title="Ask AI" onClick={() => start(d.id)}>
                    <MessagesSquare />
                  </button>
                  <button title="Download" onClick={() => download(d)}>
                    <Download />
                  </button>
                  <button title="Share" onClick={() => shareBox(d.id)}>
                    <Share2 />
                  </button>
                  <select
                    value=""
                    aria-label={"Actions for " + d.name}
                    onChange={(e) => {
                      const a = e.target.value;
                      if (a === "move" || a === "trash") batch([d.id], a);
                      else {
                        const value = prompt(
                          a,
                          a === "rename" ? d.name : d.tags,
                        );
                        if (value != null) act(a, { id: d.id, value });
                      }
                    }}
                  >
                    <option value="" disabled>
                      More
                    </option>
                    <option value="rename">Rename</option>
                    <option value="tags">Edit tags</option>
                    <option value="move">Move</option>
                    <option value="trash">Trash</option>
                  </select>
                </>
              )}
            </div>
          </article>
        ))}
      </div>
      {!rows.length && <p>No matching files.</p>}
      <button className="outline" onClick={() => addSample()}>
        Load sample document
      </button>
    </div>
  );
}
function Account({
  me,
  act,
  token,
  notify,
  ui,
  locale,
  lang,
  language,
  detail,
  level,
  signout,
}: Data) {
  const [name, set] = state(me.name),
    [avatar, pic] = state(me.avatar),
    [flow, otp] = state<Data>(),
    [pwd, password] = state("");
  async function security(action: string, value = "", current = "") {
    const r = await act(action, { value, password: current });
    if (r.challenge)
      otp({ action, value, password: current, challenge: r.challenge });
    else if (!r.error) notify("Account updated");
  }
  return (
    <>
      <h1>Account</h1>
      <div className="cols4">
        <article className="box">
          <h2>Profile</h2>
          <p>
            {me.email} · {me.emailConfirmed ? "Verified" : "Unverified"}
          </p>
          <input
            value={name}
            onChange={(e) => set(e.target.value)}
            maxLength={100}
          />
          <label>
            Profile photo
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f || f.size > 5000000) return;
                const img = await createImageBitmap(f);
                const canvas = document.createElement("canvas");
                canvas.width = canvas.height = 180;
                const n = Math.min(img.width, img.height);
                canvas
                  .getContext("2d")!
                  .drawImage(
                    img,
                    (img.width - n) / 2,
                    (img.height - n) / 2,
                    n,
                    n,
                    0,
                    0,
                    180,
                    180,
                  );
                pic(canvas.toDataURL("image/jpeg", 0.84));
                img.close();
              }}
            />
          </label>
          <button
            className="accent"
            onClick={async () => {
              const r = await act("profile", { value: name, text: avatar });
              if (!r.error) notify("Profile saved");
            }}
          >
            Save profile
          </button>
          <button
            onClick={async () =>
              saveFile(
                new Blob(
                  [JSON.stringify(await api("export", token), null, 2)],
                  { type: "application/json" },
                ),
                "DocuMind-data.json",
              )
            }
          >
            Export account data
          </button>
        </article>
        <article className="box">
          <h2>Preferences</h2>
          <label>
            Navigation language
            <select value={ui} onChange={(e) => locale(e.target.value)}>
              <option value="en">English</option>
              <option value="bs">Bosanski</option>
              <option value="de">Deutsch</option>
            </select>
          </label>
          <label>
            Answer language
            <select value={lang} onChange={(e) => language(e.target.value)}>
              {languages}
            </select>
          </label>
          <label>
            Length
            <select value={detail} onChange={(e) => level(e.target.value)}>
              {lengths}
            </select>
          </label>
          <button
            className="accent"
            onClick={async () => {
              await act("preferences", {
                text: JSON.stringify({ ui, lang, detail }),
              });
              notify("Preferences saved");
            }}
          >
            Save preferences
          </button>
        </article>
      </div>
      {!me.demo && (
        <article className="box">
          <h2>Security</h2>
          <p>
            Use password recovery to set a password if you joined with Google.
          </p>
          <input
            type="password"
            autoComplete="current-password"
            placeholder="Current password"
            value={pwd}
            onChange={(e) => password(e.target.value)}
          />
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = e.currentTarget;
              const r = await act("password", {
                password: pwd,
                text: f.newpw.value,
              });
              if (!r.error) {
                notify("Password changed");
                password("");
                f.reset();
              }
            }}
          >
            <input
              type="password"
              name="newpw"
              autoComplete="new-password"
              placeholder="New password"
              minLength={10}
              required
            />
            <button className="outline">Update password</button>
          </form>
          {!me.google && (
            <button
              onClick={() => {
                const v = prompt("New email");
                if (v) security("email", v, pwd);
              }}
            >
              Change email
            </button>
          )}
          <button className="outline" onClick={() => security("twoStep")}>
            {me.twoStep ? "Disable" : "Enable"} email code on every login
          </button>
          <button
            className="red4"
            onClick={() => {
              if (
                confirm(
                  "Permanently delete your account and all files? A verification code is required.",
                )
              )
                security("deleteAccount");
            }}
          >
            Delete account
          </button>
          {flow && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const r = await act(flow.action, {
                  ...flow,
                  code: e.currentTarget.otp.value,
                });
                if (!r.error) {
                  otp(undefined);
                  notify("Account updated");
                }
              }}
            >
              <input
                required
                name="otp"
                placeholder="Code from email"
                pattern="[0-9]{6}"
              />
              <button className="accent">Confirm {flow.action}</button>
              <button type="button" onClick={() => otp(undefined)}>
                Cancel
              </button>
            </form>
          )}
        </article>
      )}
      <article className="box">
        <h2>Active sessions</h2>
        {me.items
          .filter((x: Data) => x.kind === "session")
          .map((x: Data) => (
            <div key={x.id} className="line4">
              <small>
                {date(x.created)} · {x.name}
              </small>
              {x.id === me.session ? (
                <b>Current</b>
              ) : (
                <button onClick={() => act("remove", { id: x.id })}>
                  Revoke
                </button>
              )}
            </div>
          ))}
        <button className="outline" onClick={() => act("logoutAll")}>
          Sign out everywhere
        </button>
      </article>
    </>
  );
}
