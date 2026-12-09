/* Maison Oydin — storefront logic v2 (vanilla JS, no build step) */
(() => {
  "use strict";
  const CFG = window.SHOP_CONFIG, CAT = window.CATALOG, I18N = window.I18N;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  { // yetkazish chegarasi matnlarda admin paneldagi qiymatga mos bo'lsin
    const ff = String(CAT.delivery.freeFrom).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    const fix = o => { for (const k in o) { if (typeof o[k] === "string") o[k] = o[k].replace(/300 000/g, ff); else if (o[k] && typeof o[k] === "object") fix(o[k]); } };
    if (ff !== "300 000") fix(I18N);
  }
  CAT.products = CAT.products.filter(p => !p.hidden);   // admin paneldan yashirilganlar ko'rinmaydi
  const byId = Object.fromEntries(CAT.products.map(p => [p.id, p]));
  const flvById = Object.fromEntries(CAT.flavours.map(f => [f.id, f]));
  const html = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(pointer: fine)").matches;
  const BOX_ID = "L", BOX_N = 6, PAGE = 12;

  /* ---------- safe storage ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem("ms_" + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("ms_" + k, JSON.stringify(v)); } catch {} }
  };

  /* ---------- state ---------- */
  const state = {
    lang: store.get("lang", (navigator.language || "uz").slice(0, 2) === "ru" ? "ru" : "uz"),
    cart: store.get("cart", {}),
    favs: store.get("favs", []),
    promo: store.get("promo", ""),
    cat: "all", q: "", sort: "pop", step: 1, shown: PAGE, box: []
  };
  if (!I18N[state.lang]) state.lang = "uz";
  const t = (k) => (I18N[state.lang][k] ?? I18N.uz[k] ?? k);
  const P = (p) => p[state.lang] || p.uz;
  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  const money = (n) => new Intl.NumberFormat("ru-RU").format(Math.round(n)).replace(/\s/g, " ") + " " + t("soum");
  const src = (slug, v = "") => `assets/img/p/${slug}${v}.webp`;
  const img = (slug, alt, { cls = "", lazy = true, sizes = "(max-width:720px) 46vw, (max-width:1180px) 31vw, 24vw" } = {}) =>
    `<img class="${cls}" src="${src(slug)}" srcset="${src(slug, "-s")} 480w, ${src(slug)} 900w" sizes="${sizes}" alt="${esc(alt)}" ${lazy ? 'loading="lazy"' : ""} decoding="async">`;
  const flvImg = (f, cls = "") => `<img class="${cls}" src="assets/img/c/${f.img}.webp" alt="" style="${f.filter ? `filter:${f.filter} drop-shadow(0 10px 8px rgba(42,26,22,.25))` : ""}">`;

  /* ---------- smooth scroll (Lenis) ---------- */
  let lenis = null;
  if (window.Lenis && !reduced) {
    lenis = new window.Lenis({ autoRaf: true, lerp: 0.09, wheelMultiplier: 1 });
    html.classList.add("lenis");
  }
  function scrollToEl(target) {
    const el = typeof target === "string" ? $(target) : target;
    if (!el) return;
    if (lenis) lenis.scrollTo(el, { offset: -60, duration: 1.6 });
    else el.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  }

  /* ---------- i18n ---------- */
  function applyI18n() {
    html.lang = state.lang;
    $$("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
    $$("[data-i18n-html]").forEach(el => { el.innerHTML = t(el.dataset.i18nHtml); });
    $$("[data-i18n-ph]").forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
    $$(".lang button").forEach(b => b.classList.toggle("is-active", b.dataset.lang === state.lang));
    $("#heroTitle").innerHTML = t("hero.title").split("|").map(l => `<span class="ln"><span>${l}</span></span>`).join("");
    const words = t("marquee");
    $("#marquee").innerHTML = [...words, ...words, ...words, ...words].map(w => `<span>${esc(w)}</span>`).join("");
    $("#footAddr").textContent = CFG.address[state.lang] || CFG.address.uz;
    $("#sigPrice").textContent = money(byId.b.price);
    $("#boxPrice").textContent = money(byId[BOX_ID].price);
    renderTiles(); renderChips(); renderGrid(); renderBest(); renderFlavours(); renderBoxStatus();
    renderReviews(); renderFaq(); renderCart(); renderDates();
    if ($("#checkoutModal").classList.contains("is-open")) renderSummary();
    observeAll();
  }

  /* ---------- categories ---------- */
  const TILE_IMG = { cakes: "strawberry-cake", pastry: "eclair", macaron: "macarons", bakery: "croissant", drinks: "cappuccino", gifts: "gift-box" };
  function renderTiles() {
    $("#catTiles").innerHTML = CAT.categories.filter(c => c.id !== "all").map((c, i) => {
      const n = CAT.products.filter(p => p.cat === c.id).length;
      return `<button class="tile reveal-tile" style="--i:${i}" data-cat="${c.id}" data-jump="#shop" data-cursor="${esc(t("nav.shop"))}">
        ${img(TILE_IMG[c.id], c[state.lang], { sizes: "(max-width:720px) 62vw, 20vw" })}
        <sup>${n}</sup>
        <span class="tile__go"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M7 17 17 7M8 7h9v9"/></svg></span>
        <span class="tile__label"><b>${esc(c[state.lang])}</b><small>${esc(t("cat." + c.id))}</small></span>
      </button>`;
    }).join("");
  }

  /* ---------- catalog ---------- */
  function renderChips() {
    $("#chips").innerHTML = CAT.categories.map(c => {
      const n = c.id === "all" ? CAT.products.length : CAT.products.filter(p => p.cat === c.id).length;
      return `<button class="chip ${state.cat === c.id ? "is-active" : ""}" data-cat="${c.id}" role="tab">${esc(c[state.lang])}<sup>${n}</sup></button>`;
    }).join("");
  }
  function filtered() {
    const q = state.q.trim().toLowerCase();
    let list = CAT.products.filter(p => (state.cat === "all" || p.cat === state.cat) &&
      (!q || ["uz", "ru", "en"].some(l => (p[l].name + " " + p[l].desc).toLowerCase().includes(q))));
    if (state.sort === "low") list = [...list].sort((a, b) => a.price - b.price);
    if (state.sort === "high") list = [...list].sort((a, b) => b.price - a.price);
    return list;
  }
  const heart = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/></svg>`;
  function cardHtml(p, i, prev) {
    const L = P(p);
    const badge = p.badge ? `<span class="badge badge--${p.badge}">${esc(t("badge." + p.badge))}</span>` : "";
    return `<article class="card ${i < prev ? "in is-static" : ""}" style="--i:${i % 4}" data-id="${p.id}">
      <div class="card__media" data-open="${p.id}" data-cursor="${esc(t("quick"))}">
        ${badge}
        <button class="fav ${state.favs.includes(p.id) ? "is-on" : ""}" data-fav="${p.id}" aria-label="favourite">${heart}</button>
        ${img(p.slug, L.name, { cls: "img1" })}
        <img class="img2" src="${src(p.slug, "-b")}" alt="" loading="lazy" decoding="async" onerror="this.remove()">
        <div class="card__quick">
          <button data-open="${p.id}">${esc(t("quick"))}</button>
          <button class="q-add" data-add="${p.id}">+ ${esc(t("add"))}</button>
        </div>
      </div>
      <div class="card__body">
        <div class="card__row"><h3 class="card__name" data-open="${p.id}">${esc(L.name)}</h3><span class="card__price">${money(p.price)}</span></div>
        <div class="card__row"><span class="card__unit">${esc(L.unit)}</span><span class="card__rating"><b>★</b> ${p.rating.toFixed(1)}</span></div>
        <button class="card__add-m" data-add="${p.id}">+ ${esc(t("add"))}</button>
      </div>
    </article>`;
  }
  function renderGrid(prev = 0) {
    const list = filtered(), shown = list.slice(0, state.shown);
    $("#grid").innerHTML = shown.map((p, i) => cardHtml(p, i, prev)).join("");
    $("#empty").hidden = list.length > 0;
    $("#moreWrap").hidden = list.length === 0;
    $("#moreCount").textContent = `${shown.length} / ${t("shop.count").replace("{n}", list.length)}`;
    $("#moreBar").style.width = (list.length ? shown.length / list.length * 100 : 0) + "%";
    $("#moreBtn").hidden = shown.length >= list.length;
    observeAll();
  }
  function resetGrid() { state.shown = PAGE; renderGrid(); }

  /* ---------- bestsellers ---------- */
  function renderBest() {
    $("#bestTrack").innerHTML = CAT.bestsellers.map(id => byId[id]).filter(Boolean).map((p, i) => `
      <article class="bcard">
        <span class="bcard__n">${String(i + 1).padStart(2, "0")}</span>
        <div class="bcard__media" data-open="${p.id}" data-cursor="${esc(t("quick"))}">${img(p.slug, P(p).name, { sizes: "(max-width:720px) 72vw, 26vw" })}</div>
        <div class="bcard__body"><div><h3>${esc(P(p).name)}</h3><p>${money(p.price)}</p></div>
          <button class="bcard__add" data-add="${p.id}" aria-label="${esc(t("add"))}">+</button></div>
      </article>`).join("");
    requestAnimationFrame(layoutBest);
  }
  const best = $("#best");
  let bestPinned = false;
  function layoutBest() {
    const track = $("#bestTrack");
    bestPinned = innerWidth > 960 && fine && !reduced;
    best.classList.toggle("is-pinned", bestPinned);
    if (bestPinned) {
      const dist = Math.max(0, track.scrollWidth - innerWidth);
      best.style.height = (innerHeight + dist) + "px";
    } else { best.style.height = ""; track.style.transform = ""; }
  }

  /* ---------- box builder ---------- */
  function renderFlavours() {
    $("#flavours").innerHTML = CAT.flavours.map(f => {
      const n = state.box.filter(x => x === f.id).length;
      return `<button class="flv" data-flv="${f.id}">${flvImg(f)}<span>${esc(f[state.lang])}</span><b class="${n ? "has" : ""}">${n}</b></button>`;
    }).join("");
    if (!$("#boxSlots").children.length) $("#boxSlots").innerHTML = [...Array(BOX_N)].map((_, i) => `<div class="slot" data-slot="${i}"></div>`).join("");
    $("#boxDots").innerHTML = [...Array(BOX_N)].map((_, i) => `<i class="${i < state.box.length ? "on" : ""}"></i>`).join("");
  }
  function paintSlot(i, animate) {
    const s = $(`#boxSlots [data-slot="${i}"]`), id = state.box[i];
    s.classList.toggle("is-filled", !!id);
    s.innerHTML = id ? flvImg(flvById[id]) : "";
    if (id && !animate) s.firstElementChild.style.animation = "none";
  }
  function renderBoxStatus() {
    const left = BOX_N - state.box.length;
    $("#boxStatus").textContent = left ? t("box.left").replace("{n}", left) : t("box.full");
    $("#boxAdd").disabled = left > 0;
    $("#giftbox").classList.toggle("is-full", left === 0);
    $$("#boxDots i").forEach((d, i) => d.classList.toggle("on", i < state.box.length));
    $$("#flavours .flv").forEach(b => { const n = state.box.filter(x => x === b.dataset.flv).length; const c = b.querySelector("b"); c.textContent = n; c.classList.toggle("has", n > 0); });
  }
  function boxAdd(id) {
    if (state.box.length >= BOX_N) { $("#giftbox").animate([{ transform: "translateX(0)" }, { transform: "translateX(-8px)" }, { transform: "translateX(8px)" }, { transform: "translateX(0)" }], { duration: 300 }); return; }
    state.box.push(id); paintSlot(state.box.length - 1, true); renderBoxStatus();
  }
  function boxRemove(i) {
    if (!state.box[i]) return;
    state.box.splice(i, 1);
    for (let k = 0; k < BOX_N; k++) paintSlot(k, false);
    renderBoxStatus();
  }
  function boxReset() { state.box = []; for (let k = 0; k < BOX_N; k++) paintSlot(k, false); renderBoxStatus(); }
  function boxRandom() {
    const ids = CAT.flavours.map(f => f.id);
    let k = 0;
    while (state.box.length + k < BOX_N) { const id = ids[Math.floor(Math.random() * ids.length)]; setTimeout(() => boxAdd(id), k * 140); k++; }
  }
  const flvNames = (flv) => {
    const c = {}; [...flv].forEach(d => { c[d] = (c[d] || 0) + 1; });
    return Object.entries(c).map(([d, n]) => (flvById[d]?.[state.lang] || d) + (n > 1 ? ` ×${n}` : "")).join(", ");
  };

  /* ---------- reviews, faq, insta ---------- */
  function renderReviews() {
    $("#reviews").innerHTML = t("reviews").map(r => `<article class="review reveal">
      <div class="review__q">“</div><p>${esc(r.t)}</p>
      <footer><i>${esc(r.n[0])}</i><div><b>${esc(r.n)}</b><small>${esc(r.c)} · <span style="color:var(--gold)">★★★★★</span></small></div></footer></article>`).join("");
  }
  function renderFaq() {
    $("#faqList").innerHTML = t("faq").map((f, i) => `<div class="acc ${i === 0 ? "is-open" : ""}">
      <button aria-expanded="${i === 0}">${esc(f.q)}<i></i></button>
      <div class="acc__a"><div><p>${esc(f.a)}</p></div></div></div>`).join("");
  }
  function renderInsta() {
    const pics = ["macarons", "pistachio-croissant", "berry-tart", "tiramisu", "bonbons", "pistachio-cake", "paris-brest", "love-box", "pistachio-latte", "dubai-chocolate", "cappuccino", "lemon-tart"];
    const one = pics.map(s => `<a href="${esc(CFG.instagram)}" target="_blank" rel="noopener" aria-label="Instagram"><img src="${src(s, "-s")}" alt="" loading="lazy"></a>`).join("");
    $("#instaRow").innerHTML = one + one;
  }

  /* ---------- cart ---------- */
  const parseKey = (k) => { const [id, flv = ""] = k.split("~"); return { id, flv }; };
  const cartLines = () => Object.entries(state.cart).map(([k, q]) => ({ k, q, ...parseKey(k) }))
    .filter(l => byId[l.id] && l.q > 0).map(l => ({ ...l, p: byId[l.id] }));
  function totals() {
    const lines = cartLines();
    const sub = lines.reduce((s, l) => s + l.p.price * l.q, 0);
    const pct = CAT.promo[state.promo] || 0;
    const disc = Math.round(sub * pct / 100);
    const pickup = $("#coForm")?.mode?.value === "pickup";
    const del = sub === 0 || pickup || sub >= CAT.delivery.freeFrom ? 0 : CAT.delivery.fee;
    return { sub, pct, disc, del, total: sub - disc + del, count: lines.reduce((s, l) => s + l.q, 0), pickup };
  }
  function save() { store.set("cart", state.cart); store.set("promo", state.promo); }
  function goBox() { closeAll(); scrollToEl("#box"); }
  function addToCart(key, n = 1, fromEl) {
    if (key === BOX_ID) { goBox(); return; }
    state.cart[key] = Math.min(20, (state.cart[key] || 0) + n);
    save(); renderCart();
    const c = $("#cartCount"); c.classList.remove("bump"); void c.offsetWidth; c.classList.add("bump");
    if (fromEl) flyToCart(fromEl);
    const { id, flv } = parseKey(key), p = byId[id];
    toast(`<img src="${src(p.slug, "-s")}" alt=""><span><b>${esc(P(p).name)}</b> ${esc(t("toast.added"))}${flv ? "" : ""}</span><button data-opencart>${esc(t("cart.title"))}</button>`);
  }
  function setQty(k, q) { if (q <= 0) delete state.cart[k]; else state.cart[k] = Math.min(20, q); save(); renderCart(); if ($("#checkoutModal").classList.contains("is-open")) renderSummary(); }
  function lineUnit(l) { return l.flv ? flvNames(l.flv) : P(l.p).unit; }
  function renderCart() {
    const lines = cartLines(), T = totals();
    const cnt = $("#cartCount"); cnt.textContent = T.count; cnt.classList.toggle("has", T.count > 0);
    const left = CAT.delivery.freeFrom - T.sub;
    $("#freeText").textContent = left > 0 ? t("cart.toFree").replace("{x}", money(left)) : t("cart.gotFree");
    $("#freeFill").style.width = Math.min(100, (T.sub / CAT.delivery.freeFrom) * 100) + "%";
    $("#freebar").hidden = lines.length === 0;
    $("#cartFoot").hidden = lines.length === 0;
    $("#cartItems").innerHTML = lines.length ? lines.map(l => `<div class="ci">
        <img src="${src(l.p.slug, "-s")}" alt="${esc(P(l.p).name)}" loading="lazy">
        <div><div class="ci__name">${esc(P(l.p).name)}</div><div class="ci__unit">${esc(lineUnit(l))}</div>
          <div class="qty"><button data-dec="${l.k}" aria-label="-">−</button><span>${l.q}</span><button data-inc="${l.k}" aria-label="+">+</button></div></div>
        <div class="ci__right"><span class="ci__price">${money(l.p.price * l.q)}</span><button class="ci__rm" data-rm="${l.k}">×</button></div></div>`).join("")
      : `<div class="cart-empty"><div class="cart-empty__art"><img src="assets/img/c/cut-macaron-pink.webp" alt=""></div><p>${esc(t("cart.empty"))}</p><button class="btn btn--dark" data-goshop>${esc(t("cart.emptyCta"))}</button></div>`;
    $("#totals").innerHTML = totalsHtml(T);
    $("#promoInput").value = state.promo;
  }
  function totalsHtml(T) {
    return `<div class="muted"><span>${esc(t("cart.sub"))}</span><span>${money(T.sub)}</span></div>
      ${T.disc ? `<div class="disc"><span>${esc(t("cart.discount"))} (${esc(state.promo)} −${T.pct}%)</span><span>−${money(T.disc)}</span></div>` : ""}
      <div class="muted"><span>${esc(t("cart.delivery"))}</span><span>${T.del ? money(T.del) : esc(t("cart.free"))}</span></div>
      <div class="grand"><span>${esc(t("cart.total"))}</span><b>${money(T.total)}</b></div>`;
  }
  function flyToCart(el) {
    const host = el.closest(".card, .pm, .signature, .bcard, .boxb");
    const srcEl = host?.querySelector(".card__media img, .pm__img img:not(.off), .signature__img img, .bcard__media img, .slot img");
    const target = $("#cartBtn");
    if (!srcEl || !target || reduced) return;
    const a = srcEl.getBoundingClientRect(), b = target.getBoundingClientRect();
    const g = srcEl.cloneNode(); g.removeAttribute("srcset"); g.className = "";
    Object.assign(g.style, { position: "fixed", left: a.left + "px", top: a.top + "px", width: a.width + "px", height: a.height + "px", objectFit: "cover", borderRadius: "20px", zIndex: 200, transition: "all .9s cubic-bezier(.6,-0.15,.3,1)", pointerEvents: "none", translate: "none", animation: "none" });
    document.body.appendChild(g);
    requestAnimationFrame(() => requestAnimationFrame(() => Object.assign(g.style, { left: b.left + b.width / 2 - 14 + "px", top: b.top + b.height / 2 - 14 + "px", width: "28px", height: "28px", opacity: .3, borderRadius: "50%" })));
    setTimeout(() => g.remove(), 950);
  }

  /* ---------- toast ---------- */
  let toastT;
  function toast(h) { const el = $("#toast"); el.innerHTML = h; el.classList.add("is-on"); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("is-on"), 3200); }

  /* ---------- overlays ---------- */
  let lastFocus;
  function lockScroll() { document.body.classList.add("lock"); lenis?.stop(); }
  function openDrawer() { lastFocus = document.activeElement; $("#drawer").classList.add("is-open"); $("#overlay").classList.add("is-on"); $("#drawer").setAttribute("aria-hidden", "false"); lockScroll(); setTimeout(() => $("#drawer .close").focus(), 50); }
  function closeDrawer() { $("#drawer").classList.remove("is-open"); $("#overlay").classList.remove("is-on"); $("#drawer").setAttribute("aria-hidden", "true"); unlockIfIdle(); }
  function openModal(id) { lastFocus = lastFocus || document.activeElement; const m = $(id); m.classList.add("is-open"); m.setAttribute("aria-hidden", "false"); lockScroll(); setTimeout(() => (m.querySelector("[data-close], input, button"))?.focus({ preventScroll: true }), 60); }
  function closeModal(m) { m.classList.remove("is-open"); m.setAttribute("aria-hidden", "true"); unlockIfIdle(); }
  function closeAll() { $$(".modal.is-open").forEach(closeModal); if ($("#drawer.is-open")) closeDrawer(); }
  function unlockIfIdle() { if (!$(".modal.is-open") && !$("#drawer.is-open")) { document.body.classList.remove("lock"); lenis?.start(); lastFocus?.focus?.({ preventScroll: true }); lastFocus = null; } }

  /* ---------- product modal ---------- */
  function openProduct(id) {
    const p = byId[id], L = P(p); let q = 1;
    const isBox = id === BOX_ID;
    $("#pmBody").innerHTML = `<div class="pm__img">
        <img src="${src(p.slug)}" alt="${esc(L.name)}">
        <img class="off" src="${src(p.slug, "-b")}" alt="" onerror="this.remove();document.querySelector('.pm__thumbs')?.remove()">
        <div class="pm__thumbs"><button class="is-on" data-pmimg="0"><img src="${src(p.slug, "-s")}" alt=""></button><button data-pmimg="1"><img src="${src(p.slug, "-b")}" alt=""></button></div>
      </div>
      <div class="pm__copy">
        <span class="kicker">${esc(p.badge ? t("badge." + p.badge) : "Maison Oydin")}</span>
        <h3>${esc(L.name)}</h3><div class="pm__unit">${esc(L.unit)} · <span style="color:var(--gold)">★</span> ${p.rating.toFixed(1)}</div>
        <div class="pm__price">${money(p.price)}</div>
        <p class="pm__desc">${esc(L.desc)}</p>
        <div class="pm__ing"><b>${esc(t("ingredients"))}</b>${esc(L.ing)}</div>
        <div class="pm__buy">${isBox ? "" : `<div class="qty" aria-label="${esc(t("qty"))}"><button data-pmq="-1">−</button><span id="pmQty">1</span><button data-pmq="1">+</button></div>`}
          <button class="btn btn--dark" id="pmAdd">${isBox ? esc(t("hero.cta2")) : `${esc(t("add"))} · <span id="pmSum">${money(p.price)}</span>`}</button></div>
      </div>`;
    $("#pmBody").onclick = (e) => {
      const b = e.target.closest("[data-pmq]");
      if (b) { q = Math.max(1, Math.min(20, q + +b.dataset.pmq)); $("#pmQty").textContent = q; $("#pmSum").textContent = money(p.price * q); }
      const th = e.target.closest("[data-pmimg]");
      if (th) { const k = +th.dataset.pmimg; $$(".pm__img > img").forEach((im, i) => im.classList.toggle("off", i !== k)); $$(".pm__thumbs button").forEach((x, i) => x.classList.toggle("is-on", i === k)); }
      if (e.target.closest("#pmAdd")) { if (isBox) return goBox(); addToCart(id, q, e.target); closeModal($("#productModal")); }
    };
    openModal("#productModal");
  }

  /* ---------- checkout ---------- */
  const SLOTS = ["09–11", "11–13", "13–15", "15–17", "17–19", "19–21"];
  function renderDates() {
    const box = $("#dates"); if (!box) return;
    const cur = $("#coForm").date?.value;
    const loc = { uz: "uz-UZ", ru: "ru-RU", en: "en-GB" }[state.lang];
    const days = [...Array(5)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d; });
    box.innerHTML = days.map((d, i) => {
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const wd = i === 0 ? t("today") : i === 1 ? t("tomorrow") : d.toLocaleDateString(loc, { weekday: "short" });
      return `<label><input type="radio" name="date" value="${iso}" ${(cur ? cur === iso : i === 0) ? "checked" : ""}><b><small>${esc(wd)}</small><span>${d.getDate()}</span></b></label>`;
    }).join("");
    const curS = $("#coForm").slot?.value;
    $("#slots").innerHTML = SLOTS.map((s, i) => `<label><input type="radio" name="slot" value="${s}" ${(curS ? curS === s : i === 1) ? "checked" : ""}><b>${s}</b></label>`).join("");
  }
  function renderSummary() {
    const T = totals();
    $("#coItems").innerHTML = cartLines().map(l => `<div class="cs"><div class="cs__img"><img src="${src(l.p.slug, "-s")}" alt=""><b>${l.q}</b></div>
      <div class="cs__name">${esc(P(l.p).name)}${l.flv ? `<small>${esc(flvNames(l.flv))}</small>` : ""}</div><div class="cs__price">${money(l.p.price * l.q)}</div></div>`).join("");
    $("#coTotals").innerHTML = totalsHtml(T);
  }
  const tgSvg = `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M21.9 4.3 18.7 19.4c-.2 1-.9 1.3-1.7.8l-4.9-3.6-2.4 2.3c-.3.3-.5.5-1 .5l.3-5 9.1-8.2c.4-.4-.1-.6-.6-.2L6.3 13 1.5 11.5c-1-.3-1-1 .2-1.5l18.9-7.3c.9-.3 1.6.2 1.3 1.6Z"/></svg>`;
  function goStep(n) {
    state.step = n;
    $$(".co__panel").forEach(p => p.classList.toggle("is-active", +p.dataset.step === n));
    $$("#coSteps li").forEach((li, i) => { li.classList.toggle("is-active", i + 1 === n); li.classList.toggle("is-done", i + 1 < n); });
    $("#coBack").style.visibility = n === 1 ? "hidden" : "visible";
    $("#coNext").innerHTML = n === 3 ? `${tgSvg}<span>${esc(t("co.payBtn"))}</span>` : `<span>${esc(t("co.next"))}</span>`;
    $("#coNext").classList.toggle("btn--tg", n === 3); $("#coNext").classList.toggle("btn--dark", n !== 3);
    $("#coAgree").hidden = n !== 3;
    $("#addrField").hidden = $("#coForm").mode.value === "pickup";
    renderSummary();
  }
  function setErr(name, msg) {
    const e = $(`[data-err="${name}"]`); if (e) e.textContent = msg || "";
    e?.closest(".field")?.classList.toggle("has-err", !!msg);
  }
  function validate(step) {
    const f = $("#coForm"); let ok = true;
    if (step === 1) {
      const nm = f.fullname.value.trim(); setErr("fullname", nm.length < 2 ? t("co.err.name") : ""); ok = nm.length >= 2;
      const digits = f.phone.value.replace(/\D/g, ""); const pOk = /^998\d{9}$/.test(digits);
      setErr("phone", pOk ? "" : t("co.err.phone")); ok = ok && pOk;
    }
    if (step === 2) {
      if (f.mode.value === "delivery") { const a = f.address.value.trim().length >= 5; setErr("address", a ? "" : t("co.err.address")); ok = a; }
      if (!f.date.value) { setErr("date", t("co.err.date")); ok = false; }
    }
    if (!ok) $(".field.has-err input")?.focus();
    return ok;
  }
  function phoneMask(e) {
    let d = e.target.value.replace(/\D/g, "");
    if (!d.startsWith("998")) d = "998" + d.replace(/^9?9?8?/, "");
    d = d.slice(0, 12);
    const p = [d.slice(0, 3), d.slice(3, 5), d.slice(5, 8), d.slice(8, 10), d.slice(10, 12)].filter(Boolean);
    e.target.value = "+" + p.join(" ");
  }

  /* ---------- order → Telegram ---------- */
  const PAY = { click: "k", payme: "p", uzum: "u", card: "v", cash: "n", qr: "q" };
  function shortId() { return (Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 4)).toUpperCase(); }
  function encodeStart(order) {
    // c + pay + mode + [productId + qty(base36)]... + "_" + orderId [+ "-" + PROMO] [+ "-x" + box flavours]
    let s = "c" + PAY[order.pay] + (order.mode === "pickup" ? "p" : "d");
    const agg = {};
    order.items.forEach(i => { agg[i.id] = (agg[i.id] || 0) + i.qty; });
    Object.entries(agg).forEach(([id, q]) => { s += id + Math.min(35, q).toString(36); });
    s += "_" + order.id;
    if (order.promo && (s + "-" + order.promo).length <= 64) s += "-" + order.promo;
    const flv = order.items.filter(i => i.flv).map(i => i.flv.repeat(i.qty)).join("");
    if (flv && (s + "-x" + flv).length <= 64) s += "-x" + flv;
    return s.slice(0, 64);
  }
  async function submitOrder() {
    const f = $("#coForm"), T = totals();
    const order = {
      id: shortId(), createdAt: new Date().toISOString(), lang: state.lang,
      name: f.fullname.value.trim(), phone: f.phone.value.replace(/\s/g, ""),
      mode: f.mode.value, address: f.mode.value === "delivery" ? f.address.value.trim() : "",
      date: f.date.value, slot: f.slot.value, note: f.note.value.trim(), pay: f.pay.value,
      promo: CAT.promo[state.promo] ? state.promo : "",
      items: cartLines().map(l => ({ id: l.p.id, qty: l.q, price: l.p.price, ...(l.flv ? { flv: l.flv } : {}) })),
      subtotal: T.sub, discount: T.disc, delivery: T.del, total: T.total
    };
    let start = encodeStart(order);
    const payLines = cartLines().map(l => [P(l.p).name, l.q, l.p.price * l.q]);
    const btn = $("#coNext"); btn.disabled = true;
    if (CFG.apiUrl) {
      try {
        const ctrl = new AbortController(); setTimeout(() => ctrl.abort(), 6000);
        const r = await fetch(CFG.apiUrl.replace(/\/$/, "") + "/api/order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(order), signal: ctrl.signal });
        if (r.ok) { const j = await r.json(); if (j.start) { start = j.start; order.id = j.id || order.id; } }
      } catch (e) { console.warn("Order API unavailable, using deep-link payload", e); }
    }
    btn.disabled = false;
    const hist = store.get("orders", []); hist.unshift(order); store.set("orders", hist.slice(0, 20));
    state.cart = {}; state.promo = ""; save(); renderCart();
    closeModal($("#checkoutModal")); f.reset(); goStep(1);
    const url = `https://t.me/${CFG.botUsername}?start=${start}`;
    if (order.pay === "qr") { showQrPay(order, start, payLines); return; }
    // To'g'ridan-to'g'ri botga: telefonda Telegram ilovasi darhol ochiladi, kompyuterda — yangi oynada.
    // Oyna (QR + tugma) faqat zaxira: brauzer ochishni to'sib qo'ysa yoki boshqa qurilmadan to'lash uchun.
    if (matchMedia("(pointer:coarse)").matches) location.href = url;
    else window.open(url, "_blank", "noopener");
    showTelegram(order.id, url);
    confetti();
  }
  function showTelegram(id, url) {
    $("#tgText").textContent = t("tg.text").replace("{id}", id);
    $("#tgLink").href = url;
    $("#qr").innerHTML = "";
    if (window.qrcode) { const q = qrcode(0, "M"); q.addData(url); q.make(); $("#qr").innerHTML = q.createImgTag(5, 0); $(".tg__qr").hidden = false; }
    else $(".tg__qr").hidden = true;
    $("#tgAuto").textContent = t("tg.auto");
    openModal("#tgModal");
  }
  /* ---------- QR to'lov (Oydin Pay, DEMO — pul yechilmaydi) ---------- */
  let qrWatch = null;
  function b64url(obj) { return btoa(unescape(encodeURIComponent(JSON.stringify(obj)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function showQrPay(order, start, lines) {
    const k = Array.from(crypto.getRandomValues(new Uint8Array(3)), b => b.toString(16).padStart(2, "0")).join("");
    const created = Date.now();
    const items = lines.slice(0, 6).map(([n, q, sum]) => [n.slice(0, 28), q, sum]);
    if (lines.length > 6) items.push([`+${lines.length - 6}`, 1, lines.slice(6).reduce((a, l) => a + l[2], 0)]);
    const data = { v: 1, id: order.id, a: order.total, s: order.subtotal, x: order.discount, d: order.delivery, p: order.promo, i: items,
      st: start, k, b: CFG.botUsername, l: state.lang, r: CFG.payRelay || "", t: created };
    const payUrl = new URL("pay.html", location.href).href.split("#")[0] + "#" + b64url(data);
    const tgUrl = `https://t.me/${CFG.botUsername}?start=` + ((start + "-y" + k).length <= 64 ? start + "-y" + k : start);
    const box = $("#qrPay"); box.classList.remove("is-paid", "is-expired");
    $("#qrAmount").textContent = money(order.total);
    $("#qrPaidAmount").textContent = money(order.total);
    $("#qrOrder").textContent = t("qr.order").replace("{id}", order.id);
    $("#qrPaidText").textContent = t("qr.paidText").replace("{id}", order.id);
    $("#qrSame").href = payUrl;
    $("#qrTg").href = tgUrl;
    $("#qrBig").innerHTML = "";
    if (window.qrcode) { const q = qrcode(0, "Q"); q.addData(payUrl); q.make(); $("#qrBig").innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }
    openModal("#qrModal");
    // to'lovni kutish: relay (boshqa telefon) + localStorage (shu brauzer)
    stopQrWatch();
    const paid = () => { if (box.classList.contains("is-paid")) return; stopQrWatch(); box.classList.add("is-paid"); if (!$("#qrModal").classList.contains("is-open")) openModal("#qrModal"); confetti(); };
    const W = qrWatch = { timer: null, es: null, onStore: null };
    if (CFG.payRelay && window.EventSource) {
      try {
        W.es = new EventSource(CFG.payRelay.replace(/\/$/, "") + "/sse");
        W.es.onmessage = (e) => { try { const m = JSON.parse(JSON.parse(e.data).message); if (m.id === order.id && m.k === k) paid(); } catch (_) {} };
      } catch (_) {}
    }
    W.onStore = (e) => { if (e.key === "oydinpay_last") { try { const m = JSON.parse(e.newValue); if (m.id === order.id && m.k === k) paid(); } catch (_) {} } };
    addEventListener("storage", W.onStore);
    const tick = () => {
      const left = Math.max(0, created + 15 * 60 * 1000 - Date.now());
      $("#qrTimer").textContent = left ? `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, "0")}` : t("qr.expired");
      if (!left) { box.classList.add("is-expired"); stopQrWatch(); }
    };
    tick(); W.timer = setInterval(tick, 1000);
  }
  function stopQrWatch() {
    if (!qrWatch) return;
    clearInterval(qrWatch.timer); qrWatch.es?.close(); removeEventListener("storage", qrWatch.onStore); qrWatch = null;
  }

  function confetti() {
    if (reduced) return;
    const colors = ["#B85C6E", "#EBC9BF", "#B8935F", "#93A577", "#F2DCD5", "#2A1A16"];
    for (let i = 0; i < 70; i++) {
      const c = document.createElement("i"); c.className = "confetti";
      c.style.left = Math.random() * 100 + "vw"; c.style.background = colors[i % colors.length];
      document.body.appendChild(c);
      const dx = (Math.random() - .5) * 240, rot = (Math.random() - .5) * 1440;
      c.animate([{ transform: "translate(0,0) rotate(0)", opacity: 1 }, { transform: `translate(${dx}px,${innerHeight + 60}px) rotate(${rot}deg)`, opacity: .9 }],
        { duration: 1800 + Math.random() * 1600, delay: Math.random() * 400, easing: "cubic-bezier(.2,.6,.4,1)" }).onfinish = () => c.remove();
    }
  }

  /* ---------- events ---------- */
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (a && a.getAttribute("href").length > 1) { e.preventDefault(); $("#nav").classList.remove("is-open"); $("#burger").classList.remove("is-open"); scrollToEl(a.getAttribute("href")); return; }
    const el = e.target.closest("[data-add],[data-open],[data-fav],[data-cat],[data-inc],[data-dec],[data-rm],[data-close],[data-opencart],[data-goshop],[data-lang],[data-flv],[data-slot],.acc button");
    if (!el) return;
    const d = el.dataset;
    if (d.fav) { e.stopPropagation(); const i = state.favs.indexOf(d.fav); i < 0 ? state.favs.push(d.fav) : state.favs.splice(i, 1); store.set("favs", state.favs); el.classList.toggle("is-on"); el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop"); return; }
    if (d.add) { e.stopPropagation(); addToCart(d.add, 1, el); return; }
    if (d.open) { openProduct(d.open); return; }
    if (d.cat) { state.cat = d.cat; renderChips(); resetGrid(); if (d.jump) scrollToEl(d.jump); return; }
    if (d.inc) return setQty(d.inc, state.cart[d.inc] + 1);
    if (d.dec) return setQty(d.dec, state.cart[d.dec] - 1);
    if (d.rm) return setQty(d.rm, 0);
    if (d.lang) { state.lang = d.lang; store.set("lang", d.lang); applyI18n(); return; }
    if (d.flv) { boxAdd(d.flv); return; }
    if (d.slot !== undefined) { boxRemove(+d.slot); return; }
    if ("opencart" in d) { $("#toast").classList.remove("is-on"); openDrawer(); return; }
    if ("goshop" in d) { closeDrawer(); scrollToEl("#shop"); return; }
    if ("close" in d) { const m = el.closest(".modal"); m ? closeModal(m) : closeDrawer(); return; }
    if (el.matches(".acc button")) { const ac = el.parentElement; const open = !ac.classList.contains("is-open"); ac.classList.toggle("is-open", open); el.setAttribute("aria-expanded", open); }
  });
  $("#cartBtn").addEventListener("click", openDrawer);
  $("#overlay").addEventListener("click", closeDrawer);
  $$(".modal").forEach(m => m.addEventListener("click", (e) => { if (e.target === m) closeModal(m); }));
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const m = $$(".modal.is-open").pop(); if (m) return closeModal(m);
    if ($("#drawer.is-open")) closeDrawer();
  });
  $("#search").addEventListener("input", (e) => { state.q = e.target.value; resetGrid(); });
  $("#sort").addEventListener("change", (e) => { state.sort = e.target.value; resetGrid(); });
  $("#moreBtn").addEventListener("click", () => { const prev = state.shown; state.shown += PAGE; renderGrid(prev); });
  $("#promoForm").addEventListener("submit", (e) => {
    e.preventDefault(); const code = $("#promoInput").value.trim().toUpperCase();
    if (CAT.promo[code]) { state.promo = code; toast(`<span>✦ <b>${esc(t("cart.promoOk"))}</b> −${CAT.promo[code]}%</span>`); }
    else { state.promo = ""; toast(`<span>${esc(t("cart.promoBad"))}</span>`); }
    save(); renderCart();
  });
  $("#toCheckout").addEventListener("click", () => { closeDrawer(); renderDates(); goStep(1); openModal("#checkoutModal"); });
  $("#coBack").addEventListener("click", () => goStep(Math.max(1, state.step - 1)));
  $("#coForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!validate(state.step)) return;
    if (state.step < 3) goStep(state.step + 1); else submitOrder();
  });
  $("#coForm").addEventListener("change", (e) => { if (e.target.name === "mode") { $("#addrField").hidden = e.target.value === "pickup"; renderSummary(); } });
  $("#coForm").addEventListener("input", (e) => { if (e.target.name && $(`[data-err="${e.target.name}"]`)?.textContent) setErr(e.target.name, ""); });
  $("#coForm").phone.addEventListener("input", phoneMask);
  $("#coForm").phone.addEventListener("focus", (e) => { if (!e.target.value) e.target.value = "+998 "; });
  $("#creditsBtn").addEventListener("click", () => openModal("#creditsModal"));
  $("#burger").addEventListener("click", () => { $("#nav").classList.toggle("is-open"); $("#burger").classList.toggle("is-open"); });
  $("#boxRandom").addEventListener("click", boxRandom);
  $("#boxReset").addEventListener("click", boxReset);
  $("#boxAdd").addEventListener("click", (e) => {
    if (state.box.length < BOX_N) return;
    addToCart(BOX_ID + "~" + state.box.join(""), 1, e.currentTarget);
    setTimeout(boxReset, 700);
  });

  /* ---------- reveal + counters ---------- */
  const io = new IntersectionObserver((ents) => ents.forEach(en => {
    if (!en.isIntersecting) return;
    en.target.classList.add("in"); io.unobserve(en.target);
    if (en.target.id === "stats") countUp();
  }), { threshold: .12, rootMargin: "0px 0px -6% 0px" });
  function observeAll() { $$(".reveal:not(.in), .rv-img:not(.in), .rv-wrap:not(.in), .tile:not(.in), .card:not(.in), #stats:not(.in)").forEach(el => io.observe(el)); }
  function countUp() {
    $$("[data-count]").forEach(el => {
      const end = +el.dataset.count, dec = +(el.dataset.dec || 0), suf = el.dataset.suffix || ""; const t0 = performance.now();
      const tick = (now) => { const k = Math.min(1, (now - t0) / 1800), v = end * (1 - Math.pow(1 - k, 3));
        el.textContent = (dec ? v.toFixed(dec) : Math.round(v).toLocaleString("ru-RU").replace(/\s/g, " ")) + suf; if (k < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
  }

  /* ---------- hero slideshow ---------- */
  const slides = $$("#heroSlides .slide"), dots = $$("#slideDots i");
  let si = 0;
  function nextSlide() {
    slides[si].classList.remove("is-on"); dots[si].classList.remove("is-on");
    si = (si + 1) % slides.length;
    slides[si].classList.add("is-on"); void dots[si].offsetWidth; dots[si].classList.add("is-on");
  }
  if (!reduced) setInterval(() => { if (!document.hidden) nextSlide(); }, 5500);

  /* ---------- scroll / pointer driven effects ---------- */
  const header = $("#header");
  const parallax = $$("[data-speed]");
  const floaters = $$(".floater");
  const bestTrack = $("#bestTrack"), bestProg = $("#bestProg"), bestVp = $("#bestViewport");
  let mx = 0, my = 0, cmx = 0, cmy = 0, lastY = scrollY;
  addEventListener("mousemove", (e) => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  function frame() {
    const y = scrollY, vh = innerHeight;
    // header
    header.classList.toggle("is-scrolled", y > 10);
    if (!$("#nav").classList.contains("is-open")) header.classList.toggle("is-hidden", y > 500 && y > lastY + 2);
    if (y < lastY - 2 || y < 500) header.classList.remove("is-hidden");
    lastY = y;
    if (!reduced) {
      // parallax
      for (const el of parallax) {
        const r = el.parentElement.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) continue;
        el.style.translate = `0 ${((r.top + r.height / 2 - vh / 2) * +el.dataset.speed).toFixed(1)}px`;
      }
      // hero floaters
      cmx += (mx - cmx) * .06; cmy += (my - cmy) * .06;
      if (y < vh * 1.2) for (const f of floaters) {
        const dpt = +f.dataset.depth;
        f.style.translate = `${(cmx * dpt * 22).toFixed(1)}px ${(cmy * dpt * 22 - y * dpt * .18).toFixed(1)}px`;
      }
    }
    // bestsellers
    if (bestPinned) {
      const top = best.offsetTop, h = best.offsetHeight - vh;
      const p = Math.min(1, Math.max(0, (y - top) / (h || 1)));
      const dist = bestTrack.scrollWidth - innerWidth;
      bestTrack.style.transform = `translate3d(${(-p * dist).toFixed(1)}px,0,0)`;
      bestProg.style.transform = `scaleX(${p})`;
    } else {
      const max = bestVp.scrollWidth - bestVp.clientWidth;
      bestProg.style.transform = `scaleX(${max > 0 ? bestVp.scrollLeft / max : 0})`;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  addEventListener("resize", () => { layoutBest(); }, { passive: true });

  /* ---------- custom cursor + magnetic ---------- */
  if (fine && !reduced) {
    const cur = $("#cursor"), lab = $("#cursorLabel");
    let cx = -100, cy = -100, tx = -100, ty = -100;
    addEventListener("mousemove", (e) => { tx = e.clientX; ty = e.clientY; cur.classList.add("is-on"); }, { passive: true });
    document.addEventListener("mouseleave", () => cur.classList.remove("is-on"));
    document.addEventListener("mouseover", (e) => {
      const lb = e.target.closest("[data-cursor]");
      const ln = e.target.closest("a, button, .tile, label, select, input, textarea");
      if (lb && !e.target.closest("button:not([data-open]), .fav")) { cur.className = "cursor is-on is-label"; lab.textContent = lb.dataset.cursor; }
      else if (ln) { cur.className = "cursor is-on is-link"; lab.textContent = ""; }
      else { cur.className = "cursor is-on"; lab.textContent = ""; }
    });
    (function loop() { cx += (tx - cx) * .2; cy += (ty - cy) * .2; cur.style.transform = `translate3d(${cx}px,${cy}px,0)`; requestAnimationFrame(loop); })();
    $$(".magnetic").forEach(m => {
      m.addEventListener("mousemove", (e) => { const r = m.getBoundingClientRect(); m.style.translate = `${((e.clientX - r.left - r.width / 2) * .25).toFixed(1)}px ${((e.clientY - r.top - r.height / 2) * .35).toFixed(1)}px`; });
      m.addEventListener("mouseleave", () => { m.style.transition = "translate .6s cubic-bezier(.22,.8,.24,1), transform .35s, background .3s, color .3s, box-shadow .3s"; m.style.translate = "0 0"; setTimeout(() => { m.style.transition = ""; }, 600); });
    });
  }

  /* ---------- links from config ---------- */
  const tgBase = `https://t.me/${CFG.botUsername}`;
  $("#giftTg").href = tgBase + "?start=custom"; $("#teaTg").href = tgBase + "?start=tea";
  $("#footTg").href = tgBase; $("#footIg").href = CFG.instagram; $("#instaLink").href = CFG.instagram;
  $("#footPhone").href = "tel:" + CFG.phone.replace(/\s/g, ""); $("#footPhone").textContent = CFG.phone;
  $("#year").textContent = new Date().getFullYear();

  /* ---------- boot + preloader ---------- */
  renderInsta();
  applyI18n();
  const ready = () => html.classList.add("is-ready");
  const pre = $("#preloader");
  if (html.classList.contains("no-preload") || reduced) {
    requestAnimationFrame(() => setTimeout(ready, 60));
  } else {
    lenis?.stop(); scrollTo(0, 0);
    const heroImg = $(".slide.is-on");
    const loaded = new Promise(r => (heroImg.complete && heroImg.naturalWidth) ? r() : (heroImg.addEventListener("load", r, { once: true }), heroImg.addEventListener("error", r, { once: true })));
    const fonts = document.fonts ? document.fonts.ready : Promise.resolve();
    let done = false, shown = 0;
    const t0 = performance.now();
    Promise.race([Promise.all([loaded, fonts]), new Promise(r => setTimeout(r, 4000))]).then(() => { done = true; });
    (function tick(now) {
      const el = now - t0;
      const target = done && el > 1300 ? 100 : Math.min(92, el / 14);
      shown += (target - shown) * .12;
      $("#preBar").style.width = shown + "%"; $("#preNum").textContent = Math.round(shown);
      if (shown > 99.4) {
        $("#preNum").textContent = 100;
        pre.classList.add("is-done");
        try { sessionStorage.setItem("ms_seen", "1"); } catch {}
        setTimeout(ready, 380);
        setTimeout(() => lenis?.start(), 900);
        return;
      }
      requestAnimationFrame(tick);
    })(t0);
  }
})();
