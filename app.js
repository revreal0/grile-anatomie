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
  let store = { grile: {}, img: {}, perm: {}, last: null, shuffle: false, shuffleQ: false, seed: 1, cloze: "choice" };
  try { store = Object.assign(store, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { /* stocare indisponibilă */ }
  // progresul vechi la imagini folosea alte id-uri; îl ignorăm
  for (const k of Object.keys(store.img)) if (!/^img-\d{3}-\d/.test(k)) delete store.img[k];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* ignorăm */ } };

  const caps = Object.keys(CAPS).map(Number).sort((a, b) => a - b);
  const short = (c) => CAPS[c].split(",")[0];
  const st = { cap: "all", mode: "grile", idx: 0, filter: "all", list: [] };
  if (store.last) {
    if (store.last.cap === "all" || CAPS[store.last.cap]) st.cap = store.last.cap;
    if (["grile", "img", "mix"].includes(store.last.mode)) st.mode = store.last.mode;
  }

  const grileOf = (c) => QUIZ.filter((q) => q.cap === c).map((it) => ({ k: "g", it }));
  const imgOf = (c) => CLOZE.filter((q) => q.cap === c).map((it) => ({ k: "i", it }));
  const entriesFor = (cap, mode) => {
    const cs = cap === "all" ? caps : [cap];
    const out = [];
    for (const c of cs) {
      if (mode !== "img") out.push(...grileOf(c));
      if (mode !== "grile") out.push(...imgOf(c));
    }
    return out;
  };
  const recOf = (e) => (e.k === "g" ? store.grile : store.img)[e.it.id];
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

  const buildList = () => {
    let all = entriesFor(st.cap, st.mode);
    if (store.shuffleQ) all = all.map((e) => [hash(e.it.id + ":" + store.seed), e]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    st.list = all.filter((e) => {
      const r = recOf(e);
      if (st.filter === "todo") return !r || !r.done;
      if (st.filter === "wrong") return r && r.done && r.res !== "ok";
      return true;
    });
    if (st.idx >= st.list.length) st.idx = Math.max(0, st.list.length - 1);
  };

  const permFor = (id) => {
    if (!store.shuffle) return [0, 1, 2, 3, 4];
    if (!store.perm[id]) {
      const p = [0, 1, 2, 3, 4];
      for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
      store.perm[id] = p; save();
    }
    return store.perm[id];
  };

  // ---------- capitole (sus) ----------
  const stats = (cap) => {
    const es = entriesFor(cap, "mix");
    let ok = 0, bad = 0;
    for (const e of es) { const r = recOf(e); if (r && r.done) (r.res === "ok" ? ok++ : bad++); }
    return { ok, bad, total: es.length };
  };
  const chip = (cap, num, title) => {
    const s = stats(cap);
    return el("button", {
      class: "chap", type: "button", "aria-current": st.cap === cap ? "true" : "false", title: cap === "all" ? "Toate capitolele" : CAPS[cap],
      onclick: () => { st.cap = cap; st.idx = 0; st.filter = "all"; $("#filter").value = "all"; closeSide(); render(true); },
    },
      el("span", { class: "chap-n", text: num }),
      el("span", { class: "chap-t", text: title }),
      el("span", { class: "chap-meta" },
        el("span", { class: "bar", "aria-hidden": "true" },
          el("i", { class: "b-ok", style: `width:${(100 * s.ok) / s.total}%` }),
          el("i", { class: "b-bad", style: `width:${(100 * s.bad) / s.total}%` })),
        el("span", { text: `${s.ok}/${s.total}` })));
  };
  const renderChapters = () => {
    const nav = $("#chapters"); nav.textContent = "";
    nav.append(chip("all", "Toate", "capitolele 14–25"));
    for (const c of caps) nav.append(chip(c, String(c), short(c)));
  };

  // ---------- harta întrebărilor ----------
  const resClass = (r) => (r && r.done ? (r.res === "ok" ? "ok" : r.res === "part" ? "part" : "bad") : "");
  const renderRuler = () => {
    const r = $("#ruler"); r.textContent = "";
    st.list.forEach((e, i) => {
      const x = recOf(e), cls = resClass(x);
      const lbl = cls === "ok" ? "corectă" : cls === "part" ? "parțial corectă" : cls === "bad" ? "greșită" : "nerezolvată";
      r.append(el("button", {
        class: "tick " + cls, type: "button", "aria-current": i === st.idx ? "true" : "false",
        "aria-label": `Întrebarea ${i + 1}, ${e.k === "i" ? "imagine, " : ""}${lbl}`, onclick: () => { st.idx = i; render(); },
        text: cls === "ok" ? "✓" : cls ? "✕" : String(i + 1),
      }));
    });
    const cur = r.querySelector('[aria-current="true"]');
    if (cur) r.scrollLeft = cur.offsetLeft - r.clientWidth / 2 + cur.clientWidth / 2;
  };

  const metaRow = (e, pillText, pillCls, hint) => el("p", { class: "qmeta" },
    st.cap === "all" ? el("span", { class: "qcap", text: `Cap. ${e.it.cap}` }) : null,
    el("span", { class: "pill" + (pillCls ? " " + pillCls : ""), text: pillText }),
    el("span", { text: hint }));

  // listă de variante (comună pentru grile și pentru imagini)
  const optionList = (id, opts, multi, sel, done, onToggle, markFor) => {
    const box = el("div", { class: "opts" + (multi ? " cm" : "") });
    permFor(id).forEach((oi, pos) => {
      const o = opts[oi], ok = !!o[1], selected = sel.includes(oi), iid = `o-${id}-${oi}`;
      let cls = "opt" + (selected && !done ? " sel" : ""), mark = "";
      if (done) {
        if (ok && selected) { cls += " r-ok"; mark = "✓ corect"; }
        else if (ok) { cls += " r-miss"; mark = multi ? "corectă, nebifată" : "răspunsul corect"; }
        else if (selected) { cls += " r-bad"; mark = "✕ greșit"; }
      }
      box.append(el("div", { class: cls },
        el("input", { type: multi ? "checkbox" : "radio", name: "o-" + id, id: iid, checked: selected, disabled: done, onchange: () => onToggle(oi) }),
        el("label", { for: iid },
          el("span", { class: "letter", "aria-hidden": "true", text: LET[pos] }),
          el("span", { class: "otext" }, el("span", { class: "vh", text: LET[pos] + ". " }), o[0]),
          el("span", { class: "mark", text: mark })),
        el("p", { class: "why" }, markFor(o, oi, pos))));
    });
    return box;
  };
  const verdict = (res, txt) => el("p", { class: "verdict " + res, role: "status" },
    el("span", { "aria-hidden": "true", text: res === "ok" ? "✓" : res === "part" ? "◐" : "✕" }), txt);

  // ---------- grile ----------
  const gradeQ = (q, sel) => {
    const corr = q.o.map((o, i) => (o[1] ? i : -1)).filter((i) => i >= 0);
    const okSel = sel.filter((i) => corr.includes(i)).length, badSel = sel.filter((i) => !corr.includes(i)).length;
    if (okSel === corr.length && badSel === 0) return "ok";
    if (q.tip === "CM" && okSel > 0 && badSel === 0) return "part";
    return "bad";
  };
  const renderGrila = (e) => {
    const q = e.it, r = store.grile[q.id] || { sel: [], done: false }, multi = q.tip === "CM";
    const card = el("article", { class: "card" + (r.done ? " checked" : "") });
    card.append(metaRow(e, multi ? "Complement multiplu" : "Complement simplu", multi ? "cm" : "", multi ? "Bifează toate variantele corecte (2–4)." : "Alege o singură variantă."));
    const fs = el("fieldset", {}, el("legend", { class: "stem", text: q.q }));
    fs.append(optionList(q.id, q.o, multi, r.sel, r.done, (oi) => toggle(e, oi), (o) => o[2]));
    card.append(fs);
    const actions = el("div", { class: "actions" });
    if (!r.done) {
      actions.append(
        el("button", { class: "btn primary", type: "button", disabled: r.sel.length === 0, onclick: () => check(e), text: "Verifică răspunsul" }),
        el("p", { class: "hint", text: r.sel.length ? "" : "Poți trece mai departe fără să răspunzi, cu săgețile de jos." }));
    } else {
      const nCorr = q.o.filter((o) => o[1]).length;
      card.append(verdict(r.res, r.res === "ok" ? "Răspuns corect." : r.res === "part" ? `Parțial: variantele bifate sunt corecte, dar lipsesc ${nCorr - r.sel.length}.` : "Răspuns greșit."));
      actions.append(el("button", { class: "btn", type: "button", onclick: () => { delete store.grile[q.id]; save(); render(); }, text: "Răspunde din nou" }));
    }
    card.append(actions);
    if (r.done && q.cit) card.append(el("div", { class: "book" },
      el("p", { class: "lbl", text: "Din carte" }), el("blockquote", { text: q.cit }), el("cite", { text: `${q.src}${q.pg ? ", p. " + q.pg : ""}` })));
    return card;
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
    return [c.ans, ...c.alt].map(norm).filter(Boolean).some((a) => a === t || lev(a, t) <= Math.max(1, Math.floor(a.length * 0.15)) ||
      (a.split(" ").length >= 2 && a.split(" ").every((w) => t.split(" ").some((x) => lev(w, x) <= (w.length > 5 ? 1 : 0)))));
  };
  const box = (b) => `left:${b[0]}%;top:${b[1]}%;width:${b[2]}%;height:${b[3]}%`;
  const union = (bs) => {
    const x0 = Math.min(...bs.map((b) => b[0])), y0 = Math.min(...bs.map((b) => b[1]));
    return [x0, y0, Math.max(...bs.map((b) => b[0] + b[2])) - x0, Math.max(...bs.map((b) => b[1] + b[3])) - y0];
  };
  const byId = Object.fromEntries(CLOZE.map((c) => [c.id, c]));
  const plateEl = (c, revealed, others) => {
    const p = PLATES[c.page];
    const inner = el("div", { class: "plate-inner" }, el("img", { src: p.src, width: p.w, height: p.h, alt: `Planșă Netter: ${p.title}. Eticheta căutată este acoperită de un dreptunghi albastru cu semnul întrebării.` }));
    for (const b of c.d) inner.append(el("span", { class: "mask d", style: box(b) }));
    inner.append(el("span", { class: "mask t", style: box(union(c.t)) }));
    for (const [l, ref] of others || []) inner.append(el("span", { class: "mask o", "data-l": l, style: box(union(byId[ref].t)) }));
    return el("div", { class: "plate" + (revealed ? " revealed" : "") }, inner);
  };
  const scrollToTarget = (wrap) => {
    const t = wrap.querySelector(".mask.t"); if (!t) return;
    const tr = t.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
    wrap.scrollLeft += tr.left - wr.left - wr.width / 2 + tr.width / 2;
    wrap.scrollTop += tr.top - wr.top - wr.height / 2 + tr.height / 2;
  };
  const renderCloze = (e) => {
    const c = e.it, r = store.img[c.id] || { done: false, sel: [], typed: "" }, p = PLATES[c.page];
    const how = r.done ? r.how || "text" : store.cloze;
    const perm = permFor(c.id);
    // variantele greșite din aceeași planșă, marcate pe imagine după răspuns
    const others = r.done && how === "choice" ? perm.map((oi, pos) => [LET[pos], c.o[oi]]).filter(([, o]) => !o[1] && o[2]).map(([l, o]) => [l, o[2]]) : [];
    const card = el("article", { class: "card" + (r.done ? " checked revealed" : "") });
    card.append(metaRow(e, "Imagine", "", "Ce structură se află sub dreptunghiul albastru?"));
    const plate = plateEl(c, r.done, others);
    card.append(plate);
    let z = false;
    card.append(el("div", { class: "plate-tools" },
      el("span", { text: `Netter, Atlas of Human Anatomy, ed. a 7-a – ${p.plate || "planșă"}` }),
      el("span", {},
        el("button", { class: "btn", type: "button", onclick: (ev) => { z = !z; plate.classList.toggle("z2", z); ev.currentTarget.textContent = z ? "Micșorează" : "Mărește"; if (z) requestAnimationFrame(() => scrollToTarget(plate)); }, text: "Mărește" }),
        " ",
        el("button", { class: "btn", type: "button", onclick: () => openZoom(c, r.done, others), text: "Ecran complet" }))));

    if (how === "choice") {
      const fs = el("fieldset", {}, el("legend", { class: "vh", text: "Alege denumirea structurii" }));
      fs.append(optionList(c.id, c.o, false, r.sel || [], r.done, (oi) => toggle(e, oi), (o, oi, pos) => {
        if (o[1]) return el("span", {}, "Corect. În atlas: ", el("span", { class: "en", text: o[3] }), ".");
        if (o[2]) return el("span", {}, `Greșit: aceasta este structura încadrată cu litera ${LET[pos]} pe imagine (în atlas: `, el("span", { class: "en", text: o[3] }), ").");
        return el("span", {}, "Greșit: este o altă structură (în atlas: ", el("span", { class: "en", text: o[3] }), "), care nu e cea indicată.");
      }));
      card.append(fs);
      if (!r.done) card.append(el("div", { class: "actions" },
        el("button", { class: "btn primary", type: "button", disabled: !(r.sel || []).length, onclick: () => check(e), text: "Verifică răspunsul" }),
        el("p", { class: "hint", text: (r.sel || []).length ? "" : "Poți trece mai departe fără să răspunzi, cu săgețile de jos." })));
    } else if (!r.done) {
      const inp = el("input", { type: "text", id: "clozeIn", autocomplete: "off", autocapitalize: "off", spellcheck: "false", placeholder: "Scrie denumirea în română", value: r.typed || "", "aria-label": "Denumirea structurii" });
      inp.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); checkText(c, inp.value); } });
      card.append(el("div", { class: "answer-row" }, inp,
        el("button", { class: "btn primary", type: "button", onclick: () => checkText(c, inp.value), text: "Verifică" }),
        el("button", { class: "btn", type: "button", onclick: () => checkText(c, inp.value, true), text: "Arată răspunsul" })));
    }

    if (r.done) {
      const txt = how === "choice" ? (r.res === "ok" ? "Corect." : "Greșit.") : r.res === "ok" ? "Corect." : r.typed ? `Ai scris: „${r.typed}”.` : "Ai cerut răspunsul.";
      card.append(verdict(r.res === "ok" ? "ok" : "bad", txt));
      card.append(el("div", { class: "reveal" },
        el("p", { class: "ans", text: c.ans[0].toUpperCase() + c.ans.slice(1) }),
        el("p", { class: "en", text: `Eticheta din atlas (engleză): ${c.en}` }),
        el("p", { class: "en", text: `Planșa: ${p.plate || ""} – ${p.title}` })));
      const sg = el("div", { class: "selfgrade" });
      if (how === "text" && r.res !== "ok" && r.typed) sg.append(el("button", { class: "btn", type: "button", onclick: () => { r.res = "ok"; save(); render(); }, text: "Am scris corect, consideră răspunsul bun" }));
      sg.append(el("button", { class: "btn", type: "button", onclick: () => { delete store.img[c.id]; save(); render(); }, text: "Răspunde din nou" }));
      card.append(sg);
    }
    return card;
  };
  const checkText = (c, typed, give) => {
    const r = store.img[c.id] = { typed: (typed || "").trim(), done: true, res: "bad", how: "text" };
    if (r.typed && accepts(c, r.typed)) r.res = "ok";
    if (give && !r.typed) r.res = "bad";
    save(); render(false, true);
  };
  const openZoom = (c, revealed, others) => {
    const body = $("#zoomBody"); body.textContent = "";
    body.append(plateEl(c, revealed, others).firstChild);
    $("#zoom").hidden = false; $("#zoomClose").focus();
    requestAnimationFrame(() => scrollToTarget(body));
  };
  $("#zoomClose").addEventListener("click", () => { $("#zoom").hidden = true; });

  // ---------- răspunsuri (comune) ----------
  const toggle = (e, oi) => {
    const bag = e.k === "g" ? store.grile : store.img;
    const r = bag[e.it.id] || (bag[e.it.id] = { sel: [], done: false });
    if (r.done) return;
    const multi = e.k === "g" && e.it.tip === "CM";
    r.sel = multi ? (r.sel.includes(oi) ? r.sel.filter((x) => x !== oi) : [...r.sel, oi]) : [oi];
    save(); render();
    const f = document.getElementById(`o-${e.it.id}-${oi}`); if (f) f.focus({ preventScroll: true });
  };
  const check = (e) => {
    const bag = e.k === "g" ? store.grile : store.img, r = bag[e.it.id];
    if (!r || !r.sel || !r.sel.length) return;
    r.done = true;
    if (e.k === "g") r.res = gradeQ(e.it, r.sel);
    else { r.how = "choice"; r.res = e.it.o[r.sel[0]][1] ? "ok" : "bad"; }
    save(); render(false, true);
  };

  // ---------- randare ----------
  const render = (rebuild = false, focusResult = false) => {
    if (rebuild) buildList();
    store.last = { cap: st.cap, mode: st.mode }; save();
    $("#capNum").textContent = st.cap === "all" ? "Capitolele 14–25" : `Capitolul ${st.cap}`;
    $("#capTitle").textContent = st.cap === "all" ? "Toate capitolele" : CAPS[st.cap];
    document.title = (st.cap === "all" ? "Toate capitolele" : `Cap. ${st.cap}`) + " – grile de anatomie";
    for (const b of document.querySelectorAll("[data-mode]")) b.setAttribute("aria-checked", b.dataset.mode === st.mode);
    for (const b of document.querySelectorAll("[data-cloze]")) b.setAttribute("aria-checked", b.dataset.cloze === store.cloze);
    $("#ctlCloze").hidden = st.mode === "grile";
    $("#shuffle").checked = !!store.shuffle;
    $("#shuffleQ").checked = !!store.shuffleQ;
    renderChapters(); renderRuler();
    const stage = $("#stage"); stage.textContent = "";
    const e = st.list[st.idx];
    if (!e) {
      stage.append(el("p", { class: "empty", text: st.filter === "wrong" ? "Nu ai întrebări greșite în această selecție." : st.filter === "todo" ? "Ai rezolvat toate întrebările din această selecție." : "Nu există întrebări de acest tip aici." }));
    } else stage.append(e.k === "g" ? renderGrila(e) : renderCloze(e));
    $("#count").textContent = st.list.length ? `${st.idx + 1} din ${st.list.length}` : "0 întrebări";
    $("#prev").disabled = st.idx <= 0; $("#next").disabled = st.idx >= st.list.length - 1;
    if (focusResult) { const v = stage.querySelector(".verdict"); if (v) v.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
  };
  const go = (d) => {
    const n = st.idx + d; if (n < 0 || n >= st.list.length) return;
    st.idx = n; render();
    const top = $("#main").getBoundingClientRect().top + window.scrollY;
    if (window.scrollY > top) window.scrollTo({ top });
  };

  // ---------- evenimente ----------
  const side = $("#side"), scrim = $("#scrim");
  function closeSide() { side.classList.remove("open"); scrim.hidden = true; $("#menuBtn").setAttribute("aria-expanded", "false"); }
  $("#menuBtn").addEventListener("click", () => { side.classList.add("open"); scrim.hidden = false; $("#menuBtn").setAttribute("aria-expanded", "true"); });
  scrim.addEventListener("click", closeSide);
  $("#prev").addEventListener("click", () => go(-1));
  $("#next").addEventListener("click", () => go(1));
  for (const b of document.querySelectorAll("[data-mode]")) b.addEventListener("click", () => { st.mode = b.dataset.mode; st.idx = 0; render(true); });
  for (const b of document.querySelectorAll("[data-cloze]")) b.addEventListener("click", () => { store.cloze = b.dataset.cloze; save(); render(); });
  $("#filter").addEventListener("change", (ev) => { st.filter = ev.target.value; st.idx = 0; render(true); });
  $("#shuffle").addEventListener("change", (ev) => { store.shuffle = ev.target.checked; store.perm = {}; save(); render(); });
  $("#shuffleQ").addEventListener("change", (ev) => { store.shuffleQ = ev.target.checked; if (store.shuffleQ) store.seed = Math.floor(Math.random() * 1e9); st.idx = 0; save(); render(true); });
  $("#resetCap").addEventListener("click", () => {
    const what = st.cap === "all" ? "toate capitolele" : `capitolul ${st.cap}`;
    if (!confirm(`Ștergi progresul pentru ${what} (${st.mode === "grile" ? "grile" : st.mode === "img" ? "imagini" : "grile și imagini"})?`)) return;
    for (const e of entriesFor(st.cap, st.mode)) delete (e.k === "g" ? store.grile : store.img)[e.it.id];
    save(); st.idx = 0; render(true);
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") { if (!$("#zoom").hidden) $("#zoom").hidden = true; else closeSide(); return; }
    const tag = (ev.target.tagName || "").toLowerCase();
    if ((tag === "input" && ev.target.type === "text") || tag === "select" || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.key === "ArrowLeft") { ev.preventDefault(); go(-1); return; }
    if (ev.key === "ArrowRight") { ev.preventDefault(); go(1); return; }
    const e = st.list[st.idx];
    if (!e || (e.k === "i" && store.cloze !== "choice" && !(recOf(e) || {}).done)) return;
    const r = recOf(e), k = ev.key.toUpperCase();
    let pos = LET.indexOf(k); if (pos < 0 && /^[1-5]$/.test(k)) pos = Number(k) - 1;
    if (pos >= 0 && !(r && r.done)) { ev.preventDefault(); toggle(e, permFor(e.it.id)[pos]); return; }
    if (ev.key === "Enter" && tag !== "button") { ev.preventDefault(); if (r && r.done) go(1); else check(e); }
  });

  render(true);
})();
