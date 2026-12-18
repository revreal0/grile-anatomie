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
    for (const k of kids.flat()) if (k != null && k !== false) n.append(k.nodeType ? k : document.createTextNode(k));
    return n;
  };
  const icon = (paths) => {
    const sv = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    sv.setAttribute("viewBox", "0 0 24 24"); sv.setAttribute("aria-hidden", "true"); sv.innerHTML = paths; return sv;
  };
  const ICON = {
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V17h5v-1.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
    star: '<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  };
  const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isPhone = () => matchMedia("(max-width: 900px)").matches;

  // ---------- stare și salvare ----------
  let store = {
    grile: {}, img: {}, perm: {}, last: null, shuffle: false, shuffleQ: false, seed: 1, cloze: "choice",
    marks: {}, pos: {}, tests: [], test: null, theme: "auto", testMode: "mix", testN: 20, testPool: "all",
  };
  try { store = Object.assign(store, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { /* stocare indisponibilă */ }
  for (const k of Object.keys(store.img)) if (!/^img-\d{3}-\d/.test(k)) delete store.img[k];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { toast("Progresul nu s-a putut salva în browser."); } };

  const caps = Object.keys(CAPS).map(Number).sort((a, b) => a - b);
  const short = (c) => CAPS[c].split(",")[0];
  const capLabel = (c) => (c === 3 ? "3–4" : String(c));
  const GROUPS = [
    { id: "g1", label: "1–5", name: "Toracele", caps: caps.filter((c) => c <= 5) },
    { id: "g2", label: "6–13", name: "Abdomenul", caps: caps.filter((c) => c >= 6 && c <= 13) },
    { id: "g3", label: "14–25", name: "Pelvisul și perineul", caps: caps.filter((c) => c >= 14) },
  ];
  const grp = (sel) => GROUPS.find((g) => g.id === sel || g.caps.includes(sel));
  const capsOf = (sel) => (sel === "all" ? caps : typeof sel === "string" ? (grp(sel) || { caps }).caps : [sel]);
  const selTitle = (sel) => sel === "all" ? ["Capitolele 1–25", "Toate capitolele"]
    : typeof sel === "string" ? [`Capitolele ${grp(sel).label}`, `${grp(sel).name} – ca în sinteza cap. ${grp(sel).label}`]
    : [`Capitolul ${capLabel(sel)}`, CAPS[sel]];
  const validSel = (s) => s === "all" || !!CAPS[s] || GROUPS.some((g) => g.id === s);

  const st = { view: "practice", cap: "all", mode: "grile", idx: 0, filter: "all", list: [], custom: null };
  if (store.last) {
    if (validSel(store.last.cap)) st.cap = store.last.cap;
    if (["grile", "img", "mix"].includes(store.last.mode)) st.mode = store.last.mode;
    if (["all", "todo", "wrong", "marked"].includes(store.last.filter)) st.filter = store.last.filter;
    if (["practice", "test", "stats"].includes(store.last.view)) st.view = store.last.view;
  }

  const QI = Object.fromEntries(QUIZ.map((q) => [q.id, q]));
  const CI = Object.fromEntries(CLOZE.map((c) => [c.id, c]));
  const entry = (k, id) => ({ k, it: k === "g" ? QI[id] : CI[id] });
  const grileOf = (c) => QUIZ.filter((q) => q.cap === c).map((it) => ({ k: "g", it }));
  const imgOf = (c) => CLOZE.filter((q) => q.cap === c).map((it) => ({ k: "i", it }));
  const entriesFor = (sel, mode) => {
    const out = [];
    for (const c of capsOf(sel)) {
      if (mode !== "img") out.push(...grileOf(c));
      if (mode !== "grile") out.push(...imgOf(c));
    }
    return out;
  };
  const bagOf = (e) => (e.k === "g" ? store.grile : store.img);
  const recOf = (e) => bagOf(e)[e.it.id];
  const isDone = (e) => { const r = recOf(e); return !!(r && r.done); };
  const isWrong = (e) => { const r = recOf(e); return !!(r && r.done && r.res !== "ok"); };
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const passFilter = (e, f) => f === "todo" ? !isDone(e) : f === "wrong" ? isWrong(e) : f === "marked" ? !!store.marks[e.it.id] : true;

  const testRunning = () => !!(store.test && !store.test.finished);
  const inTest = () => st.view === "test" && testRunning();
  const posKey = () => (st.custom ? null : `${st.cap}|${st.mode}|${st.filter}|${store.shuffleQ ? store.seed : 0}`);

  const buildList = () => {
    let all = st.custom ? st.custom.entries : entriesFor(st.cap, st.mode);
    if (!st.custom && store.shuffleQ) all = all.map((e) => [hash(e.it.id + ":" + store.seed), e]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    st.list = st.custom ? all : all.filter((e) => passFilter(e, st.filter));
    const k = posKey();
    st.idx = k && store.pos[k] != null ? store.pos[k] : 0;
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

  // ---------- mesaje scurte ----------
  let toastT = 0;
  function toast(msg) {
    const t = $("#toast"); if (!t) return;
    t.textContent = msg; t.hidden = false; clearTimeout(toastT);
    toastT = setTimeout(() => { t.hidden = true; }, 3200);
  }

  // ---------- cuprins ----------
  const statsOf = (sel) => {
    const es = entriesFor(sel, "mix");
    let ok = 0, bad = 0, wrong = 0;
    for (const e of es) { const r = recOf(e); if (r && r.done) { if (r.res === "ok") ok++; else { bad++; wrong++; } } }
    return { ok, bad, wrong, done: ok + bad, total: es.length };
  };
  const bar = (s) => el("span", { class: "bar", "aria-hidden": "true" },
    el("i", { class: "b-ok", style: `width:${(100 * s.ok) / (s.total || 1)}%` }),
    el("i", { class: "b-bad", style: `width:${(100 * s.bad) / (s.total || 1)}%` }));
  const pick = (sel) => {
    st.cap = sel; st.custom = null;
    if (st.view === "stats" || (st.view === "test" && testRunning())) st.view = "practice";
    closeSide(); render(true); scrollTop();
  };
  const chip = (sel, num, title, kind = "") => {
    const s = statsOf(sel);
    return el("button", {
      class: "chap " + kind, type: "button", "aria-current": !st.custom && st.cap === sel ? "true" : "false",
      title: typeof sel === "number" ? CAPS[sel] : selTitle(sel)[1], onclick: () => pick(sel),
    },
      el("span", { class: "chap-n", text: num }),
      el("span", { class: "chap-t", text: title }),
      el("span", { class: "chap-meta" }, bar(s), el("span", { text: `${s.ok}/${s.total}` })));
  };
  const renderChapters = () => {
    const nav = $("#chapters"); nav.textContent = "";
    nav.append(chip("all", "Toate", "capitolele 1–25"));
    const open = grp(st.cap);
    for (const g of GROUPS) {
      nav.append(chip(g.id, g.label, g.name, "grp"));
      if (open === g) for (const c of g.caps) nav.append(chip(c, capLabel(c), short(c), "sub"));
    }
  };
  const renderViews = () => {
    for (const b of document.querySelectorAll("[data-view]")) {
      b.setAttribute("aria-current", b.dataset.view === st.view ? "page" : "false");
      if (b.dataset.view === "test") b.querySelector(".badge").hidden = !testRunning();
    }
  };

  // ---------- harta întrebărilor ----------
  const resClass = (r) => (r && r.done ? (r.res === "ok" ? "ok" : r.res === "part" ? "part" : "bad") : "");
  const renderRuler = (T) => {
    const r = $("#ruler"); r.textContent = "";
    st.list.forEach((e, i) => {
      let cls = "", lbl = "nerezolvată", txt = String(i + 1);
      if (T) { if ((store.test.ans[e.it.id] || []).length) { cls = "ans"; lbl = "cu răspuns"; } }
      else {
        cls = resClass(recOf(e));
        lbl = cls === "ok" ? "corectă" : cls === "part" ? "parțial corectă" : cls === "bad" ? "greșită" : "nerezolvată";
        if (cls) txt = cls === "ok" ? "✓" : "✕";
      }
      if (store.marks[e.it.id]) cls += " marked";
      r.append(el("button", {
        class: "tick " + cls, type: "button", "aria-current": i === st.idx ? "true" : "false",
        "aria-label": `Întrebarea ${i + 1}, ${e.k === "i" ? "imagine, " : ""}${lbl}${store.marks[e.it.id] ? ", marcată" : ""}`,
        onclick: () => jump(i), text: txt,
      }));
    });
    const cur = r.querySelector('[aria-current="true"]');
    if (cur) { const rr = r.getBoundingClientRect(), cr = cur.getBoundingClientRect(); r.scrollLeft = Math.max(0, r.scrollLeft + cr.left - rr.left - rr.width / 2 + cr.width / 2); }
  };

  // ---------- elemente comune ale întrebării ----------
  const srcShort = (src) => /^Papilian/.test(src) ? "Papilian" : /^Curs/.test(src) ? "Curs" : /^Ranga/.test(src) ? "Ranga" : src;
  const toggleMark = (id) => {
    if (store.marks[id]) delete store.marks[id]; else store.marks[id] = Date.now();
    save(); toast(store.marks[id] ? "Întrebare marcată. O găsești cu filtrul „doar marcate”." : "Marcajul a fost scos."); render();
  };
  const srcLine = (e, T) => {
    const it = e.it, parts = [`${capLabel(it.cap)}. ${short(it.cap)}`];
    if (e.k === "g") {
      if (!T) { parts.push(srcShort(it.src)); if (it.pg) parts.push(`Pag. ${it.pg}`); }
      parts.push(it.tip === "CM" ? "Complement multiplu" : "Complement simplu");
    } else { const p = PLATES[it.page]; parts.push("Netter"); if (p.plate) parts.push(p.plate); }
    const on = !!store.marks[it.id];
    return el("div", { class: "qsrc" },
      el("p", { text: parts.join(" · ") }),
      el("button", { class: "markbtn" + (on ? " on" : ""), type: "button", "aria-pressed": on ? "true" : "false",
        "aria-label": on ? "Scoate marcajul" : "Marchează întrebarea", title: on ? "Scoate marcajul (M)" : "Marchează întrebarea (M)",
        onclick: () => toggleMark(it.id) }, icon(ICON.star), el("span", { class: "mark-t", text: on ? "Marcată" : "Marchează" })));
  };
  const stem = (text, tag = "legend") => el(tag, { class: "stem" }, el("span", { class: "qn", text: `${st.idx + 1}.` }), text);
  const showEx = new Set();

  const optionList = (id, opts, multi, sel, done, onToggle, markFor) => {
    const box = el("div", { class: "opts" + (multi ? " cm" : "") });
    const ex = done && showEx.has(id);
    permFor(id).forEach((oi, pos) => {
      const o = opts[oi], ok = !!o[1], selected = sel.includes(oi), iid = `o-${id}-${oi}`;
      let cls = "opt" + (selected && !done ? " sel" : ""), sr = "";
      if (done) {
        if (ok && selected) { cls += " r-ok"; sr = " (corect, ales)"; }
        else if (ok) { cls += " r-miss"; sr = " (răspuns corect)"; }
        else if (selected) { cls += " r-bad"; sr = " (greșit, ales)"; }
      }
      box.append(el("div", { class: cls },
        el("input", { type: multi ? "checkbox" : "radio", name: "o-" + id, id: iid, checked: selected, disabled: done, onchange: () => onToggle(oi) }),
        el("label", { for: iid },
          el("span", { class: "letter", "aria-hidden": "true", text: LET[pos] }),
          el("span", { class: "otext" }, el("span", { class: "vh", text: LET[pos] + ". " }), o[0], el("span", { class: "vh", text: sr }),
            done && (selected || ok) ? el("span", { class: "otag " + (ok ? "t-ok" : "t-bad"), "aria-hidden": "true" },
              el("span", { class: "otag-i", text: ok ? "✓" : "✕" }), selected ? "Alegerea ta" : "Răspuns corect") : null)),
        ex ? el("p", { class: "why" }, verdict(markFor(o, oi, pos))) : null));
    });
    return box;
  };
  // „Corect.” / „Fals:” / „Greșit:” de la începutul explicației, evidențiat (textul rămâne același)
  const VD = /^(Corect\.|Corect:|Fals\.|Fals:|Greșit\.|Greșit:)\s*/;
  const verdict = (x) => {
    const split = (t) => { const m = t.match(VD); return m ? [el("b", { class: "vd " + (m[1][0] === "C" ? "vd-ok" : "vd-bad"), text: m[1] }), " " + t.slice(m[0].length)] : [t]; };
    if (typeof x === "string") return el("span", {}, ...split(x));
    const f = x && x.firstChild;
    if (f && f.nodeType === 3) { const parts = split(f.textContent); if (parts.length > 1) { f.replaceWith(...parts); } }
    return x;
  };
  const lettersOf = (id, pred) => permFor(id).map((oi, pos) => (pred(oi) ? LET[pos] : "")).join("") || "–";
  const resultBar = (e, res, info, onRedo, withEx = true) => {
    const id = e.it.id, open = showEx.has(id), pts = res === "ok" ? 1 : 0;
    return el("div", { class: "result" },
      el("div", { class: "resultbar" },
        el("div", { class: "score " + res, role: "status" },
          el("span", { class: "ico", "aria-hidden": "true", text: res === "ok" ? "✓" : res === "part" ? "~" : "✕" }),
          el("b", { class: "verdict", text: res === "ok" ? "Ai răspuns corect" : res === "part" ? "Răspuns parțial" : "Ai greșit" }),
          el("span", { class: "sel-info" }, ...info.flatMap((x, i) => (i ? [el("br"), x] : [x]))),
          el("span", { class: "pts" }, el("b", { text: String(pts) }), pts === 1 ? "punct" : "puncte")),
        el("div", { class: "result-btns" },
          withEx ? el("button", { class: "btn outline", type: "button", "aria-pressed": open ? "true" : "false",
            onclick: () => { open ? showEx.delete(id) : showEx.add(id); render(); } },
            icon(ICON.bulb), open ? "Ascunde explicațiile" : "Explicații") : null,
          el("button", { class: "btn primary desk", type: "button", disabled: st.idx >= st.list.length - 1, onclick: () => go(1), text: e.k === "g" ? "Următoarea grilă" : "Următoarea întrebare" }))),
      el("button", { class: "linkbtn small redo", type: "button", onclick: onRedo, text: "Răspunde din nou" }));
  };

  // ---------- grile ----------
  const gradeQ = (q, sel) => {
    const corr = q.o.map((o, i) => (o[1] ? i : -1)).filter((i) => i >= 0);
    const okSel = sel.filter((i) => corr.includes(i)).length, badSel = sel.filter((i) => !corr.includes(i)).length;
    if (okSel === corr.length && badSel === 0) return "ok";
    if (q.tip === "CM" && okSel > 0 && badSel === 0) return "part";
    return "bad";
  };
  const tAns = (e) => (store.test.ans[e.it.id] || []);
  const renderGrila = (e, T) => {
    const q = e.it, multi = q.tip === "CM";
    const r = T ? { sel: tAns(e), done: false } : (store.grile[q.id] || { sel: [], done: false });
    const wrap = el("div", { class: "qwrap" }, srcLine(e, T));
    const card = el("article", { class: "card" + (r.done ? " checked" : "") });
    const fs = el("fieldset", {}, stem(q.q));
    if (multi && !r.done) fs.append(el("p", { class: "hint cm-hint", text: "Complement multiplu – bifează toate variantele corecte (2–4)." }));
    fs.append(optionList(q.id, q.o, multi, r.sel, r.done, (oi) => toggle(e, oi), (o) => o[2]));
    card.append(fs);
    if (r.done && showEx.has(q.id)) {
      if (q.ex) card.append(el("p", { class: "gen" }, el("b", { text: "Explicație: " }), q.ex));
      if (q.cit) card.append(el("div", { class: "book" },
        el("p", { class: "lbl", text: "Din carte" }), el("blockquote", { text: q.cit }), el("cite", { text: `${q.src}${q.pg ? ", p. " + q.pg : ""}` })));
    }
    wrap.append(card);
    if (T) return wrap;
    if (!r.done) {
      wrap.append(el("div", { class: "actions desk" },
        el("button", { class: "btn primary", type: "button", disabled: r.sel.length === 0, onclick: () => check(e), text: "Verifică răspunsul" }),
        el("p", { class: "hint", text: r.sel.length ? "" : "Poți trece mai departe fără să răspunzi, cu săgețile de jos." })));
    } else {
      wrap.append(resultBar(e, r.res, [`Corect: ${lettersOf(q.id, (oi) => q.o[oi][1])}`, `Selectat: ${lettersOf(q.id, (oi) => r.sel.includes(oi))}`],
        () => { delete store.grile[q.id]; showEx.delete(q.id); save(); render(); }));
    }
    return wrap;
  };

  // ---------- imagini ----------
  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\([^)]*\)/g, " ")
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
  const boxCss = (b) => `left:${b[0]}%;top:${b[1]}%;width:${b[2]}%;height:${b[3]}%`;
  const union = (bs) => {
    const x0 = Math.min(...bs.map((b) => b[0])), y0 = Math.min(...bs.map((b) => b[1]));
    return [x0, y0, Math.max(...bs.map((b) => b[0] + b[2])) - x0, Math.max(...bs.map((b) => b[1] + b[3])) - y0];
  };
  const plateInner = (c, others) => {
    const p = PLATES[c.page];
    const inner = el("div", { class: "plate-inner" }, el("img", { src: p.src, width: p.w, height: p.h, decoding: "async", alt: `Planșă Netter: ${p.title}. Eticheta căutată este acoperită de un dreptunghi albastru cu semnul întrebării.` }));
    for (const b of c.d) inner.append(el("span", { class: "mask d", style: boxCss(b) }));
    inner.append(el("span", { class: "mask t", style: boxCss(union(c.t)) }));
    for (const [l, ref] of others || []) if (CI[ref]) inner.append(el("span", { class: "mask o", "data-l": l, style: boxCss(union(CI[ref].t)) }));
    return inner;
  };
  const scrollToTarget = (wrap) => {
    const t = wrap.querySelector(".mask.t"); if (!t) return;
    const tr = t.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
    wrap.scrollLeft += tr.left - wr.left - wr.width / 2 + tr.width / 2;
    wrap.scrollTop += tr.top - wr.top - wr.height / 2 + tr.height / 2;
  };
  const renderCloze = (e, T) => {
    const c = e.it, p = PLATES[c.page];
    const r = T ? { done: false, sel: tAns(e) } : (store.img[c.id] || { done: false, sel: [], typed: "" });
    const how = T ? "choice" : r.done ? r.how || "text" : store.cloze;
    const perm = permFor(c.id);
    const others = r.done && how === "choice" ? perm.map((oi, pos) => [LET[pos], c.o[oi]]).filter(([, o]) => !o[1] && o[2]).map(([l, o]) => [l, o[2]]) : [];
    const wrap = el("div", { class: "qwrap" }, srcLine(e, T));
    const card = el("article", { class: "card" + (r.done ? " checked revealed" : "") });
    const plate = el("div", { class: "plate" + (r.done ? " revealed" : "") }, plateInner(c, others));
    plate.addEventListener("click", (ev) => { if (!plate.classList.contains("z2") && !ev.target.closest("button")) openZoom(c, r.done, others); });
    let z = false;
    const tools = el("div", { class: "plate-tools" },
      el("span", { class: "plate-src", text: `Netter, ed. a 7-a – ${p.plate || "planșă"}` }),
      el("span", { class: "plate-btns" },
        el("button", { class: "btn small desk", type: "button", onclick: (ev) => { z = !z; plate.classList.toggle("z2", z); ev.currentTarget.textContent = z ? "Micșorează" : "Mărește"; if (z) requestAnimationFrame(() => scrollToTarget(plate)); }, text: "Mărește" }),
        el("button", { class: "btn small", type: "button", onclick: () => openZoom(c, r.done, others), text: "Ecran complet" })));
    const reveal = () => el("div", { class: "reveal" },
      el("p", { class: "ans", text: c.ans[0].toUpperCase() + c.ans.slice(1) }),
      el("p", { class: "en", text: `Eticheta din atlas (engleză): ${c.en}` }),
      el("p", { class: "en", text: `Planșa: ${p.plate || ""} – ${p.title}` }));
    const redo = () => { delete store.img[c.id]; showEx.delete(c.id); save(); render(); };

    if (how === "choice") {
      const fs = el("fieldset", {}, stem("Ce structură se află sub dreptunghiul albastru?"), plate, tools);
      fs.append(optionList(c.id, c.o, false, r.sel || [], r.done, (oi) => toggle(e, oi), (o, oi, pos) => {
        if (o[1]) return el("span", {}, "Corect. În atlas: ", el("span", { class: "en", text: o[3] }), ".");
        if (o[2]) return el("span", {}, `Greșit: aceasta este structura încadrată cu litera ${LET[pos]} pe imagine (în atlas: `, el("span", { class: "en", text: o[3] }), ").");
        return el("span", {}, "Greșit: este o altă structură (în atlas: ", el("span", { class: "en", text: o[3] }), "), care nu e cea indicată.");
      }));
      card.append(fs);
      if (r.done && showEx.has(c.id)) card.append(reveal());
      wrap.append(card);
      if (T) return wrap;
      if (!r.done) wrap.append(el("div", { class: "actions desk" },
        el("button", { class: "btn primary", type: "button", disabled: !(r.sel || []).length, onclick: () => check(e), text: "Verifică răspunsul" }),
        el("p", { class: "hint", text: (r.sel || []).length ? "" : "Poți trece mai departe fără să răspunzi, cu săgețile de jos." })));
      else wrap.append(resultBar(e, r.res === "ok" ? "ok" : "bad",
        [`Corect: ${lettersOf(c.id, (oi) => c.o[oi][1])}`, `Selectat: ${lettersOf(c.id, (oi) => (r.sel || []).includes(oi))}`], redo));
      return wrap;
    }

    card.append(stem("Ce structură se află sub dreptunghiul albastru?", "p"), plate, tools);
    if (!r.done) {
      const inp = el("input", { type: "text", id: "clozeIn", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "done", placeholder: "Scrie denumirea în română", value: r.typed || "", "aria-label": "Denumirea structurii" });
      inp.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); checkText(c, inp.value); } });
      card.append(el("div", { class: "answer-row" }, inp,
        el("button", { class: "btn primary desk", type: "button", onclick: () => checkText(c, inp.value), text: "Verifică" }),
        el("button", { class: "btn", type: "button", onclick: () => checkText(c, inp.value, true), text: "Arată răspunsul" })));
      wrap.append(card);
      return wrap;
    }
    card.append(reveal());
    if (r.res !== "ok" && r.typed) card.append(el("div", { class: "selfgrade" },
      el("button", { class: "btn", type: "button", onclick: () => { r.res = "ok"; r.t = Date.now(); save(); render(); }, text: "Am scris corect, consideră răspunsul bun" })));
    wrap.append(card);
    wrap.append(resultBar(e, r.res === "ok" ? "ok" : "bad", [`Răspuns: ${c.ans}`, `Scris: ${r.typed || "–"}`], redo, false));
    return wrap;
  };
  const checkText = (c, typed, give) => {
    const r = store.img[c.id] = { typed: (typed || "").trim(), done: true, res: "bad", how: "text", t: Date.now() };
    if (r.typed && accepts(c, r.typed)) r.res = "ok";
    if (give && !r.typed) r.res = "bad";
    save(); render(false, true);
  };

  // ---------- imagine pe tot ecranul, cu zoom ----------
  const zoomS = { z: 1, inner: null };
  const zoomBody = $("#zoomBody");
  const setZoom = (z, cx, cy) => {
    const inner = zoomS.inner; if (!inner) return;
    const W = zoomBody.clientWidth, old = inner.offsetWidth || W;
    z = Math.min(6, Math.max(1, z));
    if (cx == null) { cx = W / 2; cy = zoomBody.clientHeight / 2; }
    const px = (zoomBody.scrollLeft + cx) / old, py = (zoomBody.scrollTop + cy) / (inner.offsetHeight || 1);
    zoomS.z = z; inner.style.width = Math.round(W * z) + "px";
    zoomBody.scrollLeft = px * inner.offsetWidth - cx;
    zoomBody.scrollTop = py * inner.offsetHeight - cy;
    $("#zoomLevel").textContent = Math.round(z * 100) + "%";
  };
  const openZoom = (c, revealed, others) => {
    zoomBody.textContent = "";
    const inner = plateInner(c, others);
    if (revealed) zoomBody.classList.add("revealed"); else zoomBody.classList.remove("revealed");
    zoomBody.append(inner); zoomS.inner = inner;
    $("#zoom").hidden = false; document.body.classList.add("noscroll");
    const start = isPhone() ? 2.2 : Math.max(1, Math.min(2, 1300 / zoomBody.clientWidth));
    inner.style.width = Math.round(zoomBody.clientWidth * start) + "px"; zoomS.z = start;
    $("#zoomLevel").textContent = Math.round(start * 100) + "%";
    const img = inner.querySelector("img");
    const center = () => requestAnimationFrame(() => scrollToTarget(zoomBody));
    if (img.complete) center(); else img.addEventListener("load", center, { once: true });
    $("#zoomClose").focus({ preventScroll: true });
  };
  const closeZoom = () => { $("#zoom").hidden = true; document.body.classList.remove("noscroll"); zoomS.inner = null; };
  $("#zoomClose").addEventListener("click", closeZoom);
  $("#zoomIn").addEventListener("click", () => setZoom(zoomS.z * 1.4));
  $("#zoomOut").addEventListener("click", () => setZoom(zoomS.z / 1.4));
  $("#zoomFit").addEventListener("click", () => setZoom(1));
  // ciupit cu două degete + dublu-tap
  let pinch = null, lastTap = 0;
  zoomBody.addEventListener("touchstart", (ev) => {
    if (ev.touches.length === 2) {
      const [a, b] = ev.touches, rect = zoomBody.getBoundingClientRect();
      pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z: zoomS.z,
        cx: (a.clientX + b.clientX) / 2 - rect.left, cy: (a.clientY + b.clientY) / 2 - rect.top };
    } else if (ev.touches.length === 1) {
      const t = Date.now(), tp = ev.touches[0];
      if (t - lastTap < 300) {
        const rect = zoomBody.getBoundingClientRect();
        setZoom(zoomS.z < 2.5 ? 3 : 1, tp.clientX - rect.left, tp.clientY - rect.top);
        ev.preventDefault(); lastTap = 0;
      } else lastTap = t;
    }
  }, { passive: false });
  zoomBody.addEventListener("touchmove", (ev) => {
    if (pinch && ev.touches.length === 2) {
      const [a, b] = ev.touches;
      setZoom(pinch.z * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch.d, pinch.cx, pinch.cy);
      ev.preventDefault();
    }
  }, { passive: false });
  zoomBody.addEventListener("gesturestart", (ev) => ev.preventDefault());
  zoomBody.addEventListener("touchend", (ev) => { if (ev.touches.length < 2) pinch = null; });
  zoomBody.addEventListener("wheel", (ev) => {
    if (!ev.ctrlKey) return;
    ev.preventDefault();
    const rect = zoomBody.getBoundingClientRect();
    setZoom(zoomS.z * (ev.deltaY < 0 ? 1.12 : 1 / 1.12), ev.clientX - rect.left, ev.clientY - rect.top);
  }, { passive: false });

  // ---------- răspunsuri ----------
  const toggle = (e, oi) => {
    const multi = e.k === "g" && e.it.tip === "CM";
    if (inTest()) {
      const cur = tAns(e);
      store.test.ans[e.it.id] = multi ? (cur.includes(oi) ? cur.filter((x) => x !== oi) : [...cur, oi]) : [oi];
    } else {
      const bag = bagOf(e);
      const r = bag[e.it.id] || (bag[e.it.id] = { sel: [], done: false });
      if (r.done) return;
      r.sel = multi ? (r.sel.includes(oi) ? r.sel.filter((x) => x !== oi) : [...r.sel, oi]) : [oi];
    }
    save(); render();
    const f = document.getElementById(`o-${e.it.id}-${oi}`); if (f) f.focus({ preventScroll: true });
  };
  const gradeEntry = (e, sel) => (e.k === "g" ? gradeQ(e.it, sel) : e.it.o[sel[0]][1] ? "ok" : "bad");
  const check = (e) => {
    const r = recOf(e);
    if (!r || !r.sel || !r.sel.length) return;
    r.done = true; r.t = Date.now();
    if (e.k === "i") r.how = "choice";
    r.res = gradeEntry(e, r.sel);
    save(); render(false, true);
  };

  // ---------- testul ----------
  const fmtDur = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  const fmtDate = (t) => new Date(t).toLocaleDateString("ro-RO", { day: "numeric", month: "short" }) + ", " + new Date(t).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });
  const poolFor = () => entriesFor(st.cap, store.testMode).filter((e) => passFilter(e, store.testPool));
  const startTest = () => {
    const pool = poolFor();
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const n = store.testN === 0 ? pool.length : Math.min(store.testN, pool.length);
    if (!n) return;
    store.test = { id: Date.now().toString(36), title: `${selTitle(st.cap)[0]} · ${n} întrebări`, ids: pool.slice(0, n).map((e) => [e.k, e.it.id]), ans: {}, idx: 0, start: Date.now(), finished: false };
    save(); render(); scrollTop();
  };
  const finishTest = (force) => {
    const t = store.test; if (!t) return;
    const es = t.ids.map(([k, id]) => entry(k, id)).filter((e) => e.it);
    const none = es.filter((e) => !(t.ans[e.it.id] || []).length).length;
    if (!force && none && !confirm(`Ai ${none} ${none === 1 ? "întrebare" : "întrebări"} fără răspuns. Termini testul?`)) return;
    let ok = 0, part = 0, bad = 0;
    const items = [], perCap = {};
    for (const e of es) {
      const sel = t.ans[e.it.id] || [];
      let res = "none";
      if (sel.length) {
        res = gradeEntry(e, sel);
        bagOf(e)[e.it.id] = { sel: [...sel], done: true, res, how: "choice", t: Date.now() };
      }
      if (res === "ok") ok++; else if (res === "part") part++; else if (res === "bad") bad++;
      const pc = perCap[e.it.cap] || (perCap[e.it.cap] = { n: 0, ok: 0 }); pc.n++; if (res === "ok") pc.ok++;
      items.push([e.k, e.it.id, res]);
    }
    t.finished = true; t.end = Date.now();
    t.result = { ok, part, bad, none, n: es.length, perCap };
    store.tests.unshift({ id: t.id, date: t.end, title: t.title, n: es.length, ok, part, bad, none, dur: t.end - t.start, items });
    store.tests = store.tests.slice(0, 30);
    save(); st.view = "test"; render(); scrollTop();
  };
  const reviewEntries = (items, onlyWrong) => items.filter((x) => !onlyWrong || x[2] !== "ok").map(([k, id]) => entry(k, id)).filter((e) => e.it);
  const openReview = (title, entries) => {
    if (!entries.length) { toast("Nu ai nimic de revăzut aici."); return; }
    st.custom = { title, entries }; st.view = "practice"; st.idx = 0; render(true); scrollTop();
  };
  const segCtl = (label, opts, cur, onPick) => el("div", { class: "ctl" },
    el("span", { class: "ctl-lbl", text: label }),
    el("div", { class: "seg", role: "radiogroup", "aria-label": label },
      opts.map(([v, t]) => el("button", { type: "button", role: "radio", "aria-checked": cur === v ? "true" : "false", onclick: () => onPick(v), text: t }))));
  const historyList = (limit) => {
    if (!store.tests.length) return el("p", { class: "muted", text: "Încă nu ai dat niciun test." });
    return el("ul", { class: "hist" }, store.tests.slice(0, limit).map((h) => {
      const pct = h.n ? Math.round((100 * h.ok) / h.n) : 0;
      return el("li", {},
        el("span", { class: "hist-main" }, el("b", { text: `${h.ok}/${h.n}` }), ` · ${pct}% · ${h.title.split(" · ")[0]}`),
        el("span", { class: "hist-meta", text: `${fmtDate(h.date)} · ${fmtDur(h.dur)}` }),
        el("span", { class: "hist-btns" },
          el("button", { class: "btn small", type: "button", onclick: () => openReview(`Test din ${fmtDate(h.date)}`, reviewEntries(h.items, false)), text: "Revezi" }),
          h.ok < h.n ? el("button", { class: "btn small", type: "button", onclick: () => openReview(`Greșelile din testul din ${fmtDate(h.date)}`, reviewEntries(h.items, true)), text: "Doar greșelile" }) : null));
    }));
  };
  const renderTestPanel = () => {
    const v = $("#vTest"); v.textContent = "";
    const t = store.test;
    const lastItems = () => ((store.tests.find((h) => h.id === t.id) || {}).items || []);
    if (t && t.finished && t.result) {
      const R = t.result, pct = R.n ? Math.round((100 * R.ok) / R.n) : 0;
      v.append(el("section", { class: "panel result-panel" },
        el("p", { class: "muted", text: t.title }),
        el("div", { class: "big-score" }, el("b", { text: `${R.ok}/${R.n}` }), el("span", { text: `${pct}% corecte` })),
        el("p", { class: "score-line", text: `Corecte ${R.ok} · Parțiale ${R.part} · Greșite ${R.bad} · Fără răspuns ${R.none} · Timp ${fmtDur(t.end - t.start)}` }),
        el("div", { class: "row-btns" },
          el("button", { class: "btn primary", type: "button", onclick: () => openReview("Revizuire test – greșelile", reviewEntries(lastItems(), true)), text: "Revezi greșelile" }),
          el("button", { class: "btn", type: "button", onclick: () => openReview("Revizuire test – toate întrebările", reviewEntries(lastItems(), false)), text: "Revezi tot testul" }),
          el("button", { class: "btn", type: "button", onclick: () => { store.test = null; save(); render(); }, text: "Test nou" })),
        el("h3", { text: "Pe capitole" }),
        el("ul", { class: "capres" }, Object.entries(R.perCap).sort((a, b) => a[0] - b[0]).map(([c, x]) =>
          el("li", {}, el("span", { text: `${capLabel(+c)}. ${short(+c)}` }), el("b", { text: `${x.ok}/${x.n}` }))))));
      return;
    }
    const pool = poolFor();
    const n = store.testN === 0 ? pool.length : Math.min(store.testN, pool.length);
    v.append(el("section", { class: "panel" },
      el("h2", { text: "Test" }),
      el("p", { class: "lead" }, "Întrebări la întâmplare din ", el("b", { text: selTitle(st.cap)[0].toLowerCase() }),
        ". Nu vezi răspunsurile până nu termini; la final primești scorul și poți revedea greșelile. Schimbi capitolele din cuprins."),
      el("div", { class: "form" },
        segCtl("Tip", [["grile", "Grile"], ["img", "Imagini"], ["mix", "Amestecate"]], store.testMode, (x) => { store.testMode = x; save(); render(); }),
        segCtl("Câte întrebări", [[10, "10"], [20, "20"], [50, "50"], [100, "100"], [0, "Toate"]], store.testN, (x) => { store.testN = x; save(); render(); }),
        segCtl("Din", [["all", "Toate"], ["todo", "Nerezolvate"], ["wrong", "Greșite"], ["marked", "Marcate"]], store.testPool, (x) => { store.testPool = x; save(); render(); })),
      el("p", { class: "muted", text: pool.length ? `Disponibile: ${pool.length} întrebări. Testul va avea ${n}.` : "Nu există întrebări pentru alegerea asta." }),
      el("button", { class: "btn primary big", type: "button", disabled: !pool.length, onclick: startTest, text: "Începe testul" })),
      el("section", { class: "panel" }, el("h3", { text: "Teste anterioare" }), historyList(5)));
  };

  // ---------- statistici ----------
  const pctOf = (s) => (s.done ? Math.round((100 * s.ok) / s.done) : 0);
  const statRow = (sel, label, kind) => {
    const s = statsOf(sel);
    return el("li", { class: "srow " + kind },
      el("button", { class: "srow-name", type: "button", onclick: () => pick(sel), title: "Exersează" }, el("span", { class: "srow-n", text: label[0] }), el("span", { text: label[1] })),
      el("span", { class: "srow-bar" }, bar(s)),
      el("span", { class: "srow-num" }, el("b", { text: `${s.done}/${s.total}` }), s.done ? ` · ${pctOf(s)}%` : ""),
      s.wrong ? el("button", { class: "btn small", type: "button", onclick: () => { st.filter = "wrong"; st.mode = "mix"; pick(sel); }, text: `Greșeli (${s.wrong})` }) : el("span"));
  };
  const renderStats = () => {
    const v = $("#vStats"); v.textContent = "";
    const s = statsOf("all"), marked = Object.keys(store.marks).filter((id) => QI[id] || CI[id]).length;
    v.append(el("section", { class: "tiles" },
      el("div", { class: "tile" }, el("b", { text: `${s.done}` }), el("span", { text: `rezolvate din ${s.total}` })),
      el("div", { class: "tile" }, el("b", { text: s.done ? `${pctOf(s)}%` : "–" }), el("span", { text: "corecte din cele rezolvate" })),
      el("div", { class: "tile" }, el("b", { text: `${s.wrong}` }), el("span", { text: "greșite de reluat" }),
        s.wrong ? el("button", { class: "btn small", type: "button", onclick: () => { st.filter = "wrong"; st.mode = "mix"; pick("all"); }, text: "Reia greșelile" }) : null),
      el("div", { class: "tile" }, el("b", { text: `${marked}` }), el("span", { text: "marcate" }),
        marked ? el("button", { class: "btn small", type: "button", onclick: () => { st.filter = "marked"; st.mode = "mix"; pick("all"); }, text: "Exersează marcatele" }) : null)));
    const list = el("ul", { class: "stable" });
    for (const g of GROUPS) {
      list.append(statRow(g.id, [g.label, g.name], "grp"));
      for (const c of g.caps) list.append(statRow(c, [capLabel(c), short(c)], "sub"));
    }
    v.append(el("section", { class: "panel" }, el("h3", { text: "Pe capitole" }),
      el("p", { class: "muted", text: "Rezolvate din total · procent corect din cele rezolvate. Apasă pe un capitol ca să exersezi din el." }), list));
    v.append(el("section", { class: "panel" }, el("h3", { text: "Teste anterioare" }), historyList(10)));
    v.append(transferPanel());
    if ("serviceWorker" in navigator && window.caches) v.append(offlinePanel());
  };

  // ---------- mutarea progresului ----------
  const b64 = { enc: (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); },
    dec: (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)) };
  const pipe = async (u8, Stream) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(Stream)).arrayBuffer());
  const exportCode = async () => {
    const only = (bag) => Object.fromEntries(Object.entries(bag).filter(([, r]) => r && r.done));
    const data = JSON.stringify({ v: 1, grile: only(store.grile), img: only(store.img), marks: store.marks, tests: store.tests.slice(0, 15) });
    const raw = new TextEncoder().encode(data);
    if (window.CompressionStream) { try { return "GA1:" + b64.enc(await pipe(raw, new CompressionStream("deflate-raw"))); } catch (e) { /* fără compresie */ } }
    return "GA0:" + b64.enc(raw);
  };
  const importCode = async (code) => {
    code = (code || "").trim().replace(/\s+/g, "");
    let raw;
    if (code.startsWith("GA1:")) raw = await pipe(b64.dec(code.slice(4)), new DecompressionStream("deflate-raw"));
    else if (code.startsWith("GA0:")) raw = b64.dec(code.slice(4));
    else throw new Error("cod");
    const d = JSON.parse(new TextDecoder().decode(raw));
    let n = 0;
    for (const bag of ["grile", "img"]) for (const [id, r] of Object.entries(d[bag] || {})) {
      const cur = store[bag][id];
      if (!cur || (r.t || 0) > (cur.t || 0) || (!cur.done && r.done)) { store[bag][id] = r; n++; }
    }
    for (const [id, t] of Object.entries(d.marks || {})) if (!store.marks[id]) store.marks[id] = t;
    const have = new Set(store.tests.map((x) => x.id));
    for (const h of d.tests || []) if (!have.has(h.id)) store.tests.push(h);
    store.tests.sort((a, b) => b.date - a.date); store.tests = store.tests.slice(0, 30);
    save(); return n;
  };
  let codeCache = "";
  const refreshCode = () => exportCode().then((c) => { codeCache = c; }).catch(() => {});
  const transferPanel = () => {
    refreshCode();
    const ta = el("textarea", { id: "codeBox", rows: "3", spellcheck: "false", autocapitalize: "off", autocorrect: "off", placeholder: "Lipește aici codul copiat de pe celălalt dispozitiv", "aria-label": "Codul progresului" });
    const file = el("input", { type: "file", accept: ".txt,text/plain", class: "vh", id: "codeFile" });
    const doImport = async (txt) => {
      try { const n = await importCode(txt); toast(`Progres importat: ${n} răspunsuri actualizate.`); render(); refreshCode(); }
      catch (e) { toast("Codul nu e valid. Copiază-l din nou, întreg."); }
    };
    file.addEventListener("change", async () => { const f = file.files[0]; if (f) doImport(await f.text()); file.value = ""; });
    return el("section", { class: "panel" },
      el("h3", { text: "Mută progresul pe alt dispozitiv" }),
      el("p", { class: "muted", text: "Progresul se păstrează separat pe fiecare dispozitiv. Ca să-l muți: pe dispozitivul de pe care pleci apeși „Copiază codul” (sau descarci fișierul), îl trimiți (Notițe, mesaj, AirDrop), apoi pe celălalt îl lipești aici și apeși „Importă”. Răspunsurile se combină, nu se șterge nimic." }),
      el("div", { class: "row-btns" },
        el("button", { class: "btn primary", type: "button", onclick: () => {
          const code = codeCache;
          const fallback = () => { ta.value = code; ta.focus(); ta.select(); toast("Codul e în căsuța de mai jos; copiază-l de acolo."); };
          if (!code) { toast("Codul se pregătește, mai apasă o dată."); refreshCode(); return; }
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(() => toast("Codul a fost copiat. Lipește-l pe celălalt dispozitiv."), fallback);
          else fallback();
        }, text: "Copiază codul" }),
        el("button", { class: "btn", type: "button", onclick: async () => {
          const code = await exportCode(), a = el("a", { href: URL.createObjectURL(new Blob([code], { type: "text/plain" })), download: `progres-grile-anatomie-${new Date().toISOString().slice(0, 10)}.txt` });
          document.body.append(a); a.click(); a.remove();
        }, text: "Descarcă fișierul" })),
      ta,
      el("div", { class: "row-btns" },
        el("button", { class: "btn primary", type: "button", onclick: () => doImport(ta.value), text: "Importă codul" }),
        el("label", { class: "btn", for: "codeFile", text: "Importă din fișier" }), file));
  };
  const offlinePanel = () => {
    const st2 = el("p", { class: "muted", id: "offState", text: "Întrebările merg fără internet după prima deschidere. Imaginile se salvează pe măsură ce le deschizi; le poți descărca pe toate acum." });
    const btn = el("button", { class: "btn", type: "button", text: "Descarcă toate imaginile (aprox. 11 MB)" });
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      const srcs = Object.values(PLATES).map((p) => p.src);
      const cache = await caches.open("grile-img-v1");
      let i = 0;
      for (const s of srcs) {
        try { if (!(await cache.match(s))) { const r = await fetch(s); if (r.ok) await cache.put(s, r); } } catch (e) { /* continuăm */ }
        i++; btn.textContent = `Se descarcă… ${i}/${srcs.length}`;
      }
      btn.textContent = "Imaginile sunt salvate pentru folosire fără internet";
    });
    return el("section", { class: "panel" }, el("h3", { text: "Fără internet" }), st2, btn);
  };

  // ---------- randare ----------
  const applyTheme = () => {
    for (const b of document.querySelectorAll("[data-theme-btn]")) b.setAttribute("aria-checked", b.dataset.themeBtn === store.theme);
    if (store.theme === "auto") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = store.theme;
    const metas = document.querySelectorAll('meta[name="theme-color"]');
    metas.forEach((m, i) => m.setAttribute("content", store.theme === "dark" ? "#191F28" : store.theme === "light" ? "#FFFFFF" : i ? "#191F28" : "#FFFFFF"));
  };
  let timerI = 0;
  const render = (rebuild = false, focusResult = false) => {
    applyTheme();
    const T = inTest();
    store.last = { cap: st.cap, mode: st.mode, filter: st.filter, view: st.view }; save();
    renderViews(); renderChapters();
    const showQ = st.view === "practice" || T;
    $("#vPractice").hidden = !showQ; $("#vTest").hidden = st.view !== "test" || T; $("#vStats").hidden = st.view !== "stats";
    $("#pager").hidden = !showQ; document.body.classList.toggle("has-pager", showQ);
    $("#setBtn").hidden = !(st.view === "practice"); $("#controls").hidden = st.view !== "practice";
    $("#testbar").hidden = !T; $("#custombar").hidden = !(st.view === "practice" && st.custom);
    clearInterval(timerI);
    document.body.classList.toggle("testing", T);

    let tNum, tTitle;
    if (st.view === "stats") { tNum = "Statistici"; tTitle = "Progresul tău"; }
    else if (st.view === "test") { tNum = T ? "Test în desfășurare" : "Test"; tTitle = T ? store.test.title : selTitle(st.cap)[1]; }
    else if (st.custom) { tNum = "Revizuire"; tTitle = st.custom.title; }
    else [tNum, tTitle] = selTitle(st.cap);
    $("#capNum").textContent = tNum; $("#capTitle").textContent = tTitle;
    renderHeadProgress();
    document.title = tNum + " – grile de anatomie";

    if (st.view === "stats") { renderStats(); $("#mcount").textContent = ""; return; }
    if (st.view === "test" && !T) { renderTestPanel(); $("#mcount").textContent = ""; return; }

    if (T) {
      st.list = store.test.ids.map(([k, id]) => entry(k, id)).filter((e) => e.it);
      st.idx = Math.min(store.test.idx || 0, Math.max(0, st.list.length - 1));
      const answered = st.list.filter((e) => tAns(e).length).length;
      const tick = () => { $("#testInfo").textContent = `Răspunse ${answered}/${st.list.length} · ${fmtDur(Date.now() - store.test.start)}`; };
      tick(); timerI = setInterval(tick, 1000);
    } else {
      if (rebuild) buildList();
      for (const b of document.querySelectorAll("[data-mode]")) b.setAttribute("aria-checked", b.dataset.mode === st.mode);
      for (const b of document.querySelectorAll("[data-cloze]")) b.setAttribute("aria-checked", b.dataset.cloze === store.cloze);
      $("#ctlCloze").hidden = st.mode === "grile"; $("#ctlMode").hidden = !!st.custom; $("#ctlFilter").hidden = !!st.custom;
      $("#filter").value = st.filter;
      $("#shuffle").checked = !!store.shuffle; $("#shuffleQ").checked = !!store.shuffleQ;
      const k = posKey(); if (k) { store.pos[k] = st.idx; save(); }
    }
    renderRuler(T);
    const stage = $("#stage"); stage.textContent = "";
    const e = st.list[st.idx];
    if (!e) {
      stage.append(el("p", { class: "empty", text: st.filter === "wrong" ? "Nu ai întrebări greșite aici. Bravo!" : st.filter === "todo" ? "Ai rezolvat toate întrebările de aici." : st.filter === "marked" ? "Nu ai întrebări marcate aici. Apasă steaua de lângă o întrebare ca s-o marchezi." : "Nu există întrebări de acest tip aici." }));
    } else stage.append(e.k === "g" ? renderGrila(e, T) : renderCloze(e, T));
    const cnt = st.list.length ? `${st.idx + 1} din ${st.list.length}` : "0 întrebări";
    $("#count").textContent = cnt; $("#mcount").textContent = cnt;
    $("#prev").disabled = st.idx <= 0; $("#next").disabled = st.idx >= st.list.length - 1;
    renderAct(e, T);
    if (focusResult) { const v = stage.querySelector(".resultbar"); if (v) v.scrollIntoView({ block: "nearest", behavior: reduceMotion() ? "auto" : "smooth" }); }
  };
  // bara de progres din antet: cât ai rezolvat din selecția curentă
  function renderHeadProgress() {
    const hp = $("#hprog"), hs = $("#hstat");
    let ok = 0, bad = 0, n = 0, txt = "";
    if (inTest()) {
      n = store.test.ids.length; ok = Object.values(store.test.ans).filter((a) => a && a.length).length;
      txt = `${ok} din ${n} cu răspuns`;
      hp.dataset.mode = "test";
    } else if (st.view === "practice") {
      const es = st.custom ? st.custom.entries : entriesFor(st.cap, st.mode);
      n = es.length;
      for (const e of es) { const r = recOf(e); if (r && r.done) { if (r.res === "ok") ok++; else bad++; } }
      const d = ok + bad;
      txt = d ? `${d} din ${n} rezolvate · ${Math.round((100 * ok) / d)}% corecte` : `${n} întrebări, niciuna rezolvată încă`;
      hp.dataset.mode = "practice";
    }
    hp.hidden = hs.hidden = !n;
    hp.querySelector(".hp-ok").style.width = `${(100 * ok) / (n || 1)}%`;
    hp.querySelector(".hp-bad").style.width = `${(100 * bad) / (n || 1)}%`;
    hs.textContent = txt;
  }
  // butonul mare din bara de jos (telefon)
  const renderAct = (e, T) => {
    const a = $("#act");
    a.onclick = null; a.disabled = false;
    if (!e) { a.textContent = "–"; a.disabled = true; return; }
    if (T) {
      const last = st.idx >= st.list.length - 1;
      a.textContent = last ? "Termină testul" : "Următoarea"; a.onclick = () => (last ? finishTest() : go(1)); return;
    }
    const r = recOf(e);
    if (r && r.done) {
      a.textContent = st.idx >= st.list.length - 1 ? "Ultima întrebare" : "Următoarea";
      a.disabled = st.idx >= st.list.length - 1; a.onclick = () => go(1); return;
    }
    if (e.k === "i" && store.cloze === "text") { a.textContent = "Verifică"; a.onclick = () => checkText(e.it, ($("#clozeIn") || {}).value || ""); return; }
    a.textContent = "Verifică"; a.disabled = !(r && r.sel && r.sel.length); a.onclick = () => check(e);
  };
  const scrollTop = () => window.scrollTo({ top: 0, behavior: "auto" });
  const go = (d) => {
    const n = st.idx + d; if (n < 0 || n >= st.list.length) return;
    jump(n);
  };
  const jump = (n) => {
    st.idx = n; if (inTest()) store.test.idx = n;
    render(); scrollTop();
  };

  // ---------- evenimente ----------
  const side = $("#side"), scrim = $("#scrim");
  function closeSide() { side.classList.remove("open"); closeSheet(); scrim.hidden = true; $("#menuBtn").setAttribute("aria-expanded", "false"); document.body.classList.remove("noscroll"); }
  function closeSheet() { $("#controls").classList.remove("open"); $("#setBtn").setAttribute("aria-expanded", "false"); }
  $("#menuBtn").addEventListener("click", () => { side.classList.add("open"); scrim.hidden = false; $("#menuBtn").setAttribute("aria-expanded", "true"); document.body.classList.add("noscroll"); });
  $("#setBtn").addEventListener("click", () => { $("#controls").classList.add("open"); scrim.hidden = false; $("#setBtn").setAttribute("aria-expanded", "true"); document.body.classList.add("noscroll"); });
  $("#setClose").addEventListener("click", closeSide);
  scrim.addEventListener("click", closeSide);
  for (const b of document.querySelectorAll("[data-view]")) b.addEventListener("click", () => {
    st.view = b.dataset.view; if (st.view !== "practice") st.custom = null;
    closeSide(); render(true); scrollTop();
  });
  $("#exitCustom").addEventListener("click", () => { st.custom = null; render(true); scrollTop(); });
  $("#endTest").addEventListener("click", () => finishTest());
  $("#quitTest").addEventListener("click", () => { if (confirm("Renunți la test? Răspunsurile din el nu se salvează.")) { store.test = null; save(); render(); } });
  $("#prev").addEventListener("click", () => go(-1));
  $("#next").addEventListener("click", () => go(1));
  for (const b of document.querySelectorAll("[data-mode]")) b.addEventListener("click", () => { st.mode = b.dataset.mode; render(true); });
  for (const b of document.querySelectorAll("[data-cloze]")) b.addEventListener("click", () => { store.cloze = b.dataset.cloze; save(); render(); });
  for (const b of document.querySelectorAll("[data-theme-btn]")) b.addEventListener("click", () => { store.theme = b.dataset.themeBtn; save(); render(); });
  $("#filter").addEventListener("change", (ev) => { st.filter = ev.target.value; render(true); });
  $("#shuffle").addEventListener("change", (ev) => { store.shuffle = ev.target.checked; store.perm = {}; save(); render(); });
  $("#shuffleQ").addEventListener("change", (ev) => { store.shuffleQ = ev.target.checked; if (store.shuffleQ) store.seed = Math.floor(Math.random() * 1e9); save(); render(true); });
  $("#resetCap").addEventListener("click", () => {
    const what = selTitle(st.cap)[0].toLowerCase();
    if (!confirm(`Ștergi progresul pentru ${what} (${st.mode === "grile" ? "grile" : st.mode === "img" ? "imagini" : "grile și imagini"})?`)) return;
    for (const e of entriesFor(st.cap, st.mode)) delete bagOf(e)[e.it.id];
    save(); render(true);
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") { if (!$("#zoom").hidden) closeZoom(); else closeSide(); return; }
    if (!$("#zoom").hidden) { if (ev.key === "+" || ev.key === "=") setZoom(zoomS.z * 1.4); if (ev.key === "-") setZoom(zoomS.z / 1.4); return; }
    const tag = (ev.target.tagName || "").toLowerCase();
    if ((tag === "input" && ev.target.type === "text") || tag === "textarea" || tag === "select" || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if ($("#vPractice").hidden) return;
    if (ev.key === "ArrowLeft") { ev.preventDefault(); go(-1); return; }
    if (ev.key === "ArrowRight") { ev.preventDefault(); go(1); return; }
    const e = st.list[st.idx]; if (!e) return;
    const T = inTest();
    if (ev.key.toLowerCase() === "m") { toggleMark(e.it.id); return; }
    if (!T && e.k === "i" && store.cloze !== "choice" && !isDone(e)) return;
    const done = !T && isDone(e), k = ev.key.toUpperCase();
    let pos = LET.indexOf(k); if (pos < 0 && /^[1-5]$/.test(k)) pos = Number(k) - 1;
    if (pos >= 0 && !done) { ev.preventDefault(); toggle(e, permFor(e.it.id)[pos]); return; }
    if (ev.key === "Enter" && tag !== "button") { ev.preventDefault(); if (T || done) go(1); else check(e); }
  });
  // glisare stânga/dreapta între întrebări
  let sw = null;
  const stageEl = $("#stage");
  stageEl.addEventListener("touchstart", (ev) => {
    if (ev.touches.length !== 1 || ev.target.closest(".plate.z2, input, textarea")) { sw = null; return; }
    const t = ev.touches[0]; sw = { x: t.clientX, y: t.clientY, t: Date.now() };
  }, { passive: true });
  stageEl.addEventListener("touchend", (ev) => {
    if (!sw) return;
    const t = ev.changedTouches[0], dx = t.clientX - sw.x, dy = t.clientY - sw.y;
    if (Math.abs(dx) > 70 && Math.abs(dy) < Math.abs(dx) * 0.5 && Date.now() - sw.t < 700) {
      const n = st.idx + (dx < 0 ? 1 : -1);
      if (n >= 0 && n < st.list.length) {
        stageEl.classList.remove("swl", "swr"); void stageEl.offsetWidth;
        if (!reduceMotion()) { stageEl.classList.add(dx < 0 ? "swl" : "swr"); setTimeout(() => stageEl.classList.remove("swl", "swr"), 260); }
        go(dx < 0 ? 1 : -1);
      }
    }
    sw = null;
  }, { passive: true });

  // sfat pentru iPhone: adaugă pe ecranul principal
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
  if (ios && !standalone && !store.tipDone) {
    $("#iosTip").hidden = false;
    $("#iosTipClose").addEventListener("click", () => { store.tipDone = true; save(); $("#iosTip").hidden = true; });
  }

  render(true);
})();
