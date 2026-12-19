"use client";
import { useState } from "react";
import {
  BookOpen,
  Plus,
  FileText,
  ArrowUpRight,
  Trash2,
  Save,
  Library,
} from "lucide-react";
import { useWork } from "./provider";
import { Busy, Empty, Status } from "./ui";
import { useEditor, useRemove } from "./editor";
import { day } from "@/lib/types";
function AddSource() {
  const { mutate, close } = useWork();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="form-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const url = String(f.get("source")).trim();
        if (!/^https?:\/\//i.test(url)) {
          setErr("Use a valid http or https source URL.");
          return;
        }
        setErr("");
        setBusy(true);
        try {
          await mutate(
            {
              action: "save",
              entry: {
                kind: "note",
                title: f.get("title"),
                body: f.get("excerpt"),
                category: "Research source",
                date: day(),
                meta: { sourceUrl: url },
              },
            },
            "Research source saved.",
          );
          close();
        } catch (e) {
          setErr((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <p className="dialog-copy">
        Save a source you have reviewed. Nexora keeps your excerpt and reference
        together; it does not claim to have retrieved or verified the page.
      </p>
      <label>
        Source title
        <input
          name="title"
          required
          minLength={2}
          maxLength={180}
          placeholder="Title of the article, paper, or reference"
        />
      </label>
      <label>
        Reference URL
        <input
          name="source"
          type="url"
          required
          maxLength={1800}
          placeholder="https://…"
        />
      </label>
      <label>
        Excerpt or research notes
        <textarea
          name="excerpt"
          required
          minLength={15}
          maxLength={10000}
          rows={5}
          placeholder="Paste a relevant excerpt or write your own source notes…"
        />
      </label>
      {err && <p className="form-error">{err}</p>}
      <button className="button primary" disabled={busy}>
        {busy ? (
          <Busy />
        ) : (
          <>
            <Save size={14} />
            Save source
          </>
        )}
      </button>
    </form>
  );
}
export function ResearchNotebook() {
  const { data, open } = useWork();
  const edit = useEditor();
  const remove = useRemove();
  const sources = data.entries.filter(
    (e) => e.kind === "note" && e.category === "Research source",
  );
  const [chosen, setChosen] = useState<string[]>([]);
  const selected = sources.filter((s) => chosen.includes(s.id));
  function report() {
    const body = `Research brief · ${day()}\n\nSource comparison\n${selected.map((s, i) => `\n[${i + 1}] ${s.title}\n${s.body}`).join("\n")}\n\nReflection\n• What do these sources agree on?\n• Where do their methods or conclusions differ?\n• What evidence is still missing?\n\nReferences\n${selected.map((s, i) => `[${i + 1}] ${s.title} — ${String(s.meta.sourceUrl || "Reference not provided")}`).join("\n")}\n\nCompiled from your saved source notes. Excerpts have not been independently verified.`;
    edit("note", undefined, {
      title: "Research brief: " + selected[0].title.slice(0, 75),
      body,
      category: "Research report",
    });
  }
  return (
    <section className="panel research-panel">
      <div className="panel-heading">
        <h2>
          <Library size={17} className="text-blue" />
          Research notebook
        </h2>
        <button
          className="text-link"
          onClick={() => open("Add research source", <AddSource />)}
        >
          <Plus size={13} />
          Add source
        </button>
      </div>
      {sources.length ? (
        <>
          <p className="section-description">
            Select sources to compile a structured brief with references.
          </p>
          {sources.map((s) => (
            <div className="research-row" key={s.id}>
              <input
                type="checkbox"
                aria-label={"Include " + s.title}
                checked={chosen.includes(s.id)}
                onChange={(e) =>
                  setChosen((last) =>
                    e.target.checked
                      ? [...last, s.id]
                      : last.filter((x) => x !== s.id),
                  )
                }
              />
              <div>
                <button onClick={() => edit("note", s)}>{s.title}</button>
                {/^https?:\/\//i.test(String(s.meta.sourceUrl || "")) && (
                  <a
                    href={String(s.meta.sourceUrl)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Source reference
                    <ArrowUpRight size={10} />
                  </a>
                )}
              </div>
              <button
                className="icon-button"
                aria-label={"Remove research source " + s.title}
                onClick={() => remove(s)}
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
          <div className="form-actions">
            <button
              className="button secondary small"
              disabled={!selected.length}
              onClick={report}
            >
              <FileText size={13} />
              Compile brief ({selected.length})
            </button>
          </div>
        </>
      ) : (
        <div className="research-empty">
          <BookOpen size={20} />
          <div>
            <strong>Keep the evidence with the idea.</strong>
            <p>
              Collect source notes, compare references, and turn your research
              into a structured brief.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
