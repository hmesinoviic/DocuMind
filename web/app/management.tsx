import { useState, useEffect } from "react";
import { api, type Data, date, size } from "./studio";
export function Admin({ token }: { token: string }) {
  const [d, set] = useState<Data>(),
    [tab, open] = useState("Analytics"),
    [q, search] = useState(""),
    [message, info] = useState(""),
    [config, edit] = useState<Data>({});
  const [span, period] = useState(14);
  const [metric, selectMetric] = useState("Questions");
  async function refresh() {
    try {
      const r = await api("manage", token);
      set(r);
      edit(r.settings);
    } catch (e) {
      info((e as Error).message);
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  async function command(action: string, id: string, value = "") {
    if (!confirm("Confirm " + action + " " + value.slice(0, 50) + "?")) return;
    try {
      await api("manage", token, { action, id, value });
      info("Saved");
      await refresh();
    } catch (e) {
      info((e as Error).message);
    }
  }
  if (!d) return <p>{message || "Reading platform metrics…"}</p>;
  const users: Data[] = d.users,
    events: Data[] = d.events,
    usage: Data[] = d.usage;
  const total = (key: string) => usage.reduce((s, x) => s + x[key], 0);
  const now = Date.now(),
    days = (x: string) => Math.floor((now - Date.parse(x)) / 86400000);
  const trend = Array.from(
    { length: 14 },
    (_, i) => users.filter((x) => days(x.createdAt) === 13 - i).length,
  );
  const daily = Array.from({ length: span }, (_, i) => {
    const time = new Date(now);
    time.setDate(time.getDate() - span + 1 + i);
    const key = time.toDateString();
    const items = usage.filter(
      (x) => new Date(x.createdAt).toDateString() === key,
    );
    const value =
      metric === "Questions"
        ? items.length
        : metric === "Tokens"
          ? items.reduce((sum, u) => sum + u.tokens, 0)
          : new Set(items.map((x) => x.ownerId)).size;
    return {
      date: time.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      }),
      value,
    };
  });
  const peak = Math.max(1, ...daily.map((x) => x.value));
  const account = (id: string) =>
    users.find((u) => u.id === id)?.email || "Removed";
  const email = (x: Data) => account(x.ownerId);
  return (
    <>
      <div className="row apart">
        <h1>Administration</h1>
        <button onClick={refresh}>Refresh</button>
      </div>
      <div className="row">
        {["Analytics", "Users", "Storage", "Support", "Settings", "Audit"].map(
          (x) => (
            <button
              key={x}
              className={tab === x ? "active4" : ""}
              onClick={() => {
                open(x);
                info("");
              }}
            >
              {x}
            </button>
          ),
        )}
      </div>
      {message && <p className="banner4">{message}</p>}
      {tab === "Analytics" && (
        <>
          <div className="metric4">
            {Object.entries({
              Accounts: users.length,
              "New · 24 h": users.filter((u) => days(u.createdAt) < 1).length,
              "Signed in · 24 h": users.filter((u) => days(u.lastLogin) < 1)
                .length,
              "Signed in · 30 d": users.filter((u) => days(u.lastLogin) < 30)
                .length,
              "Questions · 30 d": usage.length,
              "Est. tokens": total("tokens"),
              "Est. cost €": (
                (total("tokens") * config.perMillion) /
                1e6
              ).toFixed(3),
              "Avg. response":
                Math.round(total("duration") / (usage.length || 1)) + " ms",
              Helpful: usage.filter((x) => x.rating > 0).length,
              "Not helpful": usage.filter((x) => x.rating < 0).length,
              Pro: users.filter((x) => x.plan === "Pro").length,
              Premium: users.filter((x) => x.plan === "Premium").length,
            }).map(([k, v]) => (
              <div key={k} className="box">
                <small>{k}</small>
                <h2>{v}</h2>
              </div>
            ))}
          </div>
          <section className="box">
            <div className="row apart">
              <h2>Workspace activity</h2>
              <div className="row">
                <select
                  aria-label="Metric"
                  value={metric}
                  onChange={(e) => selectMetric(e.target.value)}
                >
                  {["Questions", "Tokens", "Active users"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <select
                  aria-label="Range"
                  value={span}
                  onChange={(e) => period(+e.target.value)}
                >
                  {[7, 14, 30].map((n) => (
                    <option key={n} value={n}>
                      {n} days
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div
              className="bars41"
              role="img"
              aria-label={
                metric +
                " per day. " +
                daily.map((x) => x.date + " " + x.value).join(", ")
              }
            >
              {daily.map((x) => (
                <div
                  key={x.date}
                  title={x.date + " · " + x.value}
                  style={{
                    height: Math.max(2, (100 * x.value) / peak) + "%",
                    opacity: x.value ? 1 : 0.15,
                  }}
                />
              ))}
            </div>
            <div className="row apart">
              <small>{daily[0].date}</small>
              <small>
                Peak · {Math.max(...daily.map((x) => x.value)).toLocaleString()}
              </small>
              <small>{daily[span - 1].date}</small>
            </div>
            <details>
              <summary>View daily values</summary>
              {daily.map((x) => (
                <div className="row apart" key={x.date}>
                  <span>{x.date}</span>
                  <b>{x.value.toLocaleString()}</b>
                </div>
              ))}
            </details>
            <small>
              Based on saved conversations. Active users asked at least one
              question that day.
            </small>
          </section>
          <section className="box">
            <h2>Registrations · last 14 days</h2>
            <div className="chart4">
              {trend.map((n, i) => (
                <div
                  key={i}
                  title={new Date(
                    now - (13 - i) * 86400000,
                  ).toLocaleDateString()}
                  style={{
                    height: Math.max(6, (n / Math.max(1, ...trend)) * 92) + "%",
                  }}
                >
                  {n}
                </div>
              ))}
            </div>
            <small>
              Includes demo accounts. Tokens use a four-character estimate. Set
              a blended rate under Settings. Sandbox transactions represent no
              real revenue.
            </small>
          </section>
          <section className="box">
            <h2>Tool use · 30 days</h2>
            {Array.from(new Set(usage.map((x) => x.tool))).map((x) => (
              <p key={x}>
                {x} · {usage.filter((a) => a.tool === x).length}
              </p>
            ))}
            <a href="/api/health" target="_blank" rel="noreferrer">
              Check API, database & AI health ↗
            </a>
          </section>
        </>
      )}
      {tab === "Users" && (
        <article className="box">
          <input
            value={q}
            onChange={(e) => search(e.target.value)}
            placeholder="Filter by email, name, plan or role"
          />
          {users
            .filter((x) =>
              [x.name, x.email, x.plan, x.role]
                .join(" ")
                .toLowerCase()
                .includes(q.toLowerCase()),
            )
            .map((u) => (
              <details key={u.id}>
                <summary>
                  {u.name} · {u.email} · {u.plan} ·{" "}
                  {u.suspended ? "Suspended" : u.role}
                </summary>
                <p>
                  Joined {date(u.createdAt)} · Last login {date(u.lastLogin)} ·{" "}
                  {u.emailConfirmed ? "Verified" : "Unverified"}
                </p>
                <small>
                  {u.documents} documents · {size(u.bytes)} · {u.used} today · ~
                  {u.tokens} tokens
                </small>
                <div className="row">
                  <select
                    aria-label="Set plan"
                    value={u.plan}
                    onChange={(e) => command("plan", u.id, e.target.value)}
                  >
                    <option>Free</option>
                    <option>Pro</option>
                    <option>Premium</option>
                  </select>
                  <button onClick={() => command("reset", u.id)}>
                    Reset usage
                  </button>
                  <button onClick={() => command("suspend", u.id)}>
                    {u.suspended ? "Restore" : "Suspend"}
                  </button>
                  {!u.emailConfirmed && (
                    <button onClick={() => command("verify", u.id)}>
                      Invite to verify
                    </button>
                  )}
                  {d.root && (
                    <>
                      <button
                        onClick={() =>
                          command(
                            "role",
                            u.id,
                            u.role === "Admin" ? "Member" : "Admin",
                          )
                        }
                      >
                        Change role
                      </button>
                      <button
                        className="red4"
                        onClick={() => {
                          if (
                            prompt(
                              "Type the email to permanently delete this user and all files",
                            ) === u.email
                          )
                            command("delete", u.id, u.email);
                        }}
                      >
                        Delete
                      </button>
                    </>
                  )}
                </div>
              </details>
            ))}
        </article>
      )}
      {tab === "Storage" && (
        <section className="box">
          <h2>
            {size(users.reduce((s, x) => s + x.bytes, 0))} in original files
          </h2>
          {d.storage.map((x: Data) => (
            <p key={x.type}>
              {x.type} · {x.files} files · {size(x.bytes)}
            </p>
          ))}
          <h3>Highest storage</h3>
          {[...users]
            .sort((a, b) => b.bytes - a.bytes)
            .slice(0, 10)
            .map((u) => (
              <p key={u.id}>
                {u.email} · {size(u.bytes)}
              </p>
            ))}
        </section>
      )}
      {tab === "Support" && (
        <>
          <h2>Website inbox · {d.contacts?.length || 0}</h2>
          <small>
            Addresses are unverified. Reply opens your mail app. Closing deletes
            the message.
          </small>
          {d.contacts?.map((c: Data) => (
            <article key={c.id} className="box">
              <strong>{c.name}</strong>
              <small>{date(c.created)}</small>
              <p style={{ whiteSpace: "pre-wrap" }}>{c.body}</p>
              <div className="row apart">
                <a
                  href={
                    "mailto:" +
                    encodeURIComponent(c.name).replace("%40", "@") +
                    "?subject=DocuMind%20support"
                  }
                >
                  Reply by email ↗
                </a>
                <button onClick={() => command("resolveContact", c.id)}>
                  Close and delete
                </button>
              </div>
            </article>
          ))}
          <h2>Account requests</h2>
          {events
            .filter((x) => x.kind === "ticket")
            .map((t) => (
              <article key={t.id} className="box">
                <b>
                  {email(t)} · {t.name}
                </b>
                <p>{t.body}</p>
                {events
                  .filter((x) => x.target === t.id && x.kind === "reply")
                  .map((x) => (
                    <p key={x.id}>Reply · {x.body}</p>
                  ))}
                <div className="row">
                  <button
                    onClick={() => {
                      const v = prompt("Reply to " + email(t));
                      if (v) command("reply", t.id, v);
                    }}
                  >
                    Reply
                  </button>
                  <button onClick={() => command("close", t.id)}>
                    Close ticket
                  </button>
                </div>
              </article>
            ))}
        </>
      )}
      {tab === "Audit" && (
        <article className="box">
          <h2>Admin, billing and AI events</h2>
          {events
            .filter((x) => !["ticket", "reply"].includes(x.kind))
            .map((x) => (
              <p key={x.id}>
                {date(x.created)} · {email(x)} · {x.kind} · {x.name} {x.body}{" "}
                {x.kind === "audit" ? account(x.target) : ""}
              </p>
            ))}
        </article>
      )}
      {tab === "Settings" && (
        <form
          className="box"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api("policy", token, config);
              info("Platform updated");
              refresh();
            } catch (e) {
              info((e as Error).message);
            }
          }}
        >
          <h2>Platform controls</h2>
          <div className="cols4">
            {Object.entries(config).map(([key, v]) => (
              <label key={key}>
                {" "}
                {(
                  {
                    maxUpload: "Upload cap (MB)",
                    extensions: "Allowed file extensions",
                    perMillion: "Estimated € per million tokens",
                    free: "Free requests / day",
                    pro: "Pro requests / day",
                    premium: "Premium requests / day",
                    demoHours: "Delete demos after hours",
                    ai: "AI chat",
                    model: "Model ID (empty = default)",
                    fallback: "Fallback model ID",
                    maxTokens: "Max output tokens",
                  } as Data
                )[key] || key}
                {typeof v === "boolean" ? (
                  <input
                    type="checkbox"
                    checked={v}
                    onChange={(e) =>
                      edit({ ...config, [key]: e.target.checked })
                    }
                  />
                ) : key === "provider" ? (
                  <select
                    value={v}
                    onChange={(e) =>
                      edit({ ...config, provider: e.target.value })
                    }
                  >
                    <option>primary</option>
                    <option>secondary</option>
                  </select>
                ) : (
                  <input
                    value={v}
                    type={typeof v === "number" ? "number" : "text"}
                    step="any"
                    onChange={(e) =>
                      edit({
                        ...config,
                        [key]:
                          typeof v === "number"
                            ? Number(e.target.value)
                            : e.target.value,
                      })
                    }
                  />
                )}
              </label>
            ))}
          </div>
          <button className="accent">Save settings</button>
        </form>
      )}
    </>
  );
}
export function Billing({ token, me }: { token: string; me: Data }) {
  const [status, set] = useState("");
  async function checkout(value: string) {
    try {
      set("Contacting sandbox…");
      const r = await api("checkout", token, { value });
      if (r.pending) {
        set("Cancellation requested. Refresh after webhook confirmation.");
        return;
      }
      const w = window as any;
      if (!w.Paddle) {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement("script");
          s.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
          s.onload = () => resolve();
          s.onerror = () => reject(Error("Unable to load checkout"));
          document.head.appendChild(s);
        });
      }
      if (!w.dmCheckout) {
        w.Paddle.Environment.set("sandbox");
        w.Paddle.Initialize({ token: r.token });
        w.dmCheckout = true;
      }
      w.Paddle.Checkout.open({ transactionId: r.transaction });
      set("Refresh after completing sandbox checkout.");
    } catch (e) {
      set((e as Error).message);
    }
  }
  return (
    <>
      <h1>Plans</h1>
      <div className="banner4">
        Sandbox only. No real payments. Prices below are proposals. Provider
        quotas also apply.
      </div>
      <div className="grid4">
        {["Free", "Pro", "Premium"].map((x, i) => (
          <article key={x} className="box">
            <h3>{x}</h3>
            <h1>
              €{["0", "4.99", "9.99"][i]}
              <small> / month</small>
            </h1>
            <p>{me.plans?.[i] ?? [5, 50, 150][i]} daily AI requests</p>
            <p>
              {[5, 100, 500][i]} files ·{" "}
              {Math.min(me.maxUpload, [4, 25, 50][i])} MB each
            </p>
            <p>Study sets, chat and document tools</p>
            {x === me.plan ? (
              <span className="pill4">Current plan</span>
            ) : (
              i > 0 && (
                <button
                  disabled={!me.billing || me.demo || !!me.subscribed}
                  className="accent"
                  onClick={() => checkout(x)}
                >
                  {me.billing ? "Test checkout" : "Checkout not configured"}
                </button>
              )
            )}
          </article>
        ))}
      </div>
      {me.subscribed && (
        <button
          onClick={() =>
            confirm("End sandbox subscription now?") && checkout("Cancel")
          }
        >
          Cancel sandbox subscription
        </button>
      )}
      <p>{status}</p>
    </>
  );
}
