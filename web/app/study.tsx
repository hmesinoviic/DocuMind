import { useState, useEffect } from "react";
import type { Data, Doc, Run, Act } from "./studio";
type Card = { q: string; choices: string[]; correct: number; why: string };
type Deck = {
  cards: Card[];
  type: string;
  best: number;
  attempts: number;
  missed: number[];
  score: number;
};
const types = ["Multiple choice", "True or false", "Flashcards", "Mock exam"];
function parse(text: string): Card[] {
  const cards = JSON.parse(
    text.slice(text.indexOf("["), text.lastIndexOf("]") + 1),
  );
  if (
    !Array.isArray(cards) ||
    !cards.length ||
    cards.some(
      (c) =>
        typeof c?.q !== "string" ||
        typeof c.why !== "string" ||
        !Array.isArray(c.choices) ||
        !c.choices.every((v: unknown) => typeof v === "string") ||
        !Number.isInteger(c.correct) ||
        !c.choices[c.correct],
    )
  )
    throw Error("The model returned an incomplete set. Try fewer questions.");
  return cards;
}
export function Study({
  docs,
  run,
  act,
  decks,
  busy,
}: {
  docs: Doc[];
  run: Run;
  act: Act;
  decks: Data[];
  busy: boolean;
}) {
  const [doc, choose] = useState(""),
    [kind, mode] = useState(types[0]),
    [n, count] = useState(5),
    [level, difficulty] = useState("Medium"),
    [error, warn] = useState(""),
    [note, notes] = useState(""),
    [active, set] = useState<Data>(),
    [index, next] = useState(0),
    [picks, pick] = useState<number[]>([]),
    [flip, show] = useState(false),
    [items, order] = useState<number[]>([]);
  const id = doc || docs[0]?.id;
  const deck: Deck = active?.deck,
    card = deck?.cards[items[index]];
  const start = (d: Deck, meta: Data, wrong = false) => {
    set({ ...meta, deck: d });
    order(wrong ? d.missed : d.cards.map((_, i) => i));
    pick([]);
    next(0);
    show(false);
    warn("");
  };
  async function generate(task: string) {
    warn("");
    notes("");
    try {
      const q =
        task === "set"
          ? "Create " +
            n +
            " " +
            level +
            " " +
            kind +
            ' items. Return only a JSON array, no Markdown or citations. Each item must be {"q":"question","choices":["option A","option B"],"correct":0,"why":"brief explanation"}. Zero-based correct index. Use ' +
            (kind === "True or false"
              ? "true and false"
              : kind === "Flashcards"
                ? "one answer, index 0"
                : "four options") +
            ". Keep each item under 55 words."
          : task;
      const result = await run(task === "set" ? "cards" : "study", q, id, {
        thread: crypto.randomUUID(),
        silent: true,
      });
      if (!result.answer) return;
      if (task !== "set") {
        notes(result.answer);
        return;
      }
      const d: Deck = {
        cards: parse(result.answer).slice(0, n),
        type: kind,
        best: 0,
        attempts: 0,
        missed: [],
        score: 0,
      };
      const title = kind + " · " + docs.find((x) => x.id === id)?.name;
      const r = await act("deck", {
        id,
        value: title,
        text: JSON.stringify(d),
      });
      if (!r.error) start(d, { name: title, target: id, id: r.deckId });
    } catch (e) {
      warn((e as Error).message);
    }
  }
  async function finish() {
    const missed = items.filter((i, j) => deck.cards[i].correct !== picks[j]);
    const score = Math.round((1 - missed.length / items.length) * 100);
    const d = {
      ...deck,
      missed,
      score,
      best: Math.max(score, deck.best),
      attempts: deck.attempts + 1,
    };
    const r = await act("deck", {
      id: active!.target,
      target: active!.id,
      value: active!.name,
      text: JSON.stringify(d),
    });
    if (!r.error) {
      set({ ...active, deck: d });
      next(items.length);
    }
  }
  if (active)
    return (
      <article className="box">
        <div className="row apart">
          <h2>{active.name}</h2>
          <button onClick={() => set(undefined)}>Close</button>
        </div>
        {card ? (
          <>
            <small>
              Question {index + 1} of {items.length}
            </small>
            <progress max={items.length} value={index + 1} />
            <h2>{card.q}</h2>
            {deck.type === "Flashcards" ? (
              !flip ? (
                <button className="accent" onClick={() => show(true)}>
                  Reveal answer
                </button>
              ) : (
                <>
                  <p>{card.choices[card.correct]}</p>
                  <button
                    disabled={picks[index] != null}
                    onClick={() => pick([...picks, card.correct])}
                  >
                    Got it
                  </button>
                  <button
                    disabled={picks[index] != null}
                    onClick={() => pick([...picks, -1])}
                  >
                    Review again
                  </button>
                </>
              )
            ) : (
              card.choices.map((c, i) => (
                <button
                  className={
                    "line4 " +
                    (picks[index] != null
                      ? card.correct === i
                        ? "good4"
                        : picks[index] === i
                          ? "red4"
                          : ""
                      : "")
                  }
                  key={i}
                  disabled={picks[index] != null}
                  onClick={() => pick([...picks, i])}
                >
                  {String.fromCharCode(65 + i)} · {c}
                </button>
              ))
            )}
            {picks[index] != null && (
              <>
                <p>
                  {picks[index] === card.correct ? "Correct" : "Review"} ·{" "}
                  {card.why}
                </p>
                <button
                  className="accent"
                  onClick={() => {
                    show(false);
                    if (index + 1 === items.length) finish();
                    else next(index + 1);
                  }}
                >
                  {index + 1 === items.length ? "Finish" : "Next question"}
                </button>
              </>
            )}
          </>
        ) : (
          <>
            <h1>{deck.score}%</h1>
            <p>
              {deck.missed.length} to review · Best {deck.best}%
            </p>
            <button onClick={() => start(deck, active)}>Try again</button>
            {deck.missed.length > 0 && (
              <button
                className="accent"
                onClick={() => start(deck, active, true)}
              >
                Review mistakes
              </button>
            )}
          </>
        )}
      </article>
    );
  return (
    <>
      <h1>Study studio</h1>
      <div className="box">
        <h2>Build a practice set</h2>
        <select value={id || ""} onChange={(e) => choose(e.target.value)}>
          {docs.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <div className="row">
          <select value={kind} onChange={(e) => mode(e.target.value)}>
            {types.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select value={level} onChange={(e) => difficulty(e.target.value)}>
            {["Easy", "Medium", "Hard"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select value={n} onChange={(e) => count(+e.target.value)}>
            {[3, 5, 8, 10].map((x) => (
              <option value={x} key={x}>
                {x} questions
              </option>
            ))}
          </select>
          <button
            className="accent"
            disabled={!id || busy}
            onClick={() => generate("set")}
          >
            Generate
          </button>
        </div>
        <small>
          {id
            ? "Based on sampled passages. Check AI-generated answers against the original."
            : "Upload a document first."}
        </small>
        <div className="row">
          {[
            "Create a seven-day study plan",
            "Write structured revision notes",
          ].map((q) => (
            <button
              className="outline"
              disabled={!id || busy}
              key={q}
              onClick={() => generate(q)}
            >
              {q}
            </button>
          ))}
        </div>
        {error && <p className="red4">{error}</p>}
        {note && <p style={{ whiteSpace: "pre-wrap" }}>{note}</p>}
      </div>
      <div className="box">
        <h2>Saved sets</h2>
        {decks.map((x) => {
          let d: Deck;
          try {
            d = JSON.parse(x.body);
            if (!Array.isArray(d.cards)) return null;
          } catch {
            return null;
          }
          return (
            <div className="line4" key={x.id}>
              <button className="grow" onClick={() => start(d, x)}>
                {x.name} · {d.cards.length} cards · {d.attempts} attempts · Best{" "}
                {d.best}%
              </button>
              <button onClick={() => act("remove", { id: x.id })}>
                Delete
              </button>
            </div>
          );
        })}
        {!decks.length && <small>Complete a set to track your progress.</small>}
      </div>
    </>
  );
}
