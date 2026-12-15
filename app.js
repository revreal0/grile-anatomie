(() => {
  "use strict";
  const QUIZ = window.QUIZ || [], CLOZE = window.CLOZE || [], PLATES = window.PLATES || {}, CAPS = window.CAPS || {};
  const KEY = "grile-anatomie-14-25-v1";
  const LET = ["A", "B", "C", "D", "E"];
  const $ = (s) => document.querySelector(s);
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) n.setAttribute(k, v === true ? "" : v);
    }
    for (const k of kids.flat()) if (k != null) n.append(k.nodeType ? k : document.createTextNode(k));
    return n;
  };

  // ---------- stare și salvare ----------
  let store = { grile: {}, img: {}, perm: {}, last: null, shuffle: false };
  try { store = Object.assign(store, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { /* stocare indisponibilă */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* ignorăm */ } };

  const caps = Object.keys(CAPS).map(Number).sort((a, b) => a - b);
  const st = { cap: caps[0], mode: "grile", idx: 0, filter: "all", list: [] };
  if (store.last && CAPS[store.last.cap]) { st.cap = store.last.cap; st.mode = store.last.mode || "grile"; }

  const itemsFor = (cap, mode) => mode === "grile" ? QUIZ.filter((q) => q.cap === cap) : CLOZE.filter((c) => c.cap === cap);
  const rec = (mode, id) => store[mode][id];
  const buildList = () => {
    const all = itemsFor(st.cap, st.mode);
    st.list = all.filter((it) => {
      const r = rec(st.mode, it.id);
      if (st.filter === "todo") return !r || !r.done;
      if (st.filter === "wrong") return r && r.done && r.res !== "ok";
      return true;
    });
    if (st.idx >= st.list.length) st.idx = Math.max(0, st.list.length - 1);
  };

  const permFor = (q) => {
    if (!store.shuffle) return [0, 1, 2, 3, 4];
    if (!store.perm[q.id]) {
      const p = [0, 1, 2, 3, 4];
      for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
      store.perm[q.id] = p; save();
    }
    return store.perm[q.id];
  };

  // ---------- capitole ----------
  const capStats = (cap) => {
    const g = itemsFor(cap, "grile"), im = itemsFor(cap, "img");
    let ok = 0, bad = 0;
    for (const q of g) { const r = store.grile[q.id]; if (r && r.done) (r.res === "ok" ? ok++ : bad++); }
    for (const c of im) { const r = store.img[c.id]; if (r && r.done) (r.res === "ok" ? ok++ : bad++); }
    return { ok, bad, total: g.length + im.length, g: g.length, im: im.length };
  };
  const renderChapters = () => {
    const nav = $("#chapters"); nav.textContent = "";
    for (const c of caps) {
      const s = capStats(c);
      const bar = el("span", { class: "bar", "aria-hidden": "true" },
        el("i", { class: "b-ok", style: `width:${(100 * s.ok) / s.total}%` }),
        el("i", { class: "b-bad", style: `width:${(100 * s.bad) / s.total}%` }));
      nav.append(el("button", {
        class: "chap", type: "button", "aria-current": c === st.cap ? "true" : "false",
        onclick: () => { st.cap = c; st.idx = 0; st.filter = "all"; $("#filter").value = "all"; closeSide(); render(true); },
      },
        el("span", { class: "chap-n", text: String(c) }),
        el("span", { class: "chap-t", text: CAPS[c] }),
        el("span", { class: "chap-meta" }, bar, el("span", { text: `${s.ok}/${s.total}` }))));
    }
  };

  // ---------- harta întrebărilor ----------
  const renderRuler = () => {
    const r = $("#ruler"); r.textContent = "";
    st.list.forEach((it, i) => {
      const x = rec(st.mode, it.id);
      const cls = x && x.done ? (x.res === "ok" ? "ok" : x.res === "part" ? "part" : "bad") : "";
      const lbl = x && x.done ? (x.res === "ok" ? "corectă" : x.res === "part" ? "parțial corectă" : "greșită") : "nerezolvată";
      r.append(el("button", {
        class: "tick " + cls, type: "button", "aria-current": i === st.idx ? "true" : "false",
        "aria-label": `Întrebarea ${i + 1}, ${lbl}`, onclick: () => { st.idx = i; render(); },
        text: x && x.done ? (x.res === "ok" ? "✓" : "✕") : String(i + 1),
      }));
    });
  };

  // ---------- grile ----------
  const gradeQ = (q, sel) => {
    const corr = q.o.map((o, i) => (o[1] ? i : -1)).filter((i) => i >= 0);
    const okSel = sel.filter((i) => corr.includes(i)).length;
    const badSel = sel.filter((i) => !corr.includes(i)).length;
    if (okSel === corr.length && badSel === 0) return "ok";
    if (q.tip === "CM" && okSel > 0 && badSel === 0) return "part";
    return "bad";
  };

  const renderGrila = (q) => {
    const r = store.grile[q.id] || { sel: [], done: false };
    const perm = permFor(q);
    const multi = q.tip === "CM";
    const card = el("article", { class: "card" + (r.done ? " checked" : "") });
    const nCorr = q.o.filter((o) => o[1]).length;
    card.append(el("p", { class: "qmeta" },
      el("span", { class: "pill" + (multi ? " cm" : ""), text: multi ? "Complement multiplu" : "Complement simplu" }),
      el("span", { text: multi ? "Bifează toate variantele corecte (2–4)." : "Alege o singură variantă." })));
    const fs = el("fieldset");
    fs.append(el("legend", { class: "stem", text: q.q }));
    const box = el("div", { class: "opts" + (multi ? " cm" : "") });
    perm.forEach((oi, pos) => {
      const o = q.o[oi];
      const id = `o-${q.id}-${oi}`;
      const selected = r.sel.includes(oi);
      let cls = "opt" + (selected && !r.done ? " sel" : "");
      let mark = "";
      if (r.done) {
        if (o[1] && selected) { cls += " r-ok"; mark = "✓ corect"; }
        else if (o[1]) { cls += " r-miss"; mark = "corectă, nebifată"; }
        else if (selected) { cls += " r-bad"; mark = "✕ greșit"; }
      }
      const inp = el("input", {
        type: multi ? "checkbox" : "radio", name: "o-" + q.id, id, checked: selected, disabled: r.done,
        onchange: () => toggle(q, oi),
      });
      box.append(el("div", { class: cls },
        inp,
        el("label", { for: id },
          el("span", { class: "letter", "aria-hidden": "true", text: LET[pos] }),
          el("span", { class: "otext" }, el("span", { class: "vh", text: LET[pos] + ". " }), o[0]),
          el("span", { class: "mark", text: mark })),
        el("p", { class: "why", text: o[2] })));
    });
    fs.append(box); card.append(fs);

    const actions = el("div", { class: "actions" });
    if (!r.done) {
      actions.append(
        el("button", { class: "btn primary", type: "button", id: "checkBtn", disabled: r.sel.length === 0, onclick: () => check(q), text: "Verifică răspunsul" }),
        el("p", { class: "hint", text: r.sel.length ? "" : "Poți trece mai departe fără să răspunzi, cu săgețile de jos." }));
    } else {
      const res = r.res;
      const txt = res === "ok" ? "Răspuns corect." : res === "part" ? `Parțial: variantele bifate sunt corecte, dar lipsesc ${nCorr - r.sel.length}.` : "Răspuns greșit.";
      card.append(el("p", { class: "verdict " + res, role: "status" }, el("span", { "aria-hidden": "true", text: res === "ok" ? "✓" : res === "part" ? "◐" : "✕" }), txt));
      actions.append(el("button", { class: "btn", type: "button", onclick: () => { delete store.grile[q.id]; save(); render(); }, text: "Răspunde din nou" }));
    }
    card.append(actions);
    if (r.done && q.cit) {
      card.append(el("div", { class: "book" },
        el("p", { class: "lbl", text: "Din carte" }),
        el("blockquote", { text: q.cit }),
        el("cite", { text: `${q.src}${q.pg ? ", p. " + q.pg : ""}` })));
    }
    return card;
  };
  const toggle = (q, oi) => {
    const r = store.grile[q.id] || (store.grile[q.id] = { sel: [], done: false });
    if (r.done) return;
    if (q.tip === "CS") r.sel = [oi];
    else r.sel = r.sel.includes(oi) ? r.sel.filter((x) => x !== oi) : [...r.sel, oi];
    save(); render(false, true);
    const f = document.getElementById(`o-${q.id}-${oi}`); if (f) f.focus({ preventScroll: true });
  };
  const check = (q) => {
    const r = store.grile[q.id];
    if (!r || !r.sel.length) return;
    r.done = true; r.res = gradeQ(q, r.sel); save(); render(false, false, true);
  };

  // ---------- imagini (cloze) ----------
  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9 ]/g, " ").replace(/\b(muschiul|muschi|m|artera|arterele|a|aa|vena|v|nervul|n|ligamentul|lig)\b/g, " ").replace(/\s+/g, " ").trim();
  const lev = (a, b) => {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  };
  const accepts = (c, typed) => {
    const t = norm(typed); if (!t) return false;
    const cands = [c.ans, ...c.alt].map(norm).filter(Boolean);
    return cands.some((a) => a === t || lev(a, t) <= Math.max(1, Math.floor(a.length * 0.15)) ||
      (a.split(" ").length >= 2 && a.split(" ").every((w) => t.split(" ").some((x) => lev(w, x) <= (w.length > 5 ? 1 : 0)))));
  };
  const plateEl = (c, revealed) => {
    const p = PLATES[c.page];
    const inner = el("div", { class: "plate-inner" }, el("img", { src: p.src, width: p.w, height: p.h, alt: `Planșă Netter: ${p.title}. Eticheta căutată este acoperită de un dreptunghi albastru cu semnul întrebării.` }));
    for (const b of c.d) inner.append(el("span", { class: "mask d", style: `left:${b[0]}%;top:${b[1]}%;width:${b[2]}%;height:${b[3]}%` }));
    // o etichetă pe mai multe rânduri devine un singur dreptunghi
    const x0 = Math.min(...c.t.map((b) => b[0])), y0 = Math.min(...c.t.map((b) => b[1]));
    const x1 = Math.max(...c.t.map((b) => b[0] + b[2])), y1 = Math.max(...c.t.map((b) => b[1] + b[3]));
    inner.append(el("span", { class: "mask t", style: `left:${x0}%;top:${y0}%;width:${x1 - x0}%;height:${y1 - y0}%` }));
    return el("div", { class: "plate" + (revealed ? " revealed" : ""), id: "plate" }, inner);
  };
  const scrollToTarget = (wrap) => {
    const t = wrap.querySelector(".mask.t"); if (!t) return;
    const tr = t.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
    wrap.scrollLeft += tr.left - wr.left - wr.width / 2 + tr.width / 2;
    wrap.scrollTop += tr.top - wr.top - wr.height / 2 + tr.height / 2;
  };
  const renderCloze = (c) => {
    const r = store.img[c.id] || { typed: "", done: false };
    const p = PLATES[c.page];
    const card = el("article", { class: "card" + (r.done ? " revealed" : "") });
    card.append(el("p", { class: "qmeta" }, el("span", { class: "pill", text: "Imagine" }), el("span", { text: "Ce structură se află sub dreptunghiul albastru?" })));
    const plate = plateEl(c, r.done);
    card.append(plate);
    let z = false;
    card.append(el("div", { class: "plate-tools" },
      el("span", { text: `Netter, Atlas of Human Anatomy, ed. a 7-a – ${p.plate || "planșă"}` }),
      el("span", {},
        el("button", { class: "btn", type: "button", onclick: (e) => { z = !z; plate.classList.toggle("z2", z); e.currentTarget.textContent = z ? "Micșorează" : "Mărește"; if (z) requestAnimationFrame(() => scrollToTarget(plate)); }, text: "Mărește" }),
        " ",
        el("button", { class: "btn", type: "button", onclick: () => openZoom(c, r.done), text: "Ecran complet" }))));
    if (!r.done) {
      const inp = el("input", { type: "text", id: "clozeIn", autocomplete: "off", autocapitalize: "off", spellcheck: "false", placeholder: "Scrie denumirea în română", value: r.typed || "", "aria-label": "Denumirea structurii" });
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); checkCloze(c, inp.value); } });
      card.append(el("div", { class: "answer-row" }, inp,
        el("button", { class: "btn primary", type: "button", onclick: () => checkCloze(c, inp.value), text: "Verifică" }),
        el("button", { class: "btn", type: "button", onclick: () => checkCloze(c, inp.value, true), text: "Arată răspunsul" })));
    } else {
      const res = r.res;
      card.append(el("p", { class: "verdict " + (res === "ok" ? "ok" : "bad"), role: "status" },
        el("span", { "aria-hidden": "true", text: res === "ok" ? "✓" : "✕" }),
        res === "ok" ? "Corect." : r.typed ? `Ai scris: „${r.typed}”.` : "Ai cerut răspunsul."));
      card.append(el("div", { class: "reveal" },
        el("p", { class: "ans", text: c.ans[0].toUpperCase() + c.ans.slice(1) }),
        el("p", { class: "en", text: `Eticheta din atlas (engleză): ${c.en}` }),
        el("p", { class: "en", text: `Planșa: ${p.plate || ""} – ${p.title}` })));
      const sg = el("div", { class: "selfgrade" });
      if (res !== "ok" && r.typed) sg.append(el("button", { class: "btn", type: "button", onclick: () => { r.res = "ok"; save(); render(); }, text: "Am scris corect, consideră răspunsul bun" }));
      sg.append(el("button", { class: "btn", type: "button", onclick: () => { delete store.img[c.id]; save(); render(); }, text: "Încearcă din nou" }));
      card.append(sg);
    }
    return card;
  };
  const checkCloze = (c, typed, give) => {
    const r = store.img[c.id] = { typed: (typed || "").trim(), done: true, res: "bad" };
    if (!give && accepts(c, r.typed)) r.res = "ok";
    if (give && r.typed && accepts(c, r.typed)) r.res = "ok";
    save(); render(false, false, true);
  };
  const openZoom = (c, revealed) => {
    const body = $("#zoomBody"); body.textContent = "";
    const pl = plateEl(c, revealed); pl.classList.remove("plate"); body.append(pl.firstChild);
    $("#zoom").hidden = false; $("#zoomClose").focus();
    requestAnimationFrame(() => scrollToTarget(body));
  };
  $("#zoomClose").addEventListener("click", () => { $("#zoom").hidden = true; });

  // ---------- randare ----------
  const render = (rebuild = false, keepFocus = false, focusResult = false) => {
    if (rebuild) buildList();
    store.last = { cap: st.cap, mode: st.mode }; save();
    $("#capNum").textContent = `Capitolul ${st.cap}`;
    $("#capTitle").textContent = CAPS[st.cap];
    document.title = `Cap. ${st.cap} – grile de anatomie`;
    $("#tabGrile").setAttribute("aria-selected", st.mode === "grile");
    $("#tabImg").setAttribute("aria-selected", st.mode === "img");
    $("#shuffle").checked = !!store.shuffle;
    $("#shuffle").parentElement.hidden = st.mode !== "grile";
    renderChapters(); renderRuler();
    const stage = $("#stage"); stage.textContent = "";
    const it = st.list[st.idx];
    if (!it) {
      const msg = st.filter === "wrong" ? "Nu ai întrebări greșite la acest capitol." : st.filter === "todo" ? "Ai rezolvat toate întrebările de aici." : "Nu există întrebări de acest tip la acest capitol.";
      stage.append(el("p", { class: "empty", text: msg }));
    } else stage.append(st.mode === "grile" ? renderGrila(it) : renderCloze(it));
    $("#count").textContent = st.list.length ? `${st.idx + 1} din ${st.list.length}` : "0 întrebări";
    $("#prev").disabled = st.idx <= 0; $("#next").disabled = st.idx >= st.list.length - 1;
    if (focusResult) { const v = stage.querySelector(".verdict"); if (v) v.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
    if (!keepFocus && !focusResult && rebuild) window.scrollTo({ top: 0 });
  };
  const go = (d) => { const n = st.idx + d; if (n < 0 || n >= st.list.length) return; st.idx = n; render(); window.scrollTo({ top: 0 }); };

  // ---------- evenimente ----------
  $("#prev").addEventListener("click", () => go(-1));
  $("#next").addEventListener("click", () => go(1));
  for (const b of document.querySelectorAll(".seg button")) b.addEventListener("click", () => { st.mode = b.dataset.mode; st.idx = 0; render(true); });
  $("#filter").addEventListener("change", (e) => { st.filter = e.target.value; st.idx = 0; render(true); });
  $("#shuffle").addEventListener("change", (e) => { store.shuffle = e.target.checked; store.perm = {}; save(); render(); });
  $("#resetCap").addEventListener("click", () => {
    if (!confirm(`Ștergi progresul pentru capitolul ${st.cap}?`)) return;
    for (const q of itemsFor(st.cap, "grile")) delete store.grile[q.id];
    for (const c of itemsFor(st.cap, "img")) delete store.img[c.id];
    save(); st.idx = 0; render(true);
  });
  const side = $("#side"), scrim = $("#scrim");
  const closeSide = () => { side.classList.remove("open"); scrim.hidden = true; $("#menuBtn").setAttribute("aria-expanded", "false"); };
  $("#menuBtn").addEventListener("click", () => { side.classList.add("open"); scrim.hidden = false; $("#menuBtn").setAttribute("aria-expanded", "true"); });
  scrim.addEventListener("click", closeSide);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { if (!$("#zoom").hidden) $("#zoom").hidden = true; else closeSide(); return; }
    const tag = (e.target.tagName || "").toLowerCase();
    if (tag === "input" && e.target.type === "text" || tag === "select" || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); return; }
    if (e.key === "ArrowRight") { e.preventDefault(); go(1); return; }
    const it = st.list[st.idx];
    if (!it || st.mode !== "grile") return;
    const r = store.grile[it.id];
    const k = e.key.toUpperCase();
    let pos = LET.indexOf(k); if (pos < 0 && /^[1-5]$/.test(k)) pos = Number(k) - 1;
    if (pos >= 0 && !(r && r.done)) { e.preventDefault(); toggle(it, permFor(it)[pos]); return; }
    if (e.key === "Enter" && tag !== "button") {
      e.preventDefault();
      if (r && r.done) go(1); else check(it);
    }
  });

  render(true);
})();
