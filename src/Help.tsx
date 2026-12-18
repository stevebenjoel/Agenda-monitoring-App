import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Search,
  CircleHelp,
  ChevronDown,
} from "lucide-react";
import entries from "./help.json";
import "./help.css";

const destinations: Record<string, string> = {
  "/countries": "Africa atlas",
  "/opportunities": "Development gaps",
  "/compare": "Compare countries",
  "/ask": "Ask AI",
  "/account": "My account",
  "/admin": "Administration",
  "/account/developer": "Developer portal",
  "/account/billing": "Plans and billing",
  "/account/notifications": "Notifications",
  "/press": "Press room",
  "/hall-of-fame": "Hall of Fame",
  "/": "Homepage",
};
const categories = [...new Set(entries.map((e) => e.category))];
const target = new URLSearchParams(location.search).get("topic");
const initial = entries.find((e) => e.id === target);
export default function Help({ faq }: { faq: boolean }) {
  const [query, search] = useState("");
  const [category, select] = useState("");
  const [topic, focus] = useState(initial);
  const words = query.trim().toLowerCase().split(/\s+/);
  const found = entries.filter((e) => {
    const text = [e.title, e.category, e.question, e.answer, ...e.steps]
      .join(" ")
      .toLowerCase();
    return (
      (!topic || topic === e) &&
      (!category || category === e.category) &&
      words.every((word) => text.includes(word))
    );
  });
  function clearTopic() {
    if (topic) {
      focus(undefined);
      history.replaceState(null, "", location.pathname);
    }
  }
  function reset() {
    clearTopic();
    select("");
    search("");
  }
  const link = topic ? "?topic=" + topic.id : "";
  return (
    <div className="helpCenter">
      <div className="helpTools">
        <nav aria-label="Help pages">
          <a href={"/faq" + link} aria-current={faq ? "page" : undefined}>
            <CircleHelp size={18} /> FAQ
          </a>
          <a
            href={"/documentation" + link}
            aria-current={!faq ? "page" : undefined}
          >
            <BookOpen size={18} /> Documentation
          </a>
        </nav>
        <label>
          <Search size={19} />
          <input
            type="search"
            aria-label="Search help"
            placeholder="Search by topic or keyword"
            value={query}
            onChange={(e) => {
              clearTopic();
              search(e.target.value);
            }}
          />
        </label>
      </div>
      <div className="helpLayout">
        <nav aria-label="Help topics" className="helpCategories">
          {["", ...categories].map((c) => (
            <button
              key={c}
              aria-pressed={!topic && category === c}
              onClick={() => {
                clearTopic();
                select(c);
              }}
            >
              {c || "All topics"}
              <span>
                {entries.filter((e) => !c || e.category === c).length}
              </span>
            </button>
          ))}
        </nav>
        <div className="helpBody">
          <div className="helpStatus">
            <span role="status">
              {found.length} {faq ? "question" : "guide"}
              {found.length !== 1 ? "s" : ""}
              {category ? " in " + category : ""}
            </span>
            {(query || category || topic) && (
              <button onClick={reset}>Show all topics</button>
            )}
          </div>
          {!found.length && (
            <p>
              Try a shorter term such as “map”, “award” or “email”, or clear
              your filters.
            </p>
          )}
          {categories.map((c) => {
            const group = found.filter((e) => e.category === c);
            return (
              group.length > 0 && (
                <section key={c}>
                  <h2>{c}</h2>
                  {group.map((e) => (
                    <details
                      className="helpEntry"
                      key={e.id}
                      open={!!topic || found.length === 1}
                    >
                      <summary>
                        {faq ? e.question : e.title}
                        <ChevronDown aria-hidden="true" size={19} />
                      </summary>
                      {faq ? (
                        <p>{e.answer}</p>
                      ) : (
                        <ol>
                          {e.steps.map((step) => (
                            <li key={step}>{step}</li>
                          ))}
                        </ol>
                      )}
                      <div className="helpLinks">
                        <a
                          href={
                            (faq ? "/documentation" : "/faq") + "?topic=" + e.id
                          }
                        >
                          {faq ? "Guide · " + e.title : "Related FAQ"}{" "}
                          <ArrowRight size={15} />
                        </a>
                        <a href={e.path}>
                          Open{" "}
                          {destinations[e.path] ??
                            e.path[1].toUpperCase() + e.path.slice(2)}{" "}
                          ↗
                        </a>
                      </div>
                    </details>
                  ))}
                </section>
              )
            );
          })}
        </div>
      </div>
    </div>
  );
}
