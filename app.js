// Nur Bedienung. Ohne JavaScript bleibt jede Seite vollständig lesbar und bedienbar.
(() => {
  const html = document.documentElement;
  html.classList.add("js");
  const ruhig = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s);

  // ---------- Kopfleiste: beim Runterscrollen weg, beim Hochscrollen wieder da ----------
  const kopf = $("[data-kopf]");
  const hero = $("[data-hero]");
  if (kopf) {
    let letzte = scrollY, wartet = false;
    const lauf = () => {
      wartet = false;
      const y = Math.max(0, scrollY);
      const grenze = hero ? hero.offsetHeight - kopf.offsetHeight : 0;
      kopf.classList.toggle("fest", y > grenze);
      if (y > grenze + 120 && y > letzte + 4) kopf.classList.add("weg");
      else if (y < letzte - 4 || y <= grenze) kopf.classList.remove("weg");
      letzte = y;
    };
    addEventListener("scroll", () => { if (!wartet) { wartet = true; requestAnimationFrame(lauf); } }, { passive: true });
    lauf();
  }

  // ---------- Einstieg: Bilder wechseln ruhig, weitere erst nach dem Laden holen ----------
  if (hero && !ruhig) {
    const folien = [...hero.querySelectorAll(".hero-folie")];
    const titel = $("[data-hero-titel]", hero);
    let i = 0, takt = null, imBild = true;
    const lade = (f) => {
      f.querySelectorAll("[data-srcset]").forEach((e) => { e.srcset = e.dataset.srcset; e.removeAttribute("data-srcset"); });
      const img = $("img", f);
      if (img.dataset.src) { img.src = img.dataset.src; img.removeAttribute("data-src"); }
      return img.decode ? img.decode().catch(() => {}) : Promise.resolve();
    };
    const weiter = async () => {
      const n = (i + 1) % folien.length;
      await lade(folien[n]);
      folien[i].classList.remove("aktiv");
      folien[n].classList.add("aktiv");
      if (titel) {
        titel.textContent = folien[n].dataset.titel;
        titel.closest("a").href = folien[n].dataset.url;
      }
      i = n;
      lade(folien[(n + 1) % folien.length]);
    };
    const start = () => { if (!takt && imBild && !document.hidden) takt = setInterval(weiter, 6500); };
    const stopp = () => { clearInterval(takt); takt = null; };
    if (folien.length > 1) {
      new IntersectionObserver(([e]) => { imBild = e.isIntersecting; imBild ? start() : stopp(); }).observe(hero);
      document.addEventListener("visibilitychange", () => (document.hidden ? stopp() : start()));
      const los = () => setTimeout(() => lade(folien[1]), 1200);
      document.readyState === "complete" ? los() : addEventListener("load", los, { once: true });
    }
  }

  // ---------- Einblenden beim Scrollen (erst hier aktiv, damit nie etwas unsichtbar bleibt) ----------
  const teile = document.querySelectorAll(".einblenden");
  if ("IntersectionObserver" in window && !ruhig) {
    if (teile.length) {
      const io = new IntersectionObserver(
        (es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add("sichtbar"); io.unobserve(e.target); } },
        { rootMargin: "0px 0px -6% 0px" }
      );
      for (const el of teile) {
        if (el.getBoundingClientRect().top < innerHeight) el.classList.add("sichtbar");
        else io.observe(el);
      }
    }
    html.classList.add("anim");
  }

  // ---------- Einladung: Zusage senden, später ändern ----------
  const zusage = $("[data-zusage]");
  if (zusage) {
    const SPEICHER = "seval-zusage";
    const f = zusage.elements;
    const danke = $("[data-danke]");
    const status = $(".zusage-status", zusage);
    const begleitung = $("[data-begleitung]", zusage);
    const knopf = $('button[type="submit"]', zusage);
    const lies = () => { try { return JSON.parse(localStorage.getItem(SPEICHER)); } catch (_) { return null; } };
    const merke = (a) => { try { localStorage.setItem(SPEICHER, JSON.stringify(a)); } catch (_) { /* privater Modus */ } };
    const kommt = () => f.kommt.value;
    const pruefe = () => { begleitung.hidden = kommt() !== "ja"; };
    const zeigeDanke = (a) => {
      const wen = ["auf dich", "auf euch zwei", "auf euch drei", "auf euch vier"][a.begleitung] || "auf dich";
      $("[data-danke-text]").textContent = a.kommt
        ? `Danke, ${a.name}! Seval freut sich ${wen}.`
        : `Danke, ${a.name}, dass du Bescheid gibst. Schade, dass du nicht kommen kannst.`;
      zusage.hidden = true;
      danke.hidden = false;
    };
    const fuelle = (a) => {
      f.name.value = a.name || "";
      f.kommt.value = a.kommt ? "ja" : "nein";
      f.begleitung.value = String(a.begleitung || 0);
      f.nachricht.value = a.nachricht || "";
    };
    const alt = lies();
    if (alt && alt.id) { fuelle(alt); zeigeDanke(alt); }
    else {
      // Persönlicher Link: …/vernissage/?name=Anna füllt den Namen vor.
      const n = new URLSearchParams(location.search).get("name");
      if (n) f.name.value = n.slice(0, 80);
    }
    pruefe();
    zusage.addEventListener("change", pruefe);
    $("[data-aendern]").addEventListener("click", () => { danke.hidden = true; zusage.hidden = false; f.name.focus(); });
    zusage.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = f.name.value.trim().replace(/\s+/g, " ");
      if (!name) { status.textContent = "Bitte trag deinen Namen ein."; f.name.focus(); return; }
      if (!kommt()) { status.textContent = "Bitte wähle, ob du kommst."; return; }
      const ja = kommt() === "ja";
      const a = { name, kommt: ja, begleitung: ja ? Number(f.begleitung.value) || 0 : 0, nachricht: f.nachricht.value.trim() };
      const vorher = lies();
      const paket = { ...a, website: f.website.value, ...(vorher && vorher.id ? { id: vorher.id, token: vorher.token } : {}) };
      knopf.disabled = true;
      status.textContent = "Wird gesendet …";
      try {
        const r = await fetch(zusage.dataset.api, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(paket) });
        if (!r.ok) throw new Error(String(r.status));
        const { id, token } = await r.json();
        merke({ ...a, id, token });
        status.textContent = "";
        zeigeDanke(a);
        danke.focus();
      } catch (_) {
        status.textContent = "Das hat leider nicht geklappt. Bitte versuch es gleich noch einmal oder gib Seval direkt Bescheid.";
      } finally {
        knopf.disabled = false;
      }
    });
  }

  // ---------- Gästeliste für Seval (Schlüssel einmal über den Link …/gaeste/#schluessel=…) ----------
  const gaeste = $("[data-gaeste]");
  if (gaeste && gaeste.dataset.api) {
    const SCHL = "seval-gaeste";
    const form = $("[data-schluessel-form]", gaeste);
    const liste = $("[data-liste]", gaeste);
    const status = $("[data-status]", gaeste);
    const ausLink = new URLSearchParams(location.hash.slice(1)).get("schluessel");
    if (ausLink) { try { localStorage.setItem(SCHL, ausLink); } catch (_) {} history.replaceState(null, "", location.pathname); }
    const schluessel = () => { try { return localStorage.getItem(SCHL) || ""; } catch (_) { return ""; } };
    let daten = [];
    const zeit = (s) => new Date(s).toLocaleString("de-DE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) + " Uhr";
    const zeile = (z) => {
      const li = document.createElement("li");
      const teil = (kl, text) => { const s = document.createElement("span"); s.className = kl; s.textContent = text; li.append(s); };
      teil("g-name", z.name);
      teil("g-mehr", z.kommt ? (z.begleitung ? `+${z.begleitung}` : "allein") : "");
      if (z.nachricht) teil("g-text", `„${z.nachricht}“`);
      teil("g-zeit", zeit(z.geaendert));
      return li;
    };
    const fuellen = (ul, reihe) => {
      ul.replaceChildren(...(reihe.length ? reihe.map(zeile) : [Object.assign(document.createElement("li"), { className: "g-leer", textContent: "Noch niemand." })]));
    };
    const zeige = () => {
      const ja = daten.filter((z) => z.kommt), nein = daten.filter((z) => !z.kommt);
      $('[data-z="personen"]', gaeste).textContent = ja.reduce((s, z) => s + 1 + (z.begleitung || 0), 0);
      $('[data-z="ja"]', gaeste).textContent = ja.length;
      $('[data-z="nein"]', gaeste).textContent = nein.length;
      fuellen($("[data-ja]", gaeste), ja);
      fuellen($("[data-nein]", gaeste), nein);
    };
    const lade = async () => {
      const k = schluessel();
      if (!k) { form.hidden = false; liste.hidden = true; return; }
      status.textContent = "Lädt …";
      try {
        const r = await fetch(gaeste.dataset.api, { headers: { "x-schluessel": k } });
        if (r.status === 401) {
          try { localStorage.removeItem(SCHL); } catch (_) {}
          form.hidden = false; liste.hidden = true;
          status.textContent = "Der Schlüssel stimmt nicht.";
          return;
        }
        if (!r.ok) throw new Error(String(r.status));
        daten = await r.json();
        zeige();
        form.hidden = true; liste.hidden = false;
        status.textContent = `Stand: ${new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr`;
      } catch (_) {
        status.textContent = "Die Liste ließ sich gerade nicht laden. Bitte später noch einmal versuchen.";
      }
    };
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      try { localStorage.setItem(SCHL, form.elements.schluessel.value.trim()); } catch (_) {}
      lade();
    });
    $("[data-neu]", gaeste).addEventListener("click", lade);
    $("[data-csv]", gaeste).addEventListener("click", () => {
      const feld = (x) => `"${String(x ?? "").replace(/"/g, '""')}"`;
      const kopfzeile = ["Name", "Antwort", "Begleitung", "Personen", "Nachricht", "Zuletzt geändert"];
      const zeilen = daten.map((z) => [z.name, z.kommt ? "kommt" : "kommt nicht", z.kommt ? z.begleitung : "", z.kommt ? 1 + z.begleitung : 0, z.nachricht, zeit(z.geaendert)]);
      const csv = "﻿" + [kopfzeile, ...zeilen].map((r) => r.map(feld).join(";")).join("\r\n");
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([csv], { type: "text/csv" })), download: "vernissage-gaeste.csv" });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    lade();
  }

  // ---------- Werkseite: alle Bilder zum Wischen, Angaben wechseln mit ----------
  const seite = $("[data-werk]");
  if (!seite) return;
  const buehne = $(".buehne", seite);
  const info = $("[data-info]", seite);
  const nr = $("[data-nr]", seite);
  const vor = $('a[rel="prev"]', seite);
  const nach = $('a[rel="next"]', seite);
  const zurueck = $(".zurueck", seite);
  const daten = JSON.parse($("#werke-daten").textContent);
  const n = daten.length;
  let i = Number(seite.dataset.index);

  const erste = $(".folie", buehne);
  const folien = daten.map((w, k) => {
    if (k === i) return erste;
    const f = document.createElement("figure");
    f.className = "folie";
    f.innerHTML = w.bild;
    return f;
  });
  folien.forEach((f, k) => { if (k < i) buehne.insertBefore(f, erste); else if (k > i) buehne.appendChild(f); });
  const breite = () => buehne.clientWidth;
  const stelle = (k, weich) => buehne.scrollTo({ left: k * breite(), behavior: weich && !ruhig ? "smooth" : "instant" });
  stelle(i, false);

  const vorladen = () => [i - 1, i + 1].forEach((k) => { const img = folien[k] && $("img", folien[k]); if (img) img.loading = "eager"; });
  const zeige = (k) => {
    if (k === i || !daten[k]) return;
    i = k;
    const w = daten[k];
    info.innerHTML = w.info;
    nr.textContent = String(k + 1).padStart(2, "0");
    vor.href = daten[(k - 1 + n) % n].url;
    nach.href = daten[(k + 1) % n].url;
    zurueck.href = "/#w-" + w.id;
    document.title = w.seitentitel;
    history.replaceState(history.state, "", w.url);
    vorladen();
  };
  let rollt = false;
  buehne.addEventListener("scroll", () => {
    if (rollt) return;
    rollt = true;
    requestAnimationFrame(() => { rollt = false; zeige(Math.round(buehne.scrollLeft / breite())); });
  }, { passive: true });
  // Am Ende geht es ohne langes Zurückrollen wieder von vorn los.
  const blaettere = (d) => { const k = (i + d + n) % n; stelle(k, Math.abs(k - i) === 1); };
  vor.addEventListener("click", (e) => { e.preventDefault(); blaettere(-1); });
  nach.addEventListener("click", (e) => { e.preventDefault(); blaettere(1); });
  // Nur bei neuer Breite neu ausrichten (am Handy feuert "resize" auch, wenn die Adressleiste einklappt).
  let b0 = breite();
  addEventListener("resize", () => { if (breite() !== b0) { b0 = breite(); stelle(i, false); } });
  vorladen();

  // ---------- Lupe ----------
  const lupe = $("#lupe");
  const rolle = $(".lupe-rolle", lupe);
  const gross = $("img", lupe);
  const passend = () => { lupe.classList.remove("nah"); gross.style.width = ""; };
  const oeffne = () => {
    if (lupe.open || !lupe.showModal) return;
    passend();
    gross.src = daten[i].gross;
    gross.alt = daten[i].alt;
    lupe.showModal();
    history.pushState({ lupe: true }, "");
  };
  lupe.addEventListener("close", () => { if (history.state && history.state.lupe) history.back(); });
  addEventListener("popstate", () => { if (lupe.open) lupe.close(); });
  $(".lupe-zu", lupe).addEventListener("click", () => lupe.close());
  rolle.addEventListener("click", (e) => { if (e.target === rolle) lupe.close(); });
  gross.addEventListener("click", (e) => {
    if (lupe.classList.contains("nah")) return passend();
    const r = gross.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    const z = Math.min(3, Math.max(1.8, gross.naturalWidth / (r.width * Math.min(devicePixelRatio || 1, 2))));
    lupe.classList.add("nah");
    gross.style.width = r.width * z + "px";
    rolle.scrollLeft = px * r.width * z - e.clientX;
    rolle.scrollTop = py * r.height * z - e.clientY;
  });
  if (lupe.showModal) {
    buehne.addEventListener("click", (e) => { if (e.target.closest(".zoom")) { e.preventDefault(); oeffne(); } });
    const knopf = $("[data-gross]", seite);
    knopf.hidden = false;
    knopf.addEventListener("click", oeffne);
  }

  // ---------- Tasten ----------
  addEventListener("keydown", (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || lupe.open) return;
    if (e.key === "ArrowLeft") { e.preventDefault(); blaettere(-1); }
    if (e.key === "ArrowRight") { e.preventDefault(); blaettere(1); }
  });

  // ---------- Teilen ----------
  const teilen = $("[data-teilen]", seite);
  if (navigator.share || (navigator.clipboard && navigator.clipboard.writeText)) {
    teilen.hidden = false;
    teilen.addEventListener("click", async () => {
      const paket = { title: document.title, url: location.href };
      try {
        if (navigator.share) await navigator.share(paket);
        else {
          await navigator.clipboard.writeText(paket.url);
          teilen.setAttribute("aria-label", "Link kopiert");
          teilen.classList.add("erledigt");
          setTimeout(() => { teilen.setAttribute("aria-label", "Bild teilen"); teilen.classList.remove("erledigt"); }, 1800);
        }
      } catch (_) { /* abgebrochen */ }
    });
  }
})();
