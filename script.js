(() => {
  const DAYS = window.ADVENT_DAYS;
  // Progress lives on this device only. The key was bumped to v2 to drop test data
  // saved by earlier versions of the page.
  const STORE_KEY = "adviento-chocolate-v2";
  try { localStorage.removeItem("adviento-sellos-v1"); } catch {}

  // Orden de las puertas en la caja (como en los calendarios de verdad, desordenadas)
  const ORDER = [7, 17, 22, 15, 2, 6, 20, 11, 10, 14, 24, 13, 4, 9, 21, 23, 1, 3, 16, 12, 5, 18, 19, 8];
  const SIZE = { 24: "big", 12: "big", 1: "wide", 15: "wide", 20: "wide", 9: "wide", 7: "tall", 13: "tall" };

  const SHAPES = {
    star: "M50 6 L62 38 L96 38 L68 58 L79 92 L50 71 L21 92 L32 58 L4 38 L38 38 Z",
    heart: "M50 88 C20 66 6 50 6 32 C6 18 17 8 30 8 C39 8 46 13 50 20 C54 13 61 8 70 8 C83 8 94 18 94 32 C94 50 80 66 50 88 Z",
    tree: "M50 4 L74 36 L62 36 L84 64 L68 64 L92 90 L8 90 L32 64 L16 64 L38 36 L26 36 Z",
    bell: "M50 8 C54 8 57 11 57 15 C72 19 80 32 80 50 L80 66 L90 78 L10 78 L20 66 L20 50 C20 32 28 19 43 15 C43 11 46 8 50 8 Z M42 82 A8 8 0 0 0 58 82 Z",
    round: "M50 8 A42 42 0 1 1 49.9 8 Z",
    square: "M24 10 H76 Q90 10 90 24 V76 Q90 90 76 90 H24 Q10 90 10 76 V24 Q10 10 24 10 Z",
  };
  // open doors stand almost perpendicular, so they barely overhang their neighbours
  const OPEN_ANGLE = -96;
  const SHAPE_CYCLE = ["star", "heart", "tree", "bell", "round", "square"];
  const SPARKS = ["#f6dc9a", "#e2b45a", "#fff3cc", "#f6ecd9"];
  const CRUMBS = ["#62331e", "#8a5434", "#341a0e"];

  const preview = new URLSearchParams(location.search).has("preview");
  const now = new Date();
  const month = now.getMonth(); // 11 = diciembre
  const date = now.getDate();

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const isMobile = () => matchMedia("(max-width: 560px)").matches;
  if (reduceMotion) gsap.globalTimeline.timeScale(50);

  const $ = (id) => document.getElementById(id);
  const box = $("box");
  const doors = $("doors");
  const dialog = $("card");
  const note = $("note");
  const doneBtn = $("done-btn");

  const state = load();
  const cells = new Map();
  let current = null;
  let busy = false;
  let todayGlow = null;

  /* ---------- state ---------- */
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY));
      return { opened: new Set(s?.opened || []), done: new Set(s?.done || []) };
    } catch {
      return { opened: new Set(), done: new Set() };
    }
  }
  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ opened: [...state.opened], done: [...state.done] }));
    } catch {
      toast("No se ha podido guardar el progreso en este navegador (¿modo privado?).");
    }
  }
  // Ask the browser to keep this data and not clear it when the device needs space.
  navigator.storage?.persist?.().catch(() => {});
  function isUnlocked(day) {
    if (preview) return true;
    if (month === 11) return date >= day;
    return month === 0; // en enero queda todo abierto como recuerdo
  }
  function stateOf(day) {
    if (!isUnlocked(day)) return "locked";
    if (state.done.has(day)) return "done";
    if (state.opened.has(day)) return "open";
    return "ready";
  }

  /* ---------- build ---------- */
  function splitTitle() {
    const h1 = $("title");
    h1.innerHTML = h1.innerHTML.split(/<br\s*\/?>/i).map((line) =>
      `<span class="line" aria-hidden="true">${line.trim().split(" ").map((w) =>
        `<span class="word">${[...w].map((c) => `<span class="ch">${c}</span>`).join("")}</span>`
      ).join(" ")}</span>`
    ).join("");
  }

  // where the embossed picture sits inside each chocolate shape
  const EMBOSS_Y = { star: 56, heart: 44, tree: 64, bell: 46, round: 50, square: 50 };

  function chocSvg(shape, emoji) {
    const d = SHAPES[shape];
    return `
      <svg class="choc" viewBox="0 0 100 100" aria-hidden="true">
        <path d="${d}" fill="url(#choc)"/>
        <path d="${d}" fill="none" stroke="rgba(255,226,196,.28)" stroke-width="3" stroke-linejoin="round" transform="translate(50 50) scale(.74) translate(-50 -50)"/>
        <path d="${d}" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="2" stroke-linejoin="round"/>
        <text x="50" y="${EMBOSS_Y[shape]}" font-size="${shape === "tree" || shape === "star" ? 24 : 30}" text-anchor="middle" dominant-baseline="central" filter="url(#emboss)">${emoji}</text>
      </svg>
      <svg class="mold" viewBox="0 0 100 100" aria-hidden="true">
        <path d="${d}" fill="rgba(255,255,255,.05)" stroke="rgba(255,236,210,.4)" stroke-width="2" stroke-dasharray="5 4" stroke-linejoin="round"/>
      </svg>`;
  }

  function buildDoors() {
    ORDER.forEach((day) => {
      const d = DAYS.find((x) => x.day === day);
      const shape = SHAPE_CYCLE[(day - 1) % SHAPE_CYCLE.length];
      const li = document.createElement("li");
      li.className = `cell ${SIZE[day] || ""}`;
      li.innerHTML = `
        <button class="door-btn">
          <span class="tray">${chocSvg(shape, d.emoji)}<span class="eaten">hecho</span></span>
          <span class="flap">
            <span class="front"><span class="num">${day}</span></span>
            <span class="backside"></span>
          </span>
        </button>`;
      if (!preview && month === 11 && date === day) {
        const s = document.createElement("span");
        s.className = "sticker";
        li.classList.add("today");
        s.textContent = "hoy";
        li.querySelector(".front").appendChild(s);
      }
      const parts = {
        li,
        btn: li.querySelector(".door-btn"),
        flap: li.querySelector(".flap"),
        front: li.querySelector(".front"),
        choc: li.querySelector(".choc"),
        mold: li.querySelector(".mold"),
        eaten: li.querySelector(".eaten"),
        num: li.querySelector(".num"),
      };
      cells.set(day, { d, ...parts });
      doors.appendChild(li);

      const st = stateOf(day);
      gsap.set(parts.choc, { autoAlpha: st === "open" ? 1 : 0 });
      gsap.set([parts.mold, parts.eaten], { autoAlpha: st === "done" ? 1 : 0 });
      refreshCell(day);

      parts.btn.addEventListener("click", () => onDoor(day));
      if (finePointer && !reduceMotion) {
        parts.btn.addEventListener("pointerenter", () => {
          if (stateOf(day) === "ready" && !busy) gsap.to(parts.flap, { rotationY: -16, duration: .35, ease: "power2.out" });
          gsap.fromTo(parts.num, { backgroundPosition: "100% 0" }, { backgroundPosition: "0% 0", duration: .8, ease: "power2.out" });
        });
        parts.btn.addEventListener("pointerleave", () => {
          if (stateOf(day) === "ready" && !busy) gsap.to(parts.flap, { rotationY: 0, duration: .4, ease: "power2.out" });
        });
      }
    });
  }

  function refreshCell(day) {
    const c = cells.get(day);
    const st = stateOf(day);
    c.li.classList.toggle("is-locked", st === "locked");
    c.li.classList.toggle("is-ready", st === "ready");
    c.li.classList.toggle("is-open", st === "open" || st === "done");
    c.li.classList.toggle("is-done", st === "done");
    c.btn.setAttribute("aria-label",
      st === "locked" ? `Día ${day}, se abre el ${day} de diciembre`
      : st === "ready" ? `Día ${day}, listo para abrir`
      : `Día ${day}: ${c.d.title}${st === "done" ? ", hecho" : ""}`);
  }

  // Lines the door print up with the box so the doors look die-cut from it.
  let lastPaint = { w: 0, h: 0 };
  function syncPrint() {
    // layout offsets (not getBoundingClientRect) so in-flight transforms never skew the numbers
    const bw = box.offsetWidth, bh = box.offsetHeight;
    box.style.setProperty("--bw", `${bw}px`);
    box.style.setProperty("--bh", `${bh}px`);
    if (Math.abs(bw - lastPaint.w) > 20 || Math.abs(bh - lastPaint.h) > 20) {
      paintIllustration(bw, bh);
      lastPaint = { w: bw, h: bh };
    }
    cells.forEach((c) => {
      c.front.style.backgroundPosition = `${-c.li.offsetLeft}px ${-c.li.offsetTop}px`;
    });
  }

  function refreshHeader() {
    let opened = 0;
    DAYS.forEach((d) => { const s = stateOf(d.day); if (s === "open" || s === "done") opened++; });
    const done = state.done.size;
    $("progress").innerHTML = opened === 0
      ? "Todavía no has abierto ninguna puerta."
      : `Llevas <b>${opened}</b> ${opened === 1 ? "puerta abierta" : "puertas abiertas"} y <b>${done}</b> ${done === 1 ? "plan hecho" : "planes hechos"}.`;

    const num = $("seal-num"), label = $("seal-label");
    if (month === 11 && date < 24) {
      const left = 24 - date;
      num.textContent = left;
      label.textContent = left === 1 ? "día para Nochebuena" : "días para Nochebuena";
    } else if (month === 11 && date === 24) {
      num.textContent = "24";
      label.textContent = "Hoy es Nochebuena";
    } else {
      num.textContent = "❄";
      label.textContent = month === 11 ? "Feliz Navidad" : "Te espera en diciembre";
    }
  }

  /* ---------- interactions ---------- */
  function onDoor(day) {
    if (busy) return;
    const c = cells.get(day);
    const st = stateOf(day);

    if (st === "locked") {
      gsap.fromTo(c.flap, { rotationY: 0 }, { keyframes: { rotationY: [0, -9, 0, -4, 0] }, duration: .55, ease: "none" });
      const n = month === 11 ? day - date : null;
      toast(n === 1 ? "Esta puerta se abre mañana. Un poco de paciencia."
        : n ? `Esta puerta se abre el ${day} de diciembre. Faltan ${n} días.`
        : `Esta puerta se abre el ${day} de diciembre.`);
      return;
    }

    if (st === "ready") {
      busy = true;
      state.opened.add(day);
      if (todayGlow && c.li.classList.contains("today")) { todayGlow.kill(); gsap.set(c.li, { "--glow": 0 }); }
      save();
      refreshCell(day);
      refreshHeader();
      gsap.timeline()
        .to(c.flap, { rotationY: -22, duration: .18, ease: "power1.in" })
        .to(c.flap, { rotationY: OPEN_ANGLE, duration: .85, ease: "back.out(1.3)" })
        .fromTo(c.choc, { autoAlpha: 0, scale: .4, y: 12, rotation: -12 },
          { autoAlpha: 1, scale: 1, y: 0, rotation: 0, duration: .65, ease: "back.out(2.4)" }, "-=0.7")
        .add(() => burst(c.li, "✦", 14, SPARKS), "<0.15")
        .add(() => { busy = false; openCard(day); }, "+=0.05");
      return;
    }

    openCard(day);
  }

  function openCard(day) {
    const c = cells.get(day);
    current = day;
    $("note-emoji").textContent = c.d.emoji;
    $("note-day").textContent = `${day} de diciembre`;
    $("card-title").textContent = c.d.title;
    $("note-text").textContent = c.d.text || "";
    $("note-tip").textContent = c.d.tip || "";
    syncDoneBtn();
    dialog.showModal();

    gsap.killTweensOf(note);
    if (isMobile()) {
      gsap.fromTo(note, { yPercent: 100 }, { yPercent: 0, duration: .6, ease: "expo.out" });
    } else {
      const s = c.li.getBoundingClientRect();
      const p = note.getBoundingClientRect();
      gsap.fromTo(note,
        { x: s.left + s.width / 2 - (p.left + p.width / 2), y: s.top + s.height / 2 - (p.top + p.height / 2), scale: .25, rotation: -8, autoAlpha: 0 },
        { x: 0, y: 0, scale: 1, rotation: 0, autoAlpha: 1, duration: .7, ease: "expo.out" });
    }
    gsap.fromTo("#note-badge", { scale: .3, rotation: -40, autoAlpha: 0 },
      { scale: 1, rotation: 0, autoAlpha: 1, duration: .7, delay: .15, ease: "back.out(2.2)" });
    const inner = ["#note-day", "#card-title", "#note-text", "#note-tip", "#note-actions"].map((s) => note.querySelector(s));
    gsap.fromTo(inner, { y: 16, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .5, stagger: .06, delay: .22, ease: "power3.out" });
  }

  function closeCard(after) {
    if (!dialog.open || busy) return;
    busy = true;
    const finish = () => {
      dialog.close();
      gsap.set(note, { clearProps: "all" });
      busy = false;
      after && after();
    };
    if (isMobile()) {
      gsap.to(note, { yPercent: 100, duration: .35, ease: "power3.in", onComplete: finish });
    } else {
      const s = cells.get(current).li.getBoundingClientRect();
      const p = note.getBoundingClientRect();
      gsap.to(note, {
        x: s.left + s.width / 2 - (p.left + p.width / 2), y: s.top + s.height / 2 - (p.top + p.height / 2),
        scale: .25, rotation: -8, autoAlpha: 0, duration: .4, ease: "power3.in", onComplete: finish,
      });
    }
  }

  function syncDoneBtn() {
    const isDone = state.done.has(current);
    doneBtn.textContent = isDone ? "Marcar como pendiente" : "Marcar como hecho";
    doneBtn.classList.toggle("is-done", isDone);
  }

  doneBtn.addEventListener("click", () => {
    const day = current;
    const c = cells.get(day);
    if (state.done.has(day)) {
      state.done.delete(day);
      save();
      refreshCell(day);
      refreshHeader();
      syncDoneBtn();
      gsap.to([c.mold, c.eaten], { autoAlpha: 0, duration: .25 });
      gsap.fromTo(c.choc, { autoAlpha: 0, scale: .3 }, { autoAlpha: 1, scale: 1, duration: .5, ease: "back.out(2.4)" });
      return;
    }
    state.done.add(day);
    save();
    syncDoneBtn();
    closeCard(() => {
      refreshCell(day);
      refreshHeader();
      gsap.timeline()
        .to(c.choc, { scale: 1.12, duration: .14, ease: "power1.out" })
        .to(c.choc, { scale: 0, rotation: 30, autoAlpha: 0, duration: .38, ease: "back.in(2)" })
        .add(() => burst(c.li, "●", 16, CRUMBS, 7), "<0.2")
        .fromTo(c.mold, { autoAlpha: 0, scale: .85 }, { autoAlpha: 1, scale: 1, duration: .4, ease: "power2.out" }, "-=0.1")
        .fromTo(c.eaten, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: .4, ease: "back.out(2)" }, "<0.1");
      toast("Plan hecho. Bombón comido 🍫");
    });
  });

  $("card-close").addEventListener("click", () => closeCard());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) closeCard(); });
  dialog.addEventListener("cancel", (e) => { e.preventDefault(); closeCard(); });

  /* ---------- effects ---------- */
  function burst(el, char, count, colors, size = 16) {
    if (reduceMotion) return;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (let i = 0; i < count; i++) {
      const p = document.createElement("span");
      p.className = "particle";
      p.textContent = char;
      p.style.color = gsap.utils.random(colors);
      p.style.fontSize = `${size}px`;
      document.body.appendChild(p);
      const angle = (i / count) * Math.PI * 2 + gsap.utils.random(-.3, .3);
      const dist = gsap.utils.random(r.width * .45, r.width * .95);
      gsap.set(p, { x: cx - size / 2, y: cy - size / 2, scale: gsap.utils.random(.5, 1.2) });
      gsap.to(p, {
        x: `+=${Math.cos(angle) * dist}`,
        y: `+=${Math.sin(angle) * dist + (char === "●" ? 30 : -15)}`,
        rotation: gsap.utils.random(-180, 180),
        autoAlpha: 0,
        duration: gsap.utils.random(.7, 1.1),
        ease: "power3.out",
        onComplete: () => p.remove(),
      });
    }
  }

  let toastTimer;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2800);
  }

  function intro() {
    syncPrint();
    const list = [...cells.values()];
    document.body.classList.remove("preload");
    gsap.timeline({ defaults: { ease: "power3.out" } })
      .fromTo(box, { autoAlpha: 0, y: 70, rotationX: 12, transformPerspective: 1200 },
        { autoAlpha: 1, y: 0, rotationX: 0, duration: 1, clearProps: "transform" })
      .fromTo(".from", { autoAlpha: 0, x: -14 }, { autoAlpha: 1, x: 0, duration: .5 }, "-=0.5")
      .fromTo("#title .ch", { yPercent: 115, rotation: 10 },
        { yPercent: 0, rotation: 0, duration: .85, stagger: .025, ease: "power4.out" }, "-=0.35")
      .fromTo("#seal", { autoAlpha: 0, scale: 1.8, rotation: -50 },
        { autoAlpha: 1, scale: 1, rotation: 8, duration: .55, ease: "back.out(1.8)" }, "-=0.5")
      .fromTo(".progress", { autoAlpha: 0 }, { autoAlpha: 1, duration: .4 }, "<")
      // the doors swing shut one by one (opened ones stay open)
      .fromTo(list.map((c) => c.flap),
        { rotationY: -95 },
        { rotationY: (i) => (list[i].li.classList.contains("is-open") ? OPEN_ANGLE : 0),
          duration: .7, stagger: { each: .035, from: "random" }, ease: "back.out(1.4)" }, "-=0.9")
      .fromTo(list.map((c) => c.num), { backgroundPosition: "100% 0" },
        { backgroundPosition: "0% 0", duration: 1, stagger: .03, ease: "power2.inOut" }, "-=0.4")
      .add(() => {
        const sticker = doors.querySelector(".sticker");
        if (!sticker || reduceMotion) return;
        gsap.fromTo(sticker, { scale: 0, rotation: -30 }, { scale: 1, rotation: 6, duration: .5, ease: "back.out(3)" });
        gsap.to(sticker, { scale: 1.12, duration: .9, yoyo: true, repeat: -1, ease: "sine.inOut", delay: .5 });
        const todayCell = sticker.closest(".cell");
        if (todayCell.classList.contains("is-ready")) {
          todayGlow = gsap.fromTo(todayCell, { "--glow": 0 }, { "--glow": .85, duration: 1.4, yoyo: true, repeat: -1, ease: "sine.inOut" });
        }
      });
  }


  /* ---------- printed illustration on the box (gold line art) ---------- */
  function paintIllustration(bw, bh) {
    const H = Math.max(900, Math.round(1000 * bh / bw));
    const oy = H - 1300; // ground scene sits on the bottom edge
    const starScale = Math.max(1, 700 / bw);
    const G = "#e2b45a";
    let seed = 7;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const sparkle = (x, y, r) => `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`;
    const tree = (x, base, h) => {
      const w = h * .55;
      return [0, .32, .6].map((t, i) => {
        const top = base - h + t * h, bottom = base - (2 - i) * h * .14 + (i === 2 ? h * .28 : 0);
        const ww = w * (.55 + i * .22);
        return `<path d="M${x} ${top}L${x + ww / 2} ${bottom}H${x - ww / 2}Z"/>`;
      }).join("") + `<rect x="${x - 3}" y="${base - 2}" width="6" height="12"/>`;
    };
    let stars = "";
    for (let i = 0, n = Math.round(34 * H / 1300); i < n; i++) {
      stars += `<path d="${sparkle(Math.round(rnd() * 1000), Math.round(80 + rnd() * (H - 560)), (4 + rnd() * 9) * starScale)}" opacity="${(.25 + rnd() * .45).toFixed(2)}"/>`;
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 ${H}" preserveAspectRatio="none">
      <g fill="${G}">${stars}</g>
      <g transform="translate(0 ${oy})">
      <path d="M820 470a70 70 0 1 0 64 98a56 56 0 1 1-64-98z" fill="${G}" opacity=".2"/>
      <path d="M0 960C180 900 330 930 500 955S820 895 1000 920V1300H0Z" fill="#5e0f1a" fill-opacity=".38" stroke="${G}" stroke-opacity=".4" stroke-width="2"/>
      <g fill="${G}" opacity=".09">${tree(380, 948, 120)}${tree(440, 952, 90)}${tree(610, 945, 110)}</g>
      <g transform="translate(700 975)" stroke="${G}" stroke-width="2.5" stroke-opacity=".22" fill="#5e0f1a" fill-opacity=".2">
        <path d="M0 40L50 0L100 40V95H0Z"/><path d="M70 16V-6H84V28" fill="none"/>
        <rect x="38" y="52" width="24" height="24" fill="#f6dc9a" fill-opacity=".3"/>
      </g>
      <path d="M0 1080C200 1020 380 1050 560 1085S860 1030 1000 1050V1300H0Z" fill="#4a0b14" fill-opacity=".45" stroke="${G}" stroke-opacity=".5" stroke-width="2"/>
      <g fill="${G}" opacity=".1">${tree(90, 1072, 170)}${tree(175, 1066, 120)}${tree(250, 1070, 90)}${tree(880, 1052, 150)}${tree(955, 1058, 100)}</g>
      </g>
    </svg>`;
    box.style.setProperty("--ill", `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
  }

  /* ---------- reset ---------- */
  const confirmDlg = $("confirm");
  $("reset-btn").addEventListener("click", () => {
    if (!state.opened.size && !state.done.size) {
      toast("El calendario ya está como nuevo.");
      return;
    }
    confirmDlg.returnValue = "";
    confirmDlg.showModal();
    const form = confirmDlg.querySelector("form");
    if (isMobile()) gsap.fromTo(form, { yPercent: 100 }, { yPercent: 0, duration: .55, ease: "expo.out" });
    else gsap.fromTo(form, { scale: .85, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: .45, ease: "back.out(2)" });
  });
  confirmDlg.addEventListener("click", (e) => { if (e.target === confirmDlg) confirmDlg.close(); });
  confirmDlg.addEventListener("close", () => { if (confirmDlg.returnValue === "reset") resetAll(); });

  function resetAll() {
    const openCells = [...cells.values()].filter((c) => c.li.classList.contains("is-open"));
    state.opened.clear();
    state.done.clear();
    save();
    busy = true;
    gsap.timeline({ onComplete: () => { busy = false; toast("Calendario reiniciado. Todas las puertas están cerradas."); } })
      .to(openCells.flatMap((c) => [c.choc, c.mold, c.eaten]), { autoAlpha: 0, scale: .6, duration: .3, ease: "power2.in" })
      .to(openCells.map((c) => c.flap), { rotationY: 0, duration: .65, stagger: .07, ease: "back.out(1.4)" })
      .add(() => { cells.forEach((c, day) => refreshCell(day)); refreshHeader(); })
      .fromTo([...cells.values()].map((c) => c.num), { backgroundPosition: "100% 0" },
        { backgroundPosition: "0% 0", duration: .9, stagger: .02, ease: "power2.inOut" });
  }

  /* ---------- gentle snow ---------- */
  function snow() {
    if (reduceMotion) return;
    const c = $("snow"), ctx = c.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w, h, flakes;
    function resize() {
      w = c.clientWidth; h = c.clientHeight;
      c.width = w * dpr; c.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(100, (w * h) / 14000));
      flakes = Array.from({ length: count }, () => {
        const z = Math.random();
        return { x: Math.random() * w, y: Math.random() * h, r: .5 + z * 2, v: .2 + z * .7, a: .2 + z * .55, drift: Math.random() * 6.28 };
      });
    }
    gsap.ticker.add(() => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#fff6ea";
      for (const f of flakes) {
        f.y += f.v; f.drift += .01; f.x += Math.sin(f.drift) * .3;
        if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
        ctx.globalAlpha = f.a;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill();
      }
    });
    resize();
    addEventListener("resize", resize);
  }

  splitTitle();
  buildDoors();
  refreshHeader();
  snow();
  new ResizeObserver(syncPrint).observe(box);
  (document.fonts?.ready || Promise.resolve()).then(intro);
})();
