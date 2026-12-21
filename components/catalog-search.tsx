"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Catalog, Entity, InputKind } from "../lib/model.ts";
import { kindNames } from "../lib/model.ts";
import { reveal } from "../lib/transitions";
import { Icon } from "./icon";

export const catalogTypes = { Role: "Roles", Course: "Courses", Concept: "Concepts" } as const;

export function CatalogSearch({ catalog, category, choose }: {
  catalog: Catalog | null; category: InputKind; choose: (entity: Entity) => void;
}) {
  const [tab, setTab] = useState<InputKind | "All">(category);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const list = useId();
  const field = useRef<HTMLInputElement>(null);
  const term = query.trim().toLowerCase();
  const results = (catalog?.entities ?? []).filter((node) =>
    (tab === "All" || tab === node.kind) &&
    (!term || `${node.name} ${node.id} ${node.properties.name_id ?? ""}`.toLowerCase().includes(term)));

  useEffect(() => { if (active >= 0) document.getElementById(`${list}-${active}`)?.scrollIntoView({ block: "nearest" }); }, [active, list]);

  function pick(node: Entity) {
    choose(node);
    setQuery("");
    setOpen(false);
    setActive(-1);
  }

  return <div className="catalog-search" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setActive(-1); }
  }}>
    <div className="catalog-input glass-surface">
      <Icon name="search" size={18} />
      <div className="catalog-field">
      <label htmlFor={`${list}-field`}>Search the knowledge graph</label>
      <input id={`${list}-field`} ref={field} type="search" role="combobox" autoComplete="off"
        aria-expanded={open} aria-controls={open ? list : undefined} aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 && results[active] ? `${list}-${active}` : undefined}
        value={query} placeholder="Roles, courses, or concepts" onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(event) => { setQuery(event.target.value); setTab("All"); setActive(-1); setOpen(true); }}
        onKeyDown={(event) => {
          if (event.key === "Escape") { setOpen(false); setActive(-1); return; }
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            if (results.length) setActive((index) => event.key === "ArrowDown" ?
              (index + 1) % results.length : index < 1 ? results.length - 1 : index - 1);
          }
          if (event.key === "Enter" && open && results[Math.max(active, 0)]) {
            event.preventDefault();
            pick(results[Math.max(active, 0)]);
          }
        }} />
      </div>
      {query && <button type="button" aria-label="Clear search" className="graph-control" onClick={() => {
        setQuery(""); setActive(-1); field.current?.focus();
      }}><Icon name="close" size={15} /></button>}
    </div>
    <AnimatePresence>
      {open && <motion.div className="catalog-popover glass-surface" initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={reveal}>
        <div className="catalog-tabs" role="group" aria-label="Catalog category">
          {(["All", ...Object.keys(catalogTypes)] as const).map((kind) =>
            <button type="button" key={kind} aria-pressed={tab === kind} onClick={() => {
              setTab(kind as InputKind | "All"); setActive(-1); field.current?.focus();
            }}>{kind === "All" ? "All" : catalogTypes[kind as InputKind]}</button>)}
        </div>
        <ul id={list} role="listbox" aria-label="Search results" className="catalog-options">
          {results.map((node, index) => <li key={node.key} id={`${list}-${index}`}
              role="option" aria-selected={active === index}
              onPointerDown={(event) => event.preventDefault()} onClick={() => pick(node)}>
              <span>{node.name}</span><small>{kindNames[node.kind]}</small>
            </li>)}
        </ul>
        {!catalog && <p className="catalog-message" role="status">Loading catalog…</p>}
        {catalog && !results.length && <p className="catalog-message" role="status">No matching entities.</p>}
      </motion.div>}
    </AnimatePresence>
  </div>;
}
