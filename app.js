// AndeanBio-AI · plataforma web (frontend sin servidor)
// Lee datos/datos_moray.csv y dibuja inicio, croquis, avance, comparación y catálogo, en español o inglés.
{
  const RUTA_REAL = "datos/datos_moray.csv";
  const RUTA_DEMO = "datos/datos_demo.csv";
  const SIEMBRA_DEFECTO = "2026-11-17";

  // ---------- Idioma ----------
  let lang = "es";
  try { lang = localStorage.getItem("andeanid-lang") || ((navigator.language || "es").toLowerCase().startsWith("es") ? "es" : "en"); } catch (e) { /* sin almacenamiento */ }
  if (!window.I18N[lang]) lang = "es";
  const t = (k, vars) => {
    let s = window.I18N[lang][k] ?? window.I18N.es[k] ?? k;
    if (vars && typeof s === "string") s = s.replace(/\{(\w+)\}/g, (_, v) => (vars[v] ?? ""));
    return s;
  };

  const ESPECIES = [
    { nombre: "Papa nativa", letra: "P", css: "--c-papa", band: "#a27ce8", cient: "Solanum spp." },
    { nombre: "Oca", letra: "O", css: "--c-oca", band: "#ef6f9a", cient: "Oxalis tuberosa" },
    { nombre: "Olluco", letra: "U", css: "--c-olluco", band: "#2fb9cc", cient: "Ullucus tuberosus" },
    { nombre: "Mashua", letra: "M", css: "--c-mashua", band: "#e88a2e", cient: "Tropaeolum tuberosum" },
  ];
  const tEsp = (n) => t("esp." + n);

  // Variables de la matriz de consistencia (u = clave de unidad)
  const VARS = [
    { k: "pct_emergencia", u: "%", g: "OE1", n: true },
    { k: "altura_cm", u: "cm", g: "OE1", n: true },
    { k: "num_tuberculos_planta", u: "N.°", g: "OE1", n: true },
    { k: "peso_tuberculos_planta_g", u: "g", g: "OE1", n: true },
    { k: "rendimiento_tha", u: "t/ha", g: "OE1", n: true },
    { k: "habito_planta", u: "nominal", g: "OE2" },
    { k: "color_flor_rhs", u: "RHS", g: "OE2" },
    { k: "forma_tuberculo", u: "nominal", g: "OE2" },
    { k: "color_piel_rhs", u: "RHS", g: "OE2" },
    { k: "color_pulpa_rhs", u: "RHS", g: "OE2" },
    { k: "dds_emergencia", u: "dds", g: "OE3", n: true },
    { k: "dds_inicio_tuberizacion", u: "dds", g: "OE3", n: true },
    { k: "dds_inicio_floracion", u: "dds", g: "OE3", n: true },
    { k: "dds_plena_floracion", u: "dds", g: "OE3", n: true },
    { k: "dds_madurez", u: "dds", g: "OE3", n: true },
    { k: "periodo_vegetativo", u: "dias", g: "OE3", n: true },
  ];
  const GENERALES = [
    { k: "codigo_criba", u: "texto" }, { k: "especie", u: "texto" }, { k: "nombre_cientifico", u: "texto" },
    { k: "sector", u: "1-8" }, { k: "fila", u: "N.°" }, { k: "columna", u: "1-3" },
    { k: "fecha_siembra", u: "fecha" }, { k: "observaciones", u: "texto" },
  ];
  const GRUPOS = ["OE1", "OE2", "OE3"];
  const lbl = (v) => t("v." + v.k);
  const uni = (v) => t("u." + v.u);

  // Rangos referenciales aproximados (dds)
  const REF = {
    "Papa nativa": [["Emergencia", 15, 35], ["Floración", 60, 110], ["Madurez", 140, 180]],
    "Oca": [["Emergencia", 20, 45], ["Floración", 90, 150], ["Madurez", 200, 250]],
    "Olluco": [["Emergencia", 20, 45], ["Floración", 90, 150], ["Madurez", 190, 240]],
    "Mashua": [["Emergencia", 20, 40], ["Floración", 80, 140], ["Madurez", 190, 240]],
  };
  const EJE_MAX = 260;

  // Croquis de campo: sectores [filas, columnas]; numeración de izquierda a derecha y de arriba abajo
  const SECTORES = [[5, 3], [5, 3], [5, 3], [5, 3], [5, 3], [4, 3], [4, 3], [1, 1]];
  const ORDEN_CAMPO = ["M", "U", "P", "O"];
  const POSICION = (() => {
    const cods = ORDEN_CAMPO.flatMap((l) => Array.from({ length: 25 }, (_, i) => `CRIBA-${l}${String(i + 1).padStart(2, "0")}`));
    const m = {}; let k = 0;
    SECTORES.forEach(([nf, nc], si) => {
      for (let f = 1; f <= nf; f++) for (let c = 1; c <= nc; c++) m[cods[k++]] = { sector: si + 1, fila: f, columna: c };
    });
    return m;
  })();

  let filas = [];
  let modo = "real";
  let avisoClave = null, avisoVars = null;

  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v) => {
    if (v === null || v === undefined) return null;
    const s = String(v).trim().replace(",", ".");
    if (s === "") return null;
    const x = Number(s);
    return Number.isFinite(x) ? x : null;
  };
  const vacio = (v) => v === null || v === undefined || String(v).trim() === "";
  const fmt = (x, d = 1) => {
    if (x === null) return "–";
    const s = Number.isInteger(x) ? String(x) : x.toFixed(d);
    return lang === "es" ? s.replace(".", ",") : s;
  };
  const esp = (nombre) => ESPECIES.find((e) => e.nombre === nombre) || ESPECIES[0];

  // ---------- Traducción del HTML ----------
  function aplicarIdioma() {
    document.documentElement.lang = lang;
    document.title = t("doc.title");
    document.querySelectorAll("[data-i18n]").forEach((el) => (el.textContent = t(el.dataset.i18n)));
    document.querySelectorAll("[data-i18n-html]").forEach((el) => (el.innerHTML = t(el.dataset.i18nHtml)));
    document.querySelectorAll("[data-i18n-ph]").forEach((el) => el.setAttribute("placeholder", t(el.dataset.i18nPh)));
    document.querySelectorAll("[data-i18n-aria]").forEach((el) => el.setAttribute("aria-label", t(el.dataset.i18nAria)));
    document.querySelectorAll("[data-esp]").forEach((el) => (el.textContent = tEsp(el.dataset.esp)));
    const NOMBRES = { es: "Español", en: "English", qu: "Runasimi" };
    $("sel-lang").innerHTML = Object.keys(window.I18N).map((k) => `<option value="${k}" lang="${k}"${k === lang ? " selected" : ""}>${esc(NOMBRES[k] || k)}</option>`).join("");
    const sel = $("sel-var").value;
    llenarSelect();
    if (sel) $("sel-var").value = sel;
    tablaColumnas();
    renderCalendario();
    aviso();
    if (filas.length) render();
    if (typeof renderClima === "function" && $("cl-mini")) renderClima();
    if ($("gal-lista")) { renderGaleria(); renderPreparar(); }
    if ($("rg-lista")) renderRegistro();
    if (typeof renderAnalisis === "function") { renderAnalisis(); if (modeloEstado !== "sin-revisar") renderModelo(null); }
  }

  // ---------- CSV ----------
  function parseCSV(texto) {
    texto = texto.replace(/^﻿/, "");
    const primera = texto.split(/\r?\n/)[0] || "";
    const sep = (primera.match(/;/g) || []).length > (primera.match(/,/g) || []).length ? ";" : ",";
    const out = [];
    let fila = [], campo = "", q = false;
    for (let i = 0; i < texto.length; i++) {
      const c = texto[i];
      if (q) {
        if (c === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else q = false; }
        else campo += c;
      } else if (c === '"') q = true;
      else if (c === sep) { fila.push(campo); campo = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && texto[i + 1] === "\n") i++;
        fila.push(campo); out.push(fila); fila = []; campo = "";
      } else campo += c;
    }
    if (campo !== "" || fila.length) { fila.push(campo); out.push(fila); }
    const cab = (out.shift() || []).map((h) => h.trim().toLowerCase());
    return out
      .filter((f) => f.some((x) => x.trim() !== ""))
      .map((f) => {
        const o = {};
        cab.forEach((h, i) => (o[h] = (f[i] ?? "").trim()));
        if (vacio(o.especie)) {
          const m = /CRIBA-([POUM])/i.exec(o.codigo_criba || "");
          if (m) o.especie = ESPECIES.find((e) => e.letra === m[1].toUpperCase()).nombre;
        }
        VARS.filter((v) => v.n).forEach((v) => (o[v.k] = num(o[v.k])));
        return o;
      });
  }

  function filasVacias() {
    return Object.keys(POSICION).map((cod) => {
      const e = ESPECIES.find((x) => x.letra === cod[6]);
      const o = { codigo_criba: cod, especie: e.nombre, nombre_cientifico: e.cient, fecha_siembra: SIEMBRA_DEFECTO, ...POSICION[cod] };
      VARS.forEach((v) => (o[v.k] = v.n ? null : ""));
      return o;
    });
  }
  function ubicacion(f) {
    const p = POSICION[f.codigo_criba] || {};
    const sec = num(f.sector) ?? p.sector, fil = num(f.fila) ?? p.fila, col = num(f.columna) ?? p.columna;
    return sec ? { sector: sec, fila: fil, columna: col } : null;
  }

  async function cargar(ruta, nuevoModo) {
    try {
      const res = await fetch(ruta, { cache: "no-store" });
      if (!res.ok) throw new Error(res.status);
      filas = parseCSV(await res.text());
      modo = nuevoModo;
      avisoClave = null;
      if (nuevoModo !== "real") ultimaVisita = null;
    } catch (e) {
      filas = filasVacias();
      modo = "real";
      avisoClave = "av.error"; avisoVars = { r: ruta };
    }
    aviso();
    render();
    if (modo === "real") cargarRegistro();
  }

  function aviso() {
    const a = $("aviso");
    const clave = avisoClave || (modo === "demo" ? "av.demo" : modo === "archivo" ? "av.archivo" : null);
    a.textContent = clave ? t(clave, avisoVars) : "";
    a.hidden = !clave;
    const b = $("btn-demo");
    b.setAttribute("aria-pressed", modo === "demo" ? "true" : "false");
    b.textContent = t(modo === "demo" ? "btn.real" : "btn.demo");
  }

  // ---------- Registro de campo: lee datos/registro_campo.xlsx y calcula las variables ----------
  const RUTA_REGISTRO = "datos/registro_campo.xlsx";
  let ultimaVisita = null, curvaEmergencia = [];
  function cargarXLSX() {
    if (window.XLSX) return Promise.resolve();
    return new Promise((ok, mal) => { const s = document.createElement("script"); s.src = "xlsx.full.min.js"; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
  }
  const sinTilde = (x) => String(x || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  // Fecha de Excel (número de serie o texto dd/mm/aaaa) → día UTC en milisegundos
  function diaUTC(v) {
    if (v === null || v === undefined || v === "") return null;
    if (typeof v === "number" && v > 30000 && v < 80000) return Math.round((v - 25569)) * 86400000;
    if (v instanceof Date) return Date.UTC(v.getFullYear(), v.getMonth(), v.getDate());
    const s = String(v).trim();
    let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(s);
    if (m) { const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; return Date.UTC(y, m[2] - 1, +m[1]); }
    m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
    if (m) return Date.UTC(+m[1], m[2] - 1, +m[3]);
    return null;
  }
  function procesarRegistro(buf) {
    const wb = window.XLSX.read(buf, { type: "array" });
    const hoja = (nombre) => {
      const k = wb.SheetNames.find((n) => sinTilde(n) === nombre);
      return k ? window.XLSX.utils.sheet_to_json(wb.Sheets[k], { header: 1, raw: true, defval: null }) : null;
    };
    const ins = hoja("instrucciones") || [];
    const celda = (r, c) => (ins[r] && ins[r][c] !== undefined ? ins[r][c] : null);
    const siembra = diaUTC(celda(2, 1)) ?? Date.UTC(2026, 10, 17);
    const densidad = num(celda(3, 1)) || 31250;
    const nPl = num(celda(4, 1)) || 5, mitad = Math.ceil(nPl / 2);
    const dds = (ms) => (ms === null ? null : Math.round((ms - siembra) / 86400000));
    const out = {}, reg = (c) => (out[c] || (out[c] = {}));
    let ultima = null;
    const marcar = (ms) => { if (ms !== null && (ultima === null || ms > ultima)) ultima = ms; };
    // Hojas en grilla: fila 2 = fechas de visita, desde la fila 3 = número de plantas (0–5)
    const previo = {}, serieEm = {};
    const grilla = (nombre, fn) => {
      const R = hoja(nombre); if (!R || R.length < 3) return;
      const pv = (previo[nombre] = {});
      const fechas = (R[1] || []).map((v, j) => (j >= 5 ? diaUTC(v) : null));
      R.slice(2).forEach((fila) => {
        const cod = String(fila[0] || "").trim().toUpperCase(); if (!/^CRIBA-[MUPO]\d{2}$/.test(cod)) return;
        const vis = [];
        fila.forEach((v, j) => { const x = num(v); if (j >= 5 && fechas[j] !== null && x !== null) { vis.push([fechas[j], x]); marcar(fechas[j]); } });
        vis.sort((p, q) => p[0] - q[0]);
        if (vis.length) { const u = vis[vis.length - 1]; pv[cod] = [new Date(u[0]).toISOString().slice(0, 10), u[1]]; if (nombre === "emergencia") serieEm[cod] = vis; fn(reg(cod), vis); }
      });
    };
    const primera = (vis, umbral) => { const v = vis.find(([, x]) => x >= umbral); return v ? dds(v[0]) : null; };
    grilla("emergencia", (o, vis) => { o.dds_emergencia = primera(vis, mitad); o.pct_emergencia = Math.round((Math.max(...vis.map((v) => v[1])) / nPl) * 1000) / 10; });
    grilla("floracion", (o, vis) => { o.dds_inicio_floracion = primera(vis, 1); o.dds_plena_floracion = primera(vis, mitad); });
    grilla("madurez", (o, vis) => { o.dds_madurez = primera(vis, mitad); if (o.dds_madurez !== null) o.periodo_vegetativo = o.dds_madurez; });
    // Hojas por entrada: una fila por código
    const porFila = (nombre, fn) => {
      const R = hoja(nombre); if (!R) return;
      R.slice(1).forEach((fila) => { const cod = String(fila[0] || "").trim().toUpperCase(); if (/^CRIBA-[MUPO]\d{2}$/.test(cod)) fn(reg(cod), fila); });
    };
    porFila("tuberizacion", (o, f) => { const d = diaUTC(f[5]); if (d !== null) { o.dds_inicio_tuberizacion = dds(d); marcar(d); } });
    porFila("altura", (o, f) => {
      const xs = f.slice(6, 11).map(num).filter((x) => x !== null);
      if (xs.length) { o.altura_cm = Math.round((xs.reduce((p, q) => p + q, 0) / xs.length) * 10) / 10; marcar(diaUTC(f[5])); }
    });
    porFila("cosecha", (o, f) => {
      const pl = num(f[6]) || nPl, nt = num(f[7]), pe = num(f[8]), fc = diaUTC(f[5]);
      if (nt !== null) o.num_tuberculos_planta = Math.round((nt / pl) * 10) / 10;
      if (pe !== null) { o.peso_tuberculos_planta_g = Math.round((pe / pl) * 10) / 10; o.rendimiento_tha = Math.round(((pe / pl) * densidad / 1e6) * 100) / 100; }
      if (fc !== null) marcar(fc);
    });
    porFila("morfologia", (o, f) => {
      ["habito_planta", "color_flor_rhs", "forma_tuberculo", "color_piel_rhs", "color_pulpa_rhs"].forEach((k, i) => { if (!vacio(f[5 + i])) o[k] = String(f[5 + i]).trim(); });
      if (!vacio(f[10])) o.observaciones = String(f[10]).trim();
    });
    // completar periodo vegetativo con la cosecha si no hay madurez registrada
    porFila("cosecha", (o, f) => { const fc = diaUTC(f[5]); if (o.periodo_vegetativo === undefined && fc !== null) o.periodo_vegetativo = dds(fc); });
    // Videos (enlaces de YouTube u otros)
    const videos = [];
    (hoja("videos") || []).slice(1).forEach((f) => {
      const enlace = String(f[3] || "").trim(); if (!/^https?:\/\//i.test(enlace)) return;
      const d = diaUTC(f[0]), cod = String(f[1] || "").trim().toUpperCase(), et = sinTilde(f[2]);
      videos.push({ enlace, fecha: d === null ? null : fechaISO(d), codigo: /^CRIBA-[MUPO]\d{2}$/.test(cod) ? cod : "GENERAL", etapa: ETAPAS.includes(et) ? et : "otro", desc: vacio(f[4]) ? "" : String(f[4]).trim() });
    });
    // Curva de emergencia: por visita y especie, % de plantas emergidas y % de entradas con la mitad o más
    const fechasEm = [...new Set(Object.values(serieEm).flat().map((v) => v[0]))].sort((a, b) => a - b);
    const curvaEm = fechasEm.map((ms) => {
      const porEsp = {};
      Object.entries(serieEm).forEach(([cod, vis]) => {
        const v = vis.find((x) => x[0] === ms); if (!v) return;
        const e = (porEsp[cod[6]] = porEsp[cod[6]] || { suma: 0, n: 0, e50: 0 });
        e.suma += Math.min(v[1], nPl) / nPl; e.n++; if (v[1] >= mitad) e.e50++;
      });
      Object.values(porEsp).forEach((e) => { e.pct = Math.round((e.suma / e.n) * 1000) / 10; e.p50 = Math.round((e.e50 / e.n) * 1000) / 10; });
      return { fecha: new Date(ms).toISOString().slice(0, 10), dds: dds(ms), esp: porEsp };
    });
    return { datos: out, ultima, siembra, videos, previo, curvaEm };
  }
  function aplicarRegistro(res) {
    let n = 0;
    filas.forEach((f) => {
      const o = res.datos[f.codigo_criba]; if (!o) return;
      Object.entries(o).forEach(([k, v]) => { if (v !== null && v !== undefined && v !== "") { f[k] = v; n++; } });
    });
    ultimaVisita = res.ultima;
    curvaEmergencia = res.curvaEm || [];
    return n;
  }
  async function cargarRegistro() {
    try {
      const r = await fetch(RUTA_REGISTRO, { cache: "no-store" });
      if (!r.ok) return;
      await cargarXLSX();
      const res = procesarRegistro(await r.arrayBuffer());
      videosExcel = (res.videos || []).map(videoDeExcel);
      if (!rgBase) previo = res.previo || {};
      if ($("gal-lista")) { renderGaleria(); refrescarFichaFotos(); }
      if ($("rg-lista") && !$("v-registrar").hidden) renderRegistro();
      if (modo === "real") { aplicarRegistro(res); render(); }
    } catch (e) { /* sin registro todavía */ }
  }
  function renderUltima() {
    const el = $("st-ultima"); if (!el) return;
    el.textContent = ultimaVisita === null ? t("st.sinvisitas")
      : t("st.ultima", { f: new Intl.DateTimeFormat(lang === "es" ? "es-PE" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(ultimaVisita)) });
  }

  // ---------- Cálculos ----------
  const llenas = (f) => VARS.filter((v) => !vacio(f[v.k])).length;
  const tieneDatos = (f) => llenas(f) > 0;
  function stats(lista, k) {
    const xs = lista.map((f) => f[k]).filter((x) => x !== null && x !== undefined && x !== "");
    if (!xs.length) return null;
    const s = xs.reduce((a, b) => a + b, 0);
    return { n: xs.length, media: s / xs.length, min: Math.min(...xs), max: Math.max(...xs) };
  }
  function cuartil1(xs) {
    const s = [...xs].sort((a, b) => a - b);
    const p = (s.length - 1) * 0.25, lo = Math.floor(p);
    return s[lo] + (s[Math.ceil(p)] - s[lo]) * (p - lo);
  }
  function precoces() {
    const set = new Set();
    ESPECIES.forEach((e) => {
      const g = filas.filter((f) => f.especie === e.nombre && f.dds_madurez !== null);
      if (g.length < 4) return;
      const q = cuartil1(g.map((f) => f.dds_madurez));
      g.forEach((f) => { if (f.dds_madurez <= q) set.add(f.codigo_criba); });
    });
    return set;
  }
  function diasSiembra() {
    const fs = (filas.find((f) => /^\d{4}-\d{2}-\d{2}$/.test(f.fecha_siembra || "")) || {}).fecha_siembra || SIEMBRA_DEFECTO;
    const [y, m, d] = fs.split("-").map(Number);
    const hoy = new Date();
    return Math.floor((Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()) - Date.UTC(y, m - 1, d)) / 86400000);
  }
  function etapa(d) {
    const i = d < 0 ? 0 : d < 15 ? 1 : d < 45 ? 2 : d < 80 ? 3 : d < 140 ? 4 : d < 190 ? 5 : 6;
    return t("et." + i);
  }

  // ---------- Render ----------
  function render() {
    const d = diasSiembra();
    $("st-dds").textContent = d < 0 ? "0" : String(d);
    $("st-emerg").textContent = `${filas.filter((f) => f.dds_emergencia !== null || f.pct_emergencia !== null).length}/${filas.length}`;
    const total = filas.length * VARS.length;
    $("st-avance").textContent = total ? `${Math.round((filas.reduce((a, f) => a + llenas(f), 0) / total) * 100)} %` : "0 %";
    $("st-etapa").textContent = etapa(d);
    renderUltima();
    dibujarMapa();
    renderTimeline(d);
    renderPlan();
    renderProgreso();
    renderCurvaEm();
    renderComparacion();
    renderCatalogo();
    renderPrep();
    renderSimilitud();
    renderPrecocidad();
    abrirPendiente();
  }

  function renderPlan() {
    const fs = (filas.find((f) => /^\d{4}-\d{2}-\d{2}$/.test(f.fecha_siembra || "")) || {}).fecha_siembra || SIEMBRA_DEFECTO;
    const [y, m, d] = fs.split("-").map(Number);
    const fmtF = new Intl.DateTimeFormat(lang === "es" ? "es-PE" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    const fecha = (dds) => fmtF.format(new Date(Date.UTC(y, m - 1, d + dds)));
    const hoy = diasSiembra();
    $("plan-etapas").innerHTML = t("plan.etapas").map(([nom, a, b, frec, vars]) => {
      const ahora = hoy >= a && hoy <= b;
      return `<li class="${ahora ? "ahora" : hoy > b ? "hecho" : ""}">
        <div class="pl-top"><strong>${esc(nom)}</strong>${ahora ? `<span class="tag-ahora">${esc(t("plan.ahora"))}</span>` : ""}</div>
        <span class="pl-f">${esc(fecha(a))} – ${esc(fecha(b))}</span>
        <span class="pl-d">${esc(t("plan.dds", { a, b }))} · ${esc(frec)}</span>
        <span class="pl-v">${vars.map((k) => `<span class="vchip">${esc(t("v." + k))}</span>`).join("")}</span></li>`;
    }).join("");
    $("tabla-plan").querySelector("tbody").innerHTML = VARS.map((v) =>
      `<tr><td>${v.g}</td><td>${esc(lbl(v))}</td><td>${esc(uni(v))}</td><td>${esc(t("w." + v.k))}</td><td>${esc(t("m." + v.k))}</td></tr>`).join("");
  }

  function renderCalendario() {
    const hoy = new Date().toISOString().slice(0, 10);
    $("calendario").innerHTML = t("ini.cal").map(([fecha, tit, desc, ini, fin]) => {
      const estado = hoy > fin ? "hecho" : hoy >= ini ? "ahora" : "";
      return `<li class="${estado}"><span class="cal-f">${esc(fecha)}</span><strong>${esc(tit)}</strong>${estado === "ahora" ? ` <span class="tag-ahora">${esc(t("ini.cal.ahora"))}</span>` : ""}<span class="cal-d">${esc(desc)}</span></li>`;
    }).join("");
  }

  function renderTimeline(d) {
    const pos = (x) => `${Math.max(0, Math.min(100, (x / EJE_MAX) * 100))}%`;
    const medidas = { Emergencia: "dds_emergencia", "Floración": "dds_inicio_floracion", Madurez: "dds_madurez" };
    const html = ESPECIES.map((e) => {
      const g = filas.filter((f) => f.especie === e.nombre);
      const segs = REF[e.nombre].map(([n, a, b]) =>
        `<div class="tl-seg" style="left:${pos(a)};width:calc(${pos(b)} - ${pos(a)});background:var(${e.css})" data-tip="${esc(t("tl.seg", { n: t("ref." + n), a, b }))}">${esc(t("ref." + n))}</div>`).join("");
      const marcas = Object.entries(medidas).map(([n, k]) => {
        const s = stats(g, k);
        return s ? `<div class="tl-mark" style="left:${pos(s.media)}" data-tip="${esc(t("tl.mark", { e: tEsp(e.nombre), n: t("ref." + n).toLowerCase(), m: fmt(s.media), k: s.n }))}"></div>` : "";
      }).join("");
      return `<div class="tl-row"><div class="tl-name"><span class="sw" style="background:var(${e.css})"></span>${esc(tEsp(e.nombre))}</div><div class="tl-track">${segs}${marcas}</div></div>`;
    }).join("");
    const ticks = [0, 50, 100, 150, 200, 250].map((x) => `<span style="left:${pos(x)}">${x}</span>`).join("");
    const movil = window.matchMedia("(max-width:600px)").matches;
    const hoy = d >= 0 && d <= EJE_MAX ? `<div class="tl-hoy" style="left:${movil ? `calc(100% * ${d / EJE_MAX})` : `calc(122px + (100% - 122px) * ${d / EJE_MAX})`}"><b>${esc(t("tl.hoy", { d }))}</b></div>` : "";
    $("timeline").innerHTML = html + `<div class="tl-axis">${ticks}</div>` + hoy;
  }

  function renderProgreso() {
    $("progreso").innerHTML = GRUPOS.map((g) => {
      const filasG = VARS.filter((v) => v.g === g).map((v) => {
        const n = filas.filter((f) => !vacio(f[v.k])).length;
        const p = filas.length ? (n / filas.length) * 100 : 0;
        return `<div class="pg-row"><span>${esc(lbl(v))}</span><span class="pg-n">${n}/${filas.length}</span><div class="pg-bar"><i style="width:${p}%"></i></div></div>`;
      }).join("");
      return `<div class="pg-grupo">${esc(t("g." + g))}</div>${filasG}`;
    }).join("");
  }

  function renderPrep() {
    $("prep").innerHTML = GRUPOS.map((g) => {
      const vs = VARS.filter((v) => v.g === g);
      const tot = filas.length * vs.length;
      const n = filas.reduce((a, f) => a + vs.filter((v) => !vacio(f[v.k])).length, 0);
      const p = tot ? Math.round((n / tot) * 100) : 0;
      return `<div class="pg-row"><span>${esc(t("g." + g))}</span><span class="pg-n">${p} %</span><div class="pg-bar"><i style="width:${p}%"></i></div></div>`;
    }).join("");
  }

  function llenarSelect() {
    $("sel-var").innerHTML = VARS.filter((v) => v.n).map((v) => `<option value="${v.k}">${esc(lbl(v))} (${esc(uni(v))})</option>`).join("");
  }

  function renderComparacion() {
    const v = VARS.find((x) => x.k === $("sel-var").value) || VARS[0];
    const st = ESPECIES.map((e) => ({ e, s: stats(filas.filter((f) => f.especie === e.nombre), v.k) }));
    if (!st.some((x) => x.s)) {
      $("comparacion").innerHTML = `<div class="vacio">${t("cmp.vacio", { v: esc(lbl(v).toLowerCase()) })}</div>`;
      return;
    }
    const max = Math.max(...st.filter((x) => x.s).map((x) => x.s.max)) || 1;
    const w = (x) => `${(x / max) * 100}%`;
    $("comparacion").innerHTML = st.map(({ e, s }) => {
      const nom = `<div class="tl-name"><span class="sw" style="background:var(${e.css})"></span>${esc(tEsp(e.nombre))}</div>`;
      if (!s) return `<div class="cmp-row">${nom}<div class="pend">${esc(t("cmp.sin"))}</div><div></div></div>`;
      return `<div class="cmp-row" data-tip="${esc(t("cmp.tip", { e: tEsp(e.nombre), m: fmt(s.media), u: uni(v), a: fmt(s.min), b: fmt(s.max), n: s.n }))}">${nom}
        <div class="cmp-bar"><i style="width:${w(s.media)};background:var(${e.css})"></i><span class="cmp-rng" style="left:${w(s.min)};width:calc(${w(s.max)} - ${w(s.min)})"></span></div>
        <div class="cmp-val"><b>${fmt(s.media)}</b> ${esc(uni(v))}<small>${esc(t("cmp.rango", { a: fmt(s.min), b: fmt(s.max), n: s.n }))}</small></div></div>`;
    }).join("") + `<p class="sub">${esc(t("cmp.nota"))}</p>`;
  }

  function renderCatalogo() {
    const q = $("q").value.trim().toLowerCase();
    const fe = $("f-especie").value, fs = $("f-estado").value, orden = $("f-orden").value;
    const prec = precoces();
    let lista = filas.filter((f) =>
      (!q || (f.codigo_criba || "").toLowerCase().includes(q)) &&
      (!fe || f.especie === fe) &&
      (!fs || (fs === "con" && tieneDatos(f)) || (fs === "sin" && !tieneDatos(f)) || (fs === "precoz" && prec.has(f.codigo_criba))));
    if (orden !== "codigo") {
      const asc = orden === "dds_madurez";
      lista = [...lista].sort((a, b) => {
        const x = a[orden], y = b[orden];
        if (x === null && y === null) return 0;
        if (x === null) return 1;
        if (y === null) return -1;
        return asc ? x - y : y - x;
      });
    }
    $("conteo").textContent = t("c.conteo", { a: lista.length, b: filas.length });
    const val = (x, u) => (x === null ? `<span class="pend">${esc(t("c.pend"))}</span>` : `${fmt(x)} ${esc(t("u." + u))}`);
    $("grid").innerHTML = lista.length ? lista.map((f) => {
      const e = esp(f.especie);
      const pc = Math.round((llenas(f) / VARS.length) * 100);
      return `<button type="button" class="card" style="--sp:var(${e.css})" data-codigo="${esc(f.codigo_criba)}">
        <span class="chip"><span class="sw" style="background:var(${e.css})"></span>${esc(tEsp(f.especie))}</span>
        <h3>${esc(f.codigo_criba)}</h3>
        <p class="sci">${esc(f.nombre_cientifico || e.cient)}</p>
        <dl class="kv">
          <dt>${esc(t("c.emerg"))}</dt><dd>${val(f.dds_emergencia, "dds")}</dd>
          <dt>${esc(t("c.pct"))}</dt><dd>${val(f.pct_emergencia, "%")}</dd>
          <dt>${esc(t("c.mad"))}</dt><dd>${val(f.dds_madurez, "dds")}</dd>
          <dt>${esc(t("c.rend"))}</dt><dd>${val(f.rendimiento_tha, "t/ha")}</dd>
        </dl>
        <div class="c-bar"><i style="width:${pc}%"></i></div>
        <div class="estado"><span>${esc(t("c.vars", { n: llenas(f), t: VARS.length }))}</span>${prec.has(f.codigo_criba) ? `<span class="tag">${esc(t("c.precoz"))}</span>` : ""}</div>
      </button>`;
    }).join("") : `<div class="vacio">${esc(t("c.nada"))}</div>`;
  }

  function abrirFicha(codigo) {
    const f = filas.find((x) => x.codigo_criba === codigo);
    if (!f) return;
    seleccion = codigo; dibujarMapa();
    const e = esp(f.especie);
    const grupo = filas.filter((x) => x.especie === f.especie);
    const pend = `<span class="pend">${esc(t("c.pend"))}</span>`;
    $("ficha-especie").innerHTML = `<span class="chip"><span class="sw" style="background:var(${e.css})"></span>${esc(tEsp(f.especie))} · <i>${esc(f.nombre_cientifico || e.cient)}</i></span>`;
    $("ficha-titulo").textContent = f.codigo_criba;
    const u = ubicacion(f);
    const gen = `<div class="f-grupo"><h3>${esc(t("fi.gen"))}</h3><table class="f-tabla"><tbody>
      <tr><td>${esc(t("fi.ubic"))}</td><td>${u ? esc(t("fi.ubicv", { s: u.sector, f: u.fila, c: u.columna })) : `<span class="pend">${esc(t("fi.sinubic"))}</span>`}</td></tr>
      <tr><td>${esc(t("v.fecha_siembra"))}</td><td>${esc(f.fecha_siembra || SIEMBRA_DEFECTO)}</td></tr>
      ${vacio(f.observaciones) ? "" : `<tr><td>${esc(t("v.observaciones"))}</td><td>${esc(f.observaciones)}</td></tr>`}
    </tbody></table></div>`;
    const grupos = GRUPOS.map((g) => {
      const rows = VARS.filter((v) => v.g === g).map((v) => {
        const x = f[v.k];
        const valor = vacio(x) ? pend : v.n ? `${fmt(x)} ${esc(uni(v))}` : esc(x);
        const s = v.n ? stats(grupo, v.k) : null;
        return `<tr><td>${esc(lbl(v))}</td><td>${valor}</td><td>${s ? `${fmt(s.media)} ${esc(uni(v))}` : "–"}</td></tr>`;
      }).join("");
      return `<div class="f-grupo"><h3>${esc(t("g." + g))}</h3><table class="f-tabla"><thead><tr><th>${esc(t("th.var"))}</th><th>${esc(t("fi.valor"))}</th><th>${esc(t("fi.prom", { e: tEsp(f.especie).toLowerCase() }))}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    }).join("");
    $("ficha-body").innerHTML = gen + `<div class="f-grupo" id="ficha-fotos">${fotosDeFicha(f.codigo_criba)}</div>` + grupos;
    if (medios === null) cargarGaleria();
    const dlg = $("ficha");
    if (!dlg.open) { if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", ""); }
  }

  function tablaColumnas() {
    $("tabla-cols").querySelector("tbody").innerHTML =
      GENERALES.map((v) => `<tr><td><code>${v.k}</code></td><td>${esc(lbl(v))}</td><td>${esc(uni(v))}</td><td>${esc(t("th.gen"))}</td></tr>`).join("") +
      VARS.map((v) => `<tr><td><code>${v.k}</code></td><td>${esc(lbl(v))}</td><td>${esc(uni(v))}</td><td>${v.g}</td></tr>`).join("");
  }

  // ---------- Croquis de campo (8 × 32,8 m) ----------
  const svg = $("moray");
  let seleccion = null;
  function dibujarMapa() {
    const W = svg.clientWidth, H = svg.clientHeight;
    if (!W || !H) return;
    const ANCHO = 8, LARGO = 32.8, izq = 34;
    const k = Math.min((W - izq - 6) / ANCHO, (H - 8) / LARGO);
    const x0 = izq + (W - izq - ANCHO * k) / 2, y0 = (H - LARGO * k) / 2;
    const offs = []; let acc = 0;
    SECTORES.forEach(([nf]) => { offs.push(acc); acc += nf + 1; });
    let s = `<rect x="${(x0 - 0.3 * k).toFixed(1)}" y="${(y0 - 0.3 * k).toFixed(1)}" width="${((ANCHO + 0.6) * k).toFixed(1)}" height="${((LARGO + 0.6) * k).toFixed(1)}" rx="4" fill="#1f3d2a"/>`;
    SECTORES.forEach(([nf], i) => {
      const yc = y0 + (offs[i] + nf / 2) * 0.8 * k;
      s += `<text x="${(x0 - 0.5 * k).toFixed(1)}" y="${(yc + 4).toFixed(1)}" text-anchor="end" fill="#b9cdbd" font-size="12" font-family="Source Sans 3, sans-serif">S${i + 1}</text>`;
    });
    const hcel = 0.8 * k - 2, fs = Math.max(8, Math.min(12, hcel * 0.72));
    filas.forEach((f) => {
      const u = ubicacion(f);
      if (!u) return;
      const e = esp(f.especie);
      const x = x0 + (u.columna - 1) * 3 * k, y = y0 + (offs[u.sector - 1] + u.fila - 1) * 0.8 * k + 1;
      const lleno = tieneDatos(f), sel = seleccion === f.codigo_criba;
      const tip = t("map.tip", { c: f.codigo_criba, e: tEsp(e.nombre), s: u.sector, f: u.fila, k: u.columna, x: lleno ? t("c.vars", { n: llenas(f), t: VARS.length }) : t("map.pend") });
      s += `<g class="cel" data-codigo="${esc(f.codigo_criba)}" data-tip="${esc(tip)}">`;
      s += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(2 * k).toFixed(1)}" height="${hcel.toFixed(1)}" rx="2" fill="${lleno ? e.band : "#163021"}" stroke="${sel ? "#f3c969" : e.band}" stroke-width="${sel ? 3 : 1.5}"/>`;
      if (2 * k > 26) s += `<text x="${(x + k).toFixed(1)}" y="${(y + hcel / 2 + fs * 0.36).toFixed(1)}" text-anchor="middle" font-size="${fs.toFixed(1)}" font-weight="600" font-family="Source Sans 3, sans-serif" fill="${lleno ? "#10170f" : "#e3eee5"}">${esc(f.codigo_criba.slice(6))}</text>`;
      s += `</g>`;
    });
    svg.innerHTML = s;
  }
  const roMapa = new ResizeObserver(dibujarMapa);
  roMapa.observe(svg);

  // ---------- Vistas (menú) y enlaces de los QR ----------
  // Modo investigador: las herramientas de registro y subida solo se muestran en tus dispositivos.
  // Se activa una vez abriendo la dirección con #investigador y queda guardado en ese dispositivo.
  const CLAVE_INV = "andeanbio-investigador";
  let investigador = false;
  try { investigador = localStorage.getItem(CLAVE_INV) === "1"; } catch (e) { /* sin almacenamiento */ }
  function aplicarModoInv() { document.documentElement.classList.toggle("inv", investigador); }
  aplicarModoInv();
  $("btn-salir-inv").addEventListener("click", () => {
    investigador = false; try { localStorage.removeItem(CLAVE_INV); localStorage.removeItem("andeanbio-gh-token"); } catch (e) { /* sin almacenamiento */ }
    aplicarModoInv(); if (/registrar|subir-fotos/.test(location.hash)) location.hash = "#inicio"; else mostrarVista();
  });
  const VISTAS = ["inicio", "explorar", "diversidad", "foto", "galeria", "registrar"];
  let pendiente = null;
  function abrirPendiente() {
    if (!pendiente || !filas.length) return;
    const c = pendiente; pendiente = null;
    abrirFicha(c);
  }
  function mostrarVista() {
    let h = decodeURIComponent(location.hash.replace("#", ""));
    if (h === "investigador") {
      // Solo sirve para crear la primera cuenta. Si ya existe datos/acceso.json, pide usuario y contraseña.
      history.replaceState(null, "", "#inicio");
      leerAcceso().then((acc) => {
        if (acc && acc.cuentas.length) { abrirAcceso(); return; }
        investigador = true; try { localStorage.setItem(CLAVE_INV, "1"); } catch (e) { /* sin almacenamiento */ }
        aplicarModoInv(); location.hash = "#registrar";
      });
      h = "inicio";
    }
    if (!investigador && (h === "registrar" || h === "subir-fotos" || h === "cuentas" || h === "github")) h = h === "subir-fotos" ? "galeria" : "inicio";
    let v = h === "" ? "inicio" : VISTAS.includes(h) ? h : (h === "similitud" || h === "clima-ver" || h === "clima") ? "diversidad" : h === "subir-fotos" ? "galeria" : (h === "cuentas" || h === "github") ? "registrar" : "explorar";
    if (/^CRIBA-[MUPO]\d{2}$/i.test(h)) { v = "explorar"; pendiente = h.toUpperCase(); }
    VISTAS.forEach((x) => ($("v-" + x).hidden = x !== v));
    document.querySelectorAll(".tabs a").forEach((a) => {
      if (a.dataset.vista === v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    if (VISTAS.includes(h) || h === "") window.scrollTo(0, 0);
    if (h === "clima-ver") requestAnimationFrame(() => $("clima").scrollIntoView());
    if (v === "foto") revisarModelo();
    if (v !== "explorar" && $("ficha").open) $("ficha").close();
    if ($("acceso").open && investigador) $("acceso").close();
    if ($("visor").open) $("visor").close();
    if (v === "registrar") { renderRegistro(); revisarCuentas(); renderGithub(); if (h === "github") requestAnimationFrame(() => $("github").scrollIntoView()); if (h === "cuentas") requestAnimationFrame(() => $("cuentas").scrollIntoView()); }
    if (v === "galeria") { cargarGaleria(); if (h === "subir-fotos") requestAnimationFrame(() => $("subir-fotos").scrollIntoView()); }
    abrirPendiente();
  }
  window.addEventListener("hashchange", mostrarVista);

  // ---------- Módulo 2: diversidad real (Gower + UPGMA) y precocidad ----------
  const GRUPO_COL = ["#1e6b3a", "#d9730d", "#2c6fbb", "#b5338a", "#8a6d1f", "#0a8a8a", "#6b3fa0", "#c0392b"];
  function gower(lista) {
    const num = VARS.filter((v) => v.n), cat = VARS.filter((v) => !v.n);
    const rng = {};
    num.forEach((v) => {
      const xs = lista.map((f) => f[v.k]).filter((x) => x !== null && x !== undefined);
      rng[v.k] = xs.length ? Math.max(...xs) - Math.min(...xs) : 0;
    });
    const n = lista.length, D = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      let s = 0, c = 0;
      num.forEach((v) => {
        const x = lista[i][v.k], y = lista[j][v.k];
        if (x === null || y === null || x === undefined || y === undefined) return;
        s += rng[v.k] ? Math.abs(x - y) / rng[v.k] : 0; c++;
      });
      cat.forEach((v) => {
        const x = lista[i][v.k], y = lista[j][v.k];
        if (vacio(x) || vacio(y)) return;
        s += String(x).trim().toLowerCase() === String(y).trim().toLowerCase() ? 0 : 1; c++;
      });
      D[i][j] = D[j][i] = c ? s / c : 1;
    }
    return D;
  }
  function upgma(D) {
    const n = D.length;
    let act = Array.from({ length: n }, (_, i) => ({ id: i, hoja: i, h: 0, size: 1 }));
    const d = new Map();
    const key = (a, b) => (a < b ? a + "," + b : b + "," + a);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) d.set(key(i, j), D[i][j]);
    let next = n;
    const nodos = {};
    act.forEach((c) => (nodos[c.id] = c));
    while (act.length > 1) {
      let best = Infinity, bi = 0, bj = 1;
      for (let i = 0; i < act.length; i++) for (let j = i + 1; j < act.length; j++) {
        const v = d.get(key(act[i].id, act[j].id));
        if (v < best) { best = v; bi = i; bj = j; }
      }
      const A = act[bi], B = act[bj];
      const C = { id: next++, izq: A, der: B, h: best, size: A.size + B.size };
      nodos[C.id] = C;
      act.forEach((X) => {
        if (X === A || X === B) return;
        const v = (d.get(key(A.id, X.id)) * A.size + d.get(key(B.id, X.id)) * B.size) / C.size;
        d.set(key(C.id, X.id), v);
      });
      act = act.filter((X) => X !== A && X !== B);
      act.push(C);
    }
    return act[0];
  }
  function hojas(nodo, out = []) {
    if (nodo.hoja !== undefined) out.push(nodo.hoja); else { hojas(nodo.izq, out); hojas(nodo.der, out); }
    return out;
  }
  function cortar(nodo, h, out = []) {
    if (nodo.hoja !== undefined || nodo.h <= h) out.push(hojas(nodo)); else { cortar(nodo.izq, h, out); cortar(nodo.der, h, out); }
    return out;
  }
  let simCache = null;
  function renderSimilitud() {
    const esp = $("sim-esp").value, h = Number($("sim-umbral").value);
    $("sim-umbral-v").textContent = fmt(h, 2);
    $("sim-aviso").hidden = modo !== "demo";
    $("sim-aviso").textContent = t("sim.aviso.demo");
    const lista = filas.filter((f) => f.especie === esp && llenas(f) >= VARS.length / 2);
    const svgD = $("dendro");
    if (lista.length < 3) {
      $("sim-res").innerHTML = ""; $("dendro-fig").hidden = true; $("sim-pares").innerHTML = "";
      $("sim-vacio").innerHTML = `<div class="vacio">${esc(t("sim.vacio", { e: tEsp(esp).toLowerCase() }))}<br><br><button type="button" class="btn btn-sec" data-demo-sim>${esc(t("sim.demo"))}</button></div>`;
      simCache = null;
      return;
    }
    $("sim-vacio").innerHTML = ""; $("dendro-fig").hidden = false;
    const D = gower(lista), raiz = upgma(D);
    const grupos = cortar(raiz, h).sort((x, y) => y.length - x.length);
    const grupoDe = {}; let gi = 0;
    grupos.forEach((g) => { const col = g.length > 1 && gi < GRUPO_COL.length ? GRUPO_COL[gi++] : null; g.forEach((i) => (grupoDe[i] = { n: grupos.indexOf(g) + 1, col })); });
    const pares = [];
    for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) if (D[i][j] <= h) pares.push([i, j, D[i][j]]);
    pares.sort((x, y) => x[2] - y[2]);
    $("sim-res").innerHTML = `<p><strong>${esc(t("sim.res", { n: lista.length, g: grupos.length, u: fmt(h, 2), p: pares.length }))}</strong></p>`;
    $("sim-pares").innerHTML = pares.length ? pares.slice(0, 20).map(([i, j, dd]) =>
      `<div class="par"><button type="button" class="lnk" data-codigo="${esc(lista[i].codigo_criba)}">${esc(lista[i].codigo_criba)}</button><span class="par-eq">≈</span><button type="button" class="lnk" data-codigo="${esc(lista[j].codigo_criba)}">${esc(lista[j].codigo_criba)}</button><span class="par-d">${esc(t("sim.par", { d: fmt(dd, 3) }))}</span></div>`).join("")
      : `<div class="al al-ok">${esc(t("sim.sinpares"))}</div>`;
    simCache = { lista, raiz, grupoDe, h };
    dibujarDendro();
  }
  function dibujarDendro() {
    const svgD = $("dendro");
    if (!simCache) return;
    const { lista, raiz, grupoDe, h } = simCache;
    const W = svgD.clientWidth;
    const orden = hojas(raiz), fila = 22, arr = 10, abj = 34, izq = 92, der = 16;
    const H = arr + orden.length * fila + abj;
    $("dendro-fig").style.height = H + "px";
    const maxH = Math.max(raiz.h, h) * 1.05 || 1;
    const x = (v) => izq + (v / maxH) * (W - izq - der);
    const yHoja = {}; orden.forEach((i, k) => (yHoja[i] = arr + k * fila + fila / 2));
    let s = "";
    for (let v = 0; v <= maxH + 1e-9; v += maxH > 0.5 ? 0.1 : 0.05) s += `<line x1="${x(v).toFixed(1)}" x2="${x(v).toFixed(1)}" y1="${arr}" y2="${H - abj}" stroke="var(--line)"/><text x="${x(v).toFixed(1)}" y="${H - abj + 16}" text-anchor="middle" font-size="12" fill="var(--mute)">${fmt(Math.round(v * 100) / 100, 2)}</text>`;
    s += `<text x="${(izq + W - der) / 2}" y="${H - 4}" text-anchor="middle" font-size="12" fill="var(--mute)">${esc(t("sim.eje"))}</text>`;
    const pos = (nodo) => {
      if (nodo.hoja !== undefined) return { y: yHoja[nodo.hoja], col: grupoDe[nodo.hoja].col };
      const a = pos(nodo.izq), b = pos(nodo.der);
      const col = a.col && a.col === b.col && nodo.h <= h ? a.col : null;
      const st = col || "var(--mute)";
      s += `<path d="M${x(nodo.izq.h).toFixed(1)} ${a.y.toFixed(1)}H${x(nodo.h).toFixed(1)}V${b.y.toFixed(1)}H${x(nodo.der.h).toFixed(1)}" fill="none" stroke="${st}" stroke-width="${col ? 2.5 : 1.5}"/>`;
      return { y: (a.y + b.y) / 2, col };
    };
    pos(raiz);
    s += `<line x1="${x(h).toFixed(1)}" x2="${x(h).toFixed(1)}" y1="${arr - 4}" y2="${H - abj}" stroke="#f3a712" stroke-width="2" stroke-dasharray="5 4"/>`;
    orden.forEach((i) => {
      const f = lista[i], g = grupoDe[i];
      s += `<g class="hoja" data-codigo="${esc(f.codigo_criba)}" data-tip="${esc(t("sim.tip", { c: f.codigo_criba, g: g.n }))}"><rect x="0" y="${(yHoja[i] - fila / 2).toFixed(1)}" width="${izq - 4}" height="${fila}" fill="transparent"/><circle cx="${izq - 10}" cy="${yHoja[i].toFixed(1)}" r="4.5" fill="${g.col || "var(--bg)"}" stroke="${g.col || "var(--mute)"}" stroke-width="1.5"/><text x="${izq - 20}" y="${(yHoja[i] + 4).toFixed(1)}" text-anchor="end" font-size="12.5" font-weight="${g.col ? 700 : 400}" fill="var(--ink)">${esc(f.codigo_criba.slice(6))}</text></g>`;
    });
    svgD.innerHTML = s;
  }
  function renderPrecocidad() {
    const bloques = ESPECIES.map((e) => {
      const g = filas.filter((f) => f.especie === e.nombre && f.dds_madurez !== null).sort((x, y) => x.dds_madurez - y.dds_madurez);
      const head = `<h3><span class="sw" style="background:var(${e.css})"></span>${esc(tEsp(e.nombre))}</h3>`;
      if (!g.length) return `<div class="prec-b">${head}<p class="pend">${esc(t("prec.vacio"))}</p></div>`;
      const q = g.length >= 4 ? cuartil1(g.map((f) => f.dds_madurez)) : -Infinity;
      return `<div class="prec-b">${head}<ol>${g.slice(0, 6).map((f) => `<li class="${f.dds_madurez <= q ? "q1" : ""}"><button type="button" class="lnk" data-codigo="${esc(f.codigo_criba)}">${esc(f.codigo_criba)}</button><span>${esc(t("prec.mad", { d: fmt(f.dds_madurez, 0) }))}</span><span class="pend">${f.rendimiento_tha !== null ? esc(t("prec.rend", { r: fmt(f.rendimiento_tha) })) : ""}</span></li>`).join("")}</ol></div>`;
    }).join("");
    $("prec").innerHTML = bloques;
  }
  const roDendro = new ResizeObserver(() => dibujarDendro());
  roDendro.observe($("dendro"));

  // ---------- Módulo 1: analizador de fotos (en el navegador) ----------
  const cv = $("an-canvas"), cx2 = cv.getContext("2d", { willReadFrequently: true });
  let anImg = null, anDatos = null, anEtiq = null, anSel = null, anEscala = null, anModo = null, anPuntos = [], anRes = null;
  let modelo = null, modeloEstado = "sin-revisar", etiquetas = null;

  function otsu(hist, total) {
    let sum = 0; for (let i = 0; i < hist.length; i++) sum += i * hist[i];
    let sumB = 0, wB = 0, max = 0, thr = 0;
    for (let i = 0; i < hist.length; i++) {
      wB += hist[i]; if (!wB) continue;
      const wF = total - wB; if (!wF) break;
      sumB += i * hist[i];
      const mB = sumB / wB, mF = (sum - sumB) / wF, v = wB * wF * (mB - mF) ** 2;
      if (v > max) { max = v; thr = i; }
    }
    return thr;
  }
  function segmentar() {
    const W = cv.width, H = cv.height, px = anDatos.data, n = W * H;
    // fondo: mediana del borde
    const borde = [[], [], []], m = Math.max(2, Math.round(Math.min(W, H) * 0.03));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (x >= m && x < W - m && y >= m && y < H - m) continue;
      if ((x + y) % 3) continue;
      const i = (y * W + x) * 4; borde[0].push(px[i]); borde[1].push(px[i + 1]); borde[2].push(px[i + 2]);
    }
    const med = borde.map((c) => c.sort((p, q) => p - q)[c.length >> 1]);
    const dist = new Uint16Array(n), hist = new Array(442).fill(0);
    for (let k = 0; k < n; k++) {
      const i = k * 4, d = Math.round(Math.sqrt((px[i] - med[0]) ** 2 + (px[i + 1] - med[1]) ** 2 + (px[i + 2] - med[2]) ** 2));
      dist[k] = d; hist[d]++;
    }
    const thr = Math.max(28, otsu(hist, n));
    const mask = new Uint8Array(n); for (let k = 0; k < n; k++) mask[k] = dist[k] > thr ? 1 : 0;
    // componentes conectados
    const etq = new Int32Array(n), tam = [0]; let nE = 0;
    const cola = new Int32Array(n);
    for (let k = 0; k < n; k++) {
      if (!mask[k] || etq[k]) continue;
      nE++; let ini = 0, fin = 0; cola[fin++] = k; etq[k] = nE; let c = 0;
      while (ini < fin) {
        const p = cola[ini++]; c++;
        const x = p % W, y = (p / W) | 0;
        if (x > 0 && mask[p - 1] && !etq[p - 1]) { etq[p - 1] = nE; cola[fin++] = p - 1; }
        if (x < W - 1 && mask[p + 1] && !etq[p + 1]) { etq[p + 1] = nE; cola[fin++] = p + 1; }
        if (y > 0 && mask[p - W] && !etq[p - W]) { etq[p - W] = nE; cola[fin++] = p - W; }
        if (y < H - 1 && mask[p + W] && !etq[p + W]) { etq[p + W] = nE; cola[fin++] = p + W; }
      }
      tam.push(c);
    }
    anEtiq = { etq, tam };
    let mejor = 0; for (let e = 1; e < tam.length; e++) if (!mejor || tam[e] > tam[mejor]) mejor = e;
    return mejor;
  }
  function medir(e) {
    const W = cv.width, H = cv.height, n = W * H, { etq, tam } = anEtiq;
    if (!e || tam[e] < n * 0.002) return null;
    // rellenar huecos: lo que no se alcanza desde el borde sin cruzar el objeto
    const fuera = new Uint8Array(n), cola = new Int32Array(n); let ini = 0, fin = 0;
    const push = (p) => { if (!fuera[p] && etq[p] !== e) { fuera[p] = 1; cola[fin++] = p; } };
    for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
    for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
    while (ini < fin) {
      const p = cola[ini++], x = p % W, y = (p / W) | 0;
      if (x > 0) push(p - 1); if (x < W - 1) push(p + 1); if (y > 0) push(p - W); if (y < H - 1) push(p + W);
    }
    let sx = 0, sy = 0, c = 0;
    for (let p = 0; p < n; p++) if (!fuera[p]) { sx += p % W; sy += (p / W) | 0; c++; }
    const mx = sx / c, my = sy / c; let cxx = 0, cyy = 0, cxy = 0;
    for (let p = 0; p < n; p++) if (!fuera[p]) { const dx = p % W - mx, dy = ((p / W) | 0) - my; cxx += dx * dx; cyy += dy * dy; cxy += dx * dy; }
    const ang = 0.5 * Math.atan2(2 * cxy, cxx - cyy), ux = Math.cos(ang), uy = Math.sin(ang);
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity, x0 = W, x1 = 0, y0 = H, y1 = 0;
    for (let p = 0; p < n; p++) if (!fuera[p]) {
      const x = p % W, y = (p / W) | 0, dx = x - mx, dy = y - my, pa = dx * ux + dy * uy, pb = -dx * uy + dy * ux;
      if (pa < a0) a0 = pa; if (pa > a1) a1 = pa; if (pb < b0) b0 = pb; if (pb > b1) b1 = pb;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    // colores: k-medias (k = 2) sobre una muestra del objeto
    const px = anDatos.data, mues = [];
    const paso = Math.max(1, Math.floor(tam[e] / 6000));
    let cnt = 0;
    for (let p = 0; p < n; p++) if (etq[p] === e && (cnt++ % paso === 0)) mues.push([px[p * 4], px[p * 4 + 1], px[p * 4 + 2]]);
    mues.sort((p, q) => (p[0] + p[1] + p[2]) - (q[0] + q[1] + q[2]));
    let cen = [mues[Math.floor(mues.length * 0.3)].slice(), mues[Math.floor(mues.length * 0.7)].slice()], asig = new Uint8Array(mues.length);
    for (let it = 0; it < 12; it++) {
      const acc = [[0, 0, 0, 0], [0, 0, 0, 0]];
      mues.forEach((m2, i) => {
        const d0 = (m2[0] - cen[0][0]) ** 2 + (m2[1] - cen[0][1]) ** 2 + (m2[2] - cen[0][2]) ** 2;
        const d1 = (m2[0] - cen[1][0]) ** 2 + (m2[1] - cen[1][1]) ** 2 + (m2[2] - cen[1][2]) ** 2;
        const k = d1 < d0 ? 1 : 0; asig[i] = k; acc[k][0] += m2[0]; acc[k][1] += m2[1]; acc[k][2] += m2[2]; acc[k][3]++;
      });
      cen = acc.map((s2, k) => (s2[3] ? [s2[0] / s2[3], s2[1] / s2[3], s2[2] / s2[3]] : cen[k]));
    }
    const nk = [0, 0]; asig.forEach((k) => nk[k]++);
    const colores = [0, 1].map((k) => ({ rgb: cen[k].map(Math.round), pct: nk[k] / mues.length })).sort((p, q) => q.pct - p.pct);
    return { e, mx, my, ux, uy, a0, a1, b0, b1, largo: a1 - a0 + 1, ancho: b1 - b0 + 1, area: c, caja: [x0, y0, x1, y1], colores };
  }
  const hex = (rgb) => "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("");
  function nombreColor([r, g, b]) {
    const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255, l = (max + min) / 2, d = max - min;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    let h = 0;
    if (d) { const R = r / 255, G = g / 255, B = b / 255; h = max === R ? 60 * (((G - B) / d) % 6) : max === G ? 60 * ((B - R) / d + 2) : 60 * ((R - G) / d + 4); if (h < 0) h += 360; }
    if (l < 0.16) return "negro";
    if (s < 0.15) return l > 0.72 ? "blanco" : "gris";
    if (l > 0.78 && (h < 70 || h > 330)) return "blanco";
    if (h >= 345 || h < 12) return l > 0.62 ? "rosado" : "rojo";
    if (h >= 250) return h >= 300 && l > 0.55 ? "rosado" : "morado";
    if (h < 40) return l < 0.38 || s < 0.35 ? "marron" : "naranja";
    if (h < 70) return l < 0.35 ? "marron" : "amarillo";
    if (h < 170) return "verde";
    return "morado";
  }
  function dibujarAnalisis() {
    if (!anImg) return;
    cx2.putImageData(anDatos, 0, 0);
    if (anRes) {
      const W = cv.width, H = cv.height, { etq } = anEtiq, img = cx2.getImageData(0, 0, W, H), d = img.data;
      for (let p = 0; p < W * H; p++) {
        if (etq[p] !== anRes.e) continue;
        const x = p % W, y = (p / W) | 0;
        const bordeP = x === 0 || y === 0 || x === W - 1 || y === H - 1 || etq[p - 1] !== anRes.e || etq[p + 1] !== anRes.e || etq[p - W] !== anRes.e || etq[p + W] !== anRes.e;
        if (bordeP) { d[p * 4] = 243; d[p * 4 + 1] = 201; d[p * 4 + 2] = 105; }
      }
      cx2.putImageData(img, 0, 0);
      const lw = Math.max(2, cv.width / 300);
      cx2.lineWidth = lw; cx2.strokeStyle = "#f3c969"; cx2.setLineDash([lw * 4, lw * 3]);
      const { mx, my, ux, uy, a0, a1, b0, b1 } = anRes;
      cx2.beginPath(); cx2.moveTo(mx + ux * a0, my + uy * a0); cx2.lineTo(mx + ux * a1, my + uy * a1);
      cx2.moveTo(mx - uy * b0, my + ux * b0); cx2.lineTo(mx - uy * b1, my + ux * b1); cx2.stroke(); cx2.setLineDash([]);
    }
    if (anPuntos.length) {
      cx2.fillStyle = "#e8452c"; cx2.strokeStyle = "#e8452c"; cx2.lineWidth = Math.max(2, cv.width / 300);
      anPuntos.forEach(([x, y]) => { cx2.beginPath(); cx2.arc(x, y, Math.max(4, cv.width / 150), 0, 7); cx2.fill(); });
      if (anPuntos.length === 2) { cx2.beginPath(); cx2.moveTo(...anPuntos[0]); cx2.lineTo(...anPuntos[1]); cx2.stroke(); }
    }
  }
  function renderAnalisis() {
    const caja = $("an-res");
    if (!anImg) { caja.innerHTML = ""; return; }
    if (!anRes) { caja.innerHTML = `<div class="vacio">${esc(t("an.nodet"))}</div>`; return; }
    const cm = (v) => (anEscala ? `${fmt(v / anEscala)} cm` : `${Math.round(v)} px`);
    const area = anEscala ? `${fmt(anRes.area / anEscala ** 2)} cm²` : `${Math.round(anRes.area)} px²`;
    const rel = anRes.largo / anRes.ancho, fk = rel < 1.25 ? 0 : rel < 1.75 ? 1 : rel < 2.5 ? 2 : 3;
    const col = (c) => `<span class="sw-g" style="background:${hex(c.rgb)}"></span>${esc(t("col." + nombreColor(c.rgb)))} <span class="pend">${hex(c.rgb)} · ${Math.round(c.pct * 100)} %</span>`;
    caja.innerHTML = `<dl class="an-dl">
      <dt>${esc(t("an.largo"))}</dt><dd>${cm(anRes.largo)}</dd>
      <dt>${esc(t("an.ancho"))}</dt><dd>${cm(anRes.ancho)}</dd>
      <dt>${esc(t("an.rel"))}</dt><dd>${fmt(rel, 2)}</dd>
      <dt>${esc(t("an.forma"))}</dt><dd>${esc(t("an.forma." + fk))}</dd>
      <dt>${esc(t("an.area"))}</dt><dd>${area}</dd>
      <dt>${esc(t("an.color1"))}</dt><dd>${col(anRes.colores[0])}</dd>
      ${anRes.colores[1].pct > 0.12 ? `<dt>${esc(t("an.color2"))}</dt><dd>${col(anRes.colores[1])}</dd>` : ""}
    </dl>
    ${anEscala ? "" : `<p class="aviso-in">${esc(t("an.sinescala"))}</p>`}
    <p class="sub">${esc(t("an.forma.nota"))} ${esc(t("an.color.nota"))}</p>`;
  }
  async function revisarModelo() {
    if (modeloEstado !== "sin-revisar") return;
    modeloEstado = "revisando";
    try {
      const r = await fetch("modelo/model.json", { method: "HEAD", cache: "no-store" });
      modeloEstado = r.ok ? "disponible" : "no";
    } catch (e) { modeloEstado = "no"; }
    renderModelo(null);
  }
  function cargarScript(src) {
    return new Promise((ok, mal) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
  }
  async function identificar() {
    if (modeloEstado !== "disponible" || !anRes) return renderModelo(null);
    $("an-modelo").innerHTML = `<p class="cl-est">${esc(t("an.mod.cargando"))}</p>`;
    try {
      if (!window.tf) await cargarScript("https://cdnjs.cloudflare.com/ajax/libs/tensorflow/4.22.0/tf.min.js");
      if (!modelo) modelo = await window.tf.loadLayersModel("modelo/model.json");
      if (!etiquetas) etiquetas = await (await fetch("modelo/etiquetas.json")).json();
      // Misma preparación que en el entrenamiento: foto completa, ajustada a 224 × 224 con bordes negros
      const tmp = document.createElement("canvas"); tmp.width = tmp.height = 224;
      const tc = tmp.getContext("2d"); tc.fillStyle = "#000"; tc.fillRect(0, 0, 224, 224);
      const k = 224 / Math.max(anImg.width, anImg.height), w2 = anImg.width * k, h2 = anImg.height * k;
      tc.drawImage(anImg, (224 - w2) / 2, (224 - h2) / 2, w2, h2);
      const pred = window.tf.tidy(() => modelo.predict(window.tf.browser.fromPixels(tmp).toFloat().expandDims(0)).dataSync());
      const top = Array.from(pred).map((p, i) => [etiquetas[i], p]).sort((a2, b2) => b2[1] - a2[1]).slice(0, 3);
      renderModelo(top);
    } catch (e) { $("an-modelo").innerHTML = `<p class="cl-est">${esc(t("an.mod.error"))}</p>`; }
  }
  function renderModelo(top) {
    const caja = $("an-modelo");
    if (modeloEstado !== "disponible") { caja.innerHTML = `<div class="al al-ok">${esc(t("an.mod.no"))}</div>`; return; }
    if (!top) { caja.innerHTML = ""; return; }
    caja.innerHTML = `<h3>${esc(t("an.mod.top"))}</h3>` + (top[0][1] < 0.5 ? `<p class="aviso-in">${esc(t("an.mod.duda"))}</p>` : "") +
      top.map(([c, p]) => `<div class="top3"><button type="button" class="lnk" data-codigo="${esc(c)}">${esc(c)}</button><div class="pg-bar"><i style="width:${(p * 100).toFixed(1)}%"></i></div><span>${fmt(p * 100, 1)} %</span></div>`).join("");
  }
  function analizar(e) {
    anRes = medir(e); anSel = e;
    dibujarAnalisis(); renderAnalisis(); identificar();
  }
  $("an-file").addEventListener("change", (ev) => {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    const url = URL.createObjectURL(f), img = new Image();
    img.onload = () => {
      const esc2 = Math.min(1, 900 / Math.max(img.width, img.height));
      cv.width = Math.round(img.width * esc2); cv.height = Math.round(img.height * esc2);
      cx2.drawImage(img, 0, 0, cv.width, cv.height);
      anImg = img; anDatos = cx2.getImageData(0, 0, cv.width, cv.height); anEscala = null; anPuntos = []; anModo = null;
      cv.hidden = false; $("an-vacio").hidden = true;
      $("an-estado").textContent = t("an.escala.ayuda");
      analizar(segmentar());
    };
    img.src = url;
    ev.target.value = "";
  });
  $("an-escala").addEventListener("click", () => {
    if (!anImg) { $("an-file").click(); return; }
    anModo = "escala"; anPuntos = []; dibujarAnalisis();
    $("an-estado").textContent = t("an.escala.p1");
  });
  cv.addEventListener("click", (ev) => {
    const r = cv.getBoundingClientRect(), x = (ev.clientX - r.left) * cv.width / r.width, y = (ev.clientY - r.top) * cv.height / r.height;
    if (anModo === "escala") {
      anPuntos.push([x, y]);
      if (anPuntos.length === 1) $("an-estado").textContent = t("an.escala.p2");
      else {
        const dpx = Math.hypot(anPuntos[1][0] - anPuntos[0][0], anPuntos[1][1] - anPuntos[0][1]), cmv = num($("an-cm").value) || 5;
        anEscala = dpx / cmv; anModo = null;
        $("an-estado").textContent = t("an.escala.ok", { p: fmt(anEscala) });
        renderAnalisis();
      }
      dibujarAnalisis();
      return;
    }
    if (!anEtiq) return;
    const e = anEtiq.etq[Math.floor(y) * cv.width + Math.floor(x)];
    if (e) analizar(e);
  });

  // ---------- Clima: pronóstico (Open-Meteo) y mediciones de la parcela (Elitech) ----------
  const LAT = -13.3325, LON = -72.19587, ALT = 3543;
  const URL_OM = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&elevation=${ALT}` +
    "&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,weather_code" +
    "&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,precipitation_hours,wind_speed_10m_max,weather_code" +
    "&timezone=America%2FLima&forecast_days=7";
  let pron = null, pronEstado = "cargando", pronHora = null;
  let medidos = [], medArchivo = false;

  const wmo = (c) => {
    const k = c === 0 ? 0 : c === 1 ? 1 : c === 2 ? 2 : c === 3 ? 3 : c <= 48 ? 45 : c <= 57 ? 51 : c <= 67 ? 61 : c <= 77 ? 71 : c <= 82 ? 80 : c <= 86 ? 85 : c === 95 ? 95 : 96;
    return t("wmo." + k);
  };
  const granizo = (c) => c === 96 || c === 99;
  const iconoWmo = (c) => (c === 0 ? "☀️" : c === 1 ? "🌤️" : c === 2 ? "⛅" : c === 3 ? "☁️" : c <= 48 ? "🌫️" : c <= 57 ? "🌦️" : c <= 67 ? "🌧️" : c <= 77 ? "🌨️" : c <= 82 ? "🌦️" : c <= 86 ? "🌨️" : "⛈️");
  const fmtDia = (iso) => new Intl.DateTimeFormat(lang === "es" ? "es-PE" : "en-GB", { weekday: "short", day: "numeric", timeZone: "UTC" }).format(new Date(iso + "T12:00:00Z"));
  const fmtFechaHora = (d) => new Intl.DateTimeFormat(lang === "es" ? "es-PE" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" }).format(d) + ` (${t("cl.pe")})`;

  async function cargarPronostico() {
    try {
      const r = await fetch(URL_OM);
      if (!r.ok) throw new Error(r.status);
      pron = await r.json(); pronEstado = "ok"; pronHora = new Date();
      try { localStorage.setItem("andeanid-pron", JSON.stringify({ h: pronHora.getTime(), d: pron })); } catch (e) { /* sin almacenamiento */ }
    } catch (e) {
      let guardado = null;
      try { guardado = JSON.parse(localStorage.getItem("andeanid-pron") || "null"); } catch (e2) { /* nada */ }
      if (guardado && guardado.d) { pron = guardado.d; pronHora = new Date(guardado.h); pronEstado = "cache"; } else pronEstado = "error";
    }
    renderClima();
  }

  function pronosticoEjemplo() {
    const hoy = new Date(), dias = [], mins = [1.2, -0.8, 2.5, 3.1, 0.4, -1.6, 2.0], maxs = [17.2, 16.1, 15.0, 14.2, 16.8, 15.5, 17.9], cods = [2, 1, 61, 96, 3, 0, 80];
    for (let i = 0; i < 7; i++) { const d = new Date(Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + i)); dias.push(d.toISOString().slice(0, 10)); }
    pron = { current: { temperature_2m: 11.4, relative_humidity_2m: 58, wind_speed_10m: 9.7, precipitation: 0, weather_code: 2 },
      daily: { time: dias, temperature_2m_min: mins, temperature_2m_max: maxs, precipitation_sum: [0, 0, 3.2, 6.1, 0.4, 0, 1.0], precipitation_probability_max: [5, 10, 70, 85, 35, 5, 40], precipitation_hours: [0, 0, 4, 6, 1, 0, 2], wind_speed_10m_max: [18, 15, 22, 25, 17, 14, 16], weather_code: cods } };
    pronEstado = "ejemplo"; pronHora = new Date();
    renderClima();
  }

  function filasCSV(texto) {
    texto = texto.replace(/^﻿/, "");
    const primera = texto.split(/\r?\n/)[0] || "";
    const sep = (primera.match(/;/g) || []).length > (primera.match(/,/g) || []).length ? ";" : (primera.includes("\t") ? "\t" : ",");
    return texto.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split(sep).map((x) => x.replace(/^"|"$/g, "").trim()));
  }
  function parseFecha(s) {
    let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T]?(\d{1,2})?:?(\d{2})?/.exec(s);
    if (m) return { dia: `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`, d: new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) };
    m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})[ T]?(\d{1,2})?:?(\d{2})?/.exec(s);
    if (m) return { dia: `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`, d: new Date(+m[3], m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0)) };
    return null;
  }
  function parseClima(texto) {
    const f = filasCSV(texto);
    if (f.length < 2) return [];
    const cab = f[0].map((h) => h.toLowerCase());
    const iT = cab.findIndex((h) => h.includes("temp")), iH = cab.findIndex((h) => h.includes("hum"));
    let iF = cab.findIndex((h) => /fecha|time|date|hora/.test(h) && !h.includes("temp"));
    if (iF < 0) iF = 0;
    if (iT < 0) return [];
    const porDia = {};
    let ultima = null;
    f.slice(1).forEach((row) => {
      const fe = parseFecha(row[iF] || ""), tv = num(row[iT]), hv = iH >= 0 ? num(row[iH]) : null;
      if (!fe || tv === null) return;
      const o = porDia[fe.dia] || (porDia[fe.dia] = { fecha: fe.dia, min: Infinity, max: -Infinity, hs: [] });
      o.min = Math.min(o.min, tv); o.max = Math.max(o.max, tv);
      if (hv !== null) o.hs.push(hv);
      if (!ultima || fe.d > ultima) ultima = fe.d;
    });
    const dias = Object.values(porDia).sort((x, y) => (x.fecha < y.fecha ? -1 : 1));
    dias.ultima = ultima;
    return dias;
  }
  async function cargarMedidos() {
    try {
      const r = await fetch("datos/clima_moray.csv", { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      medidos = parseClima(await r.text());
    } catch (e) { medidos = []; }
    renderClima();
  }

  // Gráfico de rango diario (mínima–máxima) con línea de 0 °C
  function graficoRango(svgEl, dias, extra) {
    const W = svgEl.clientWidth, H = svgEl.clientHeight;
    if (!W || !H) return;
    if (!dias.length) { svgEl.innerHTML = ""; return; }
    const izq = 36, der = 8, arr = 22, abj = 26;
    const lo = Math.min(-2, ...dias.map((d) => d.min)) - 1, hi = Math.max(10, ...dias.map((d) => d.max)) + 2;
    const y = (v) => arr + (hi - v) / (hi - lo) * (H - arr - abj);
    const bw = (W - izq - der) / dias.length;
    let s = "";
    const paso = hi - lo > 30 ? 10 : 5;
    for (let v = Math.ceil(lo / paso) * paso; v <= hi; v += paso) {
      s += `<line x1="${izq}" x2="${W - der}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="var(--line)"/><text x="${izq - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" font-size="12" fill="var(--mute)">${v}°</text>`;
    }
    s += `<line x1="${izq}" x2="${W - der}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" stroke="#2c6fbb" stroke-width="1.5" stroke-dasharray="4 4"/>`;
    const conTexto = bw >= 34, cadaEtiqueta = Math.max(1, Math.ceil(46 / bw));
    dias.forEach((d, i) => {
      const cx = izq + bw * (i + 0.5), w = Math.max(3, Math.min(18, bw * 0.5));
      const hel = d.min <= 0, rie = !hel && d.min <= 2;
      const col = hel ? "#2c6fbb" : rie ? "#7aa7d9" : "var(--mute)";
      s += `<g data-tip="${esc(t("cl.tip", { d: fmtDia(d.fecha), a: fmt(d.min), b: fmt(d.max) }) + (extra && extra(d) ? " · " + extra(d) : ""))}">`;
      s += `<rect x="${(cx - bw / 2).toFixed(1)}" y="${arr}" width="${bw.toFixed(1)}" height="${H - arr - abj}" fill="transparent"/>`;
      s += `<rect x="${(cx - w / 2).toFixed(1)}" y="${y(d.max).toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(2, y(d.min) - y(d.max)).toFixed(1)}" rx="${(w / 2).toFixed(1)}" fill="url(#gradT)"/>`;
      s += `<circle cx="${cx.toFixed(1)}" cy="${y(d.min).toFixed(1)}" r="4" fill="${col}" stroke="var(--bg)" stroke-width="2"/>`;
      if (conTexto) {
        s += `<text x="${cx.toFixed(1)}" y="${(y(d.max) - 6).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--ink)">${fmt(d.max, 0)}°</text>`;
        s += `<text x="${cx.toFixed(1)}" y="${(y(d.min) + 16).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="600" fill="${hel ? "#2c6fbb" : "var(--ink)"}">${fmt(d.min, 0)}°</text>`;
      }
      if (i % cadaEtiqueta === 0) s += `<text x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="12" fill="var(--mute)">${esc(fmtDia(d.fecha))}</text>`;
      s += `</g>`;
    });
    svgEl.innerHTML = `<defs><linearGradient id="gradT" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9730d"/><stop offset="1" stop-color="#2c6fbb"/></linearGradient></defs>` + s;
  }

  // Reloj con la hora local de Moray (Perú, UTC−5), se actualiza solo
  function horaMoray(conFecha) {
    const loc = lang === "en" ? "en-GB" : "es-PE";
    const h = new Intl.DateTimeFormat(loc, { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" }).format(new Date());
    if (!conFecha) return h;
    const f = new Intl.DateTimeFormat(loc, { weekday: "long", day: "numeric", month: "long", timeZone: "America/Lima" }).format(new Date());
    return { h, f: f.charAt(0).toUpperCase() + f.slice(1) };
  }
  function tictac() {
    document.querySelectorAll("[data-reloj]").forEach((el) => (el.textContent = horaMoray()));
    document.querySelectorAll("[data-reloj-fecha]").forEach((el) => (el.textContent = horaMoray(true).f));
  }
  setInterval(tictac, 15000);

  function renderClima() {
    const relojCard = `<div class="cl-card cl-reloj"><span>${esc(t("cl.hora"))}</span><b data-reloj>${esc(horaMoray())}</b><span data-reloj-fecha>${esc(horaMoray(true).f)}</span></div>`;
    const cards = (c) => relojCard + [["cl.temp", `${fmt(c.temperature_2m)} °C`], ["cl.hum", `${fmt(c.relative_humidity_2m, 0)} %`], ["cl.viento", `${fmt(c.wind_speed_10m)} km/h`], ["cl.lluvia", `${fmt(c.precipitation)} mm`]]
      .map(([k, v]) => `<div class="cl-card"><span>${esc(t(k))}</span><b>${esc(v)}</b></div>`).join("");
    let diasPron = [];
    if (pron && pron.daily) {
      const dd = pron.daily;
      const sel = (k, i) => (dd[k] && dd[k][i] !== undefined ? dd[k][i] : null);
      diasPron = dd.time.map((f, i) => ({ fecha: f, min: dd.temperature_2m_min[i], max: dd.temperature_2m_max[i], lluvia: sel("precipitation_sum", i), prob: sel("precipitation_probability_max", i), horas: sel("precipitation_hours", i), viento: sel("wind_speed_10m_max", i), code: dd.weather_code[i] }));
    }
    // Panel completo
    if (pronEstado === "cargando") $("cl-ahora").innerHTML = relojCard + `<p class="cl-est">${esc(t("cl.cargando"))}</p>`;
    else if (pronEstado === "error") $("cl-ahora").innerHTML = relojCard + `<p class="cl-est">${esc(t("cl.error"))} <button type="button" class="btn btn-sec btn-ej" data-ejemplo>${esc(t("cl.ejemplo"))}</button></p>`;
    else {
      const c = pron.current || {};
      const est = pronEstado === "ejemplo" ? t("cl.ejemplo.aviso") : pronEstado === "cache" ? t("cl.cache", { h: fmtFechaHora(pronHora) }) : t("cl.actual", { h: fmtFechaHora(pronHora) });
      $("cl-ahora").innerHTML = (pronEstado === "ejemplo" ? `<p class="aviso-in cl-est">${esc(est)}</p>` : "") + cards(c) + `<p class="cl-est">${esc(wmo(c.weather_code))}${pronEstado === "ejemplo" ? "" : " · " + esc(est)}</p>`;
    }
    graficoRango($("cl-pron"), diasPron, (d) => wmo(d.code));
    renderDiasLluvia(diasPron);
    const alertas = diasPron.flatMap((d) => {
      const out = [];
      if (d.min <= 0) out.push(`<div class="al al-helada">${esc(t("cl.al.helada", { d: fmtDia(d.fecha), t: fmt(d.min) }))}</div>`);
      else if (d.min <= 2) out.push(`<div class="al al-riesgo">${esc(t("cl.al.riesgo", { d: fmtDia(d.fecha), t: fmt(d.min) }))}</div>`);
      if (granizo(d.code)) out.push(`<div class="al al-granizo">${esc(t("cl.al.granizo", { d: fmtDia(d.fecha) }))}</div>`);
      if ((d.lluvia || 0) >= 10) out.push(`<div class="al al-lluvia">${esc(t("cl.al.lluvia", { d: fmtDia(d.fecha), mm: fmt(d.lluvia) }))}</div>`);
      return out;
    });
    $("cl-alertas").innerHTML = diasPron.length ? (alertas.join("") || `<div class="al al-ok">${esc(t("cl.sinalertas"))}</div>`) : "";
    // Mediciones
    if (!medidos.length) {
      $("cl-med-res").innerHTML = `<div class="vacio">${esc(t("cl.med.vacio"))}</div>`;
      $("cl-med-fig").hidden = true;
    } else {
      const mn = medidos.reduce((a, d) => (d.min < a.min ? d : a)), mx = Math.max(...medidos.map((d) => d.max));
      const hel = medidos.filter((d) => d.min <= 0).length;
      $("cl-med-res").innerHTML = (medArchivo ? `<p class="aviso-in">${esc(t("cl.med.archivo"))}</p>` : "") +
        `<p><strong>${esc(t("cl.med.res", { n: medidos.length, min: fmt(mn.min), fmin: fmtDia(mn.fecha), max: fmt(mx), h: hel }))}</strong></p>` +
        (medidos.ultima ? `<p class="sub">${esc(t("cl.med.ult", { f: fmtFechaHora(medidos.ultima) }))}</p>` : "");
      $("cl-med-fig").hidden = false;
      graficoRango($("cl-med"), medidos.slice(-60), (d) => (d.hs.length ? `${t("cl.hum")} ${fmt(d.hs.reduce((a, b) => a + b, 0) / d.hs.length, 0)} %` : ""));
    }
    // Resumen en Inicio
    let mini;
    if (pronEstado === "ok" || pronEstado === "cache" || pronEstado === "ejemplo") {
      const c = pron.current || {}, hoy = diasPron[0];
      const badge = hoy ? (hoy.min <= 0 ? `<span class="badge-h">${esc(t("cl.helada"))}</span>` : hoy.min <= 2 ? `<span class="badge-h badge-r">${esc(t("cl.riesgo"))}</span>` : "") + (granizo(hoy.code) ? ` <span class="badge-h badge-g">${esc(t("cl.granizo"))}</span>` : "") : "";
      mini = `<strong>${esc(t("cl.ahora"))}</strong><span class="reloj" title="${esc(t("cl.hora"))}"><span data-reloj>${esc(horaMoray())}</span></span><span class="t">${fmt(c.temperature_2m)} °C</span>
        <span class="d">${esc(wmo(c.weather_code))} · ${esc(t("cl.hum"))} ${fmt(c.relative_humidity_2m, 0)} % · ${esc(t("cl.viento"))} ${fmt(c.wind_speed_10m)} km/h</span>
        ${hoy ? `<span class="d">${esc(t("cl.mini.hoy", { a: fmt(hoy.min), b: fmt(hoy.max) }))}</span>` : ""}${badge}`;
      if (pronEstado === "ejemplo") mini += `<span class="badge-h badge-ej">${esc(t("cl.ejemplo"))}</span>`;
    } else mini = `<strong>${esc(t("cl.ahora"))}</strong><span class="reloj"><span data-reloj>${esc(horaMoray())}</span></span><span class="d">${esc(t(pronEstado === "cargando" ? "cl.cargando" : "cl.error"))}</span>` + (pronEstado === "error" ? `<button type="button" class="btn-ej-mini" data-ejemplo>${esc(t("cl.ejemplo"))}</button>` : "");
    $("cl-mini").innerHTML = mini + `<a href="#clima-ver">${esc(t("cl.mini.ver"))}</a>`;
  }
  // Tabla de lluvia y tiempo por día, alineada con el gráfico de temperaturas
  function renderDiasLluvia(dias) {
    if (!dias.length) { $("cl-dias").innerHTML = ""; $("cl-resumen").textContent = ""; return; }
    $("cl-dias").style.setProperty("--n", dias.length);
    $("cl-dias").innerHTML = dias.map((d) => {
      const p = d.prob === null ? null : Math.round(d.prob), mm = d.lluvia === null ? null : d.lluvia;
      const nivel = p === null ? "" : p >= 70 ? " cl-alta" : p >= 40 ? " cl-media" : "";
      return `<div class="cl-dia${nivel}" role="cell" data-tip="${esc(t("cl.dia.tip", { d: fmtDia(d.fecha), w: wmo(d.code), p: p === null ? "–" : p, mm: mm === null ? "–" : fmt(mm), h: d.horas === null ? "–" : fmt(d.horas, 0), v: d.viento === null ? "–" : fmt(d.viento, 0) }))}">
        <span class="cl-d">${esc(fmtDia(d.fecha))}</span>
        <span class="cl-ico" aria-hidden="true">${iconoWmo(d.code)}</span>
        <span class="cl-w">${esc(wmo(d.code))}</span>
        <span class="cl-p"><span class="cl-pbar"><i style="width:${p === null ? 0 : p}%"></i></span><b>${p === null ? "–" : p + " %"}</b></span>
        <span class="cl-mm">${mm === null ? "–" : fmt(mm) + " mm"}</span>
      </div>`;
    }).join("");
    const conProb = dias.filter((d) => d.prob !== null);
    const total = dias.reduce((a, d) => a + (d.lluvia || 0), 0);
    let txt = t("cl.semana", { mm: fmt(total), n: dias.filter((d) => (d.lluvia || 0) >= 1).length });
    if (conProb.length) {
      const mejor = conProb.slice().sort((a, b) => a.prob - b.prob || (a.lluvia || 0) - (b.lluvia || 0))[0];
      txt += " " + t("cl.mejor", { d: fmtDia(mejor.fecha), p: Math.round(mejor.prob) });
    }
    $("cl-resumen").textContent = txt;
  }
  const roClima = new ResizeObserver(() => renderClima());
  roClima.observe($("cl-pron"));
  roClima.observe($("cl-med"));

  // ---------- Eventos ----------
  const tip = $("tip");
  document.addEventListener("mousemove", (ev) => {
    const el = ev.target.closest && ev.target.closest("[data-tip]");
    if (!el) { tip.hidden = true; return; }
    tip.textContent = el.getAttribute("data-tip");
    tip.hidden = false;
    tip.style.left = `${Math.min(ev.clientX + 14, window.innerWidth - tip.offsetWidth - 8)}px`;
    tip.style.top = `${ev.clientY + 14}px`;
  });
  document.addEventListener("click", (ev) => {
    if (ev.target.closest && ev.target.closest("[data-ejemplo]")) { pronosticoEjemplo(); return; }
    if (ev.target.closest && ev.target.closest("[data-demo-sim]")) { cargar(RUTA_DEMO, "demo"); return; }
    const c = ev.target.closest && ev.target.closest("[data-codigo]");
    if (c) abrirFicha(c.getAttribute("data-codigo"));
  });
  $("ficha-cerrar").addEventListener("click", () => $("ficha").close());
  $("ficha").addEventListener("click", (ev) => { if (ev.target === $("ficha")) $("ficha").close(); });
  ["q", "f-especie", "f-estado", "f-orden"].forEach((id) => $(id).addEventListener(id === "q" ? "input" : "change", renderCatalogo));
  $("sel-var").addEventListener("change", renderComparacion);
  $("sim-esp").addEventListener("change", renderSimilitud);
  $("sim-umbral").addEventListener("input", renderSimilitud);
  $("btn-demo").addEventListener("click", () => (modo === "demo" ? cargar(RUTA_REAL, "real") : cargar(RUTA_DEMO, "demo")));
  $("sel-lang").addEventListener("change", (ev) => {
    lang = ev.target.value;
    try { localStorage.setItem("andeanid-lang", lang); } catch (e) { /* sin almacenamiento */ }
    aplicarIdioma();
  });
  $("file-csv").addEventListener("change", (ev) => {
    const archivo = ev.target.files && ev.target.files[0];
    if (!archivo) return;
    const lector = new FileReader();
    if (/\.xlsx$/i.test(archivo.name)) {
      lector.onload = async () => {
        try {
          await cargarXLSX();
          const res = procesarRegistro(lector.result);
          if (modo !== "real") { await cargar(RUTA_REAL, "real"); }
          videosExcel = (res.videos || []).map(videoDeExcel); renderGaleria();
          aplicarRegistro(res); modo = "archivo"; avisoClave = "av.excel"; aviso(); render();
        } catch (e) { avisoClave = "av.excel.error"; aviso(); }
      };
      lector.readAsArrayBuffer(archivo);
    } else {
      lector.onload = () => {
        const datos = parseCSV(String(lector.result));
        if (!datos.length || !("codigo_criba" in datos[0])) { avisoClave = "av.sincod"; aviso(); return; }
        filas = datos; modo = "archivo"; avisoClave = null; aviso(); render();
      };
      lector.readAsText(archivo, "utf-8");
    }
    ev.target.value = "";
  });

  $("file-clima").addEventListener("change", (ev) => {
    const archivo = ev.target.files && ev.target.files[0];
    if (!archivo) return;
    const lector = new FileReader();
    lector.onload = () => { medidos = parseClima(String(lector.result)); medArchivo = true; renderClima(); };
    lector.readAsText(archivo, "utf-8");
    ev.target.value = "";
  });

  // ---------- App instalable (PWA) ----------
  let promptInstalar = null;
  window.addEventListener("beforeinstallprompt", (ev) => {
    ev.preventDefault();
    promptInstalar = ev;
    $("btn-instalar").hidden = false;
  });
  $("btn-instalar").addEventListener("click", async () => {
    if (!promptInstalar) return;
    promptInstalar.prompt();
    try { await promptInstalar.userChoice; } catch (e) { /* cancelado */ }
    promptInstalar = null;
    $("btn-instalar").hidden = true;
  });
  window.addEventListener("appinstalled", () => { $("btn-instalar").hidden = true; });
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    try { navigator.serviceWorker.register("sw.js").catch(() => {}); } catch (e) { /* no disponible aquí */ }
  }

  // ---------- Fotos y videos: bitácora desde la carpeta fotos/ del repositorio ----------
  const REPO = (() => {
    const h = location.hostname;
    const repo = location.pathname.split("/").filter(Boolean)[0];
    if (/\.github\.io$/i.test(h) && repo) return { dueno: h.split(".")[0], repo, enPages: true };
    return { dueno: "jwilliansU", repo: "andeanbio", enPages: false };
  })();
  const RAMA = "main", CARPETA_FOTOS = "fotos/";
  const ETAPAS = ["siembra", "emergencia", "crecimiento", "floracion", "tuberizacion", "madurez", "cosecha", "tuberculos", "sanidad", "clima", "campo", "otro"];
  const EXT_IMG = /\.(jpe?g|png|webp|gif)$/i, EXT_VID = /\.(mp4|webm|mov|m4v)$/i;
  const NOMBRE_RE = /^(CRIBA-[MUPO]\d{2}|GENERAL)_(\d{4}-\d{2}-\d{2})_([a-z]+)(?:_(\d+))?\.[a-z0-9]+$/i;
  const LIMITE_GITHUB = 25 * 1024 * 1024, LADO_FOTO = 1600;
  let medios = null, videosExcel = [], galEstado = "inicial";
  let visorLista = [], visorPos = 0;
  const etq = (k) => t("gal.et." + k);
  const rutaURL = (ruta) => ruta.split("/").map(encodeURIComponent).join("/");
  const recientes = {};
  const urlMedio = (ruta) => (recientes[ruta] ? `https://raw.githubusercontent.com/${REPO.dueno}/${REPO.repo}/${RAMA}/${rutaURL(ruta)}?v=${recientes[ruta]}`
    : REPO.enPages ? rutaURL(ruta) : `https://raw.githubusercontent.com/${REPO.dueno}/${REPO.repo}/${RAMA}/${rutaURL(ruta)}`);
  const fechaISO = (ms) => new Date(ms).toISOString().slice(0, 10);
  const hoyLima = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date());
  function ddsDe(fecha) {
    if (!fecha) return null;
    const [y, m, d] = fecha.split("-").map(Number), [ys, ms, ds] = SIEMBRA_DEFECTO.split("-").map(Number);
    return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ys, ms - 1, ds)) / 86400000);
  }
  const fechaLarga = (fecha) => new Intl.DateTimeFormat(lang === "es" ? "es-PE" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(fecha + "T00:00:00Z"));

  function medioDeRuta(ruta, tam) {
    const base = ruta.split("/").pop();
    const tipo = EXT_IMG.test(base) ? "foto" : EXT_VID.test(base) ? "video" : null;
    if (!tipo) return null;
    const m = NOMBRE_RE.exec(base);
    const et = m ? sinTilde(m[3]) : "otro";
    return { tipo, ruta, src: urlMedio(ruta), nombre: base, tam, codigo: m ? m[1].toUpperCase() : null, fecha: m ? m[2] : null, etapa: ETAPAS.includes(et) ? et : "otro", n: m && m[4] ? +m[4] : 0 };
  }
  function videoDeExcel(v) {
    const yt = /(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/.exec(v.enlace);
    return { tipo: yt ? "youtube" : "enlace", yt: yt ? yt[1] : null, src: yt ? `https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg` : null, enlace: v.enlace, nombre: v.desc || v.enlace, desc: v.desc, codigo: v.codigo, fecha: v.fecha, etapa: v.etapa, n: 0 };
  }
  function todosMedios() {
    return [...(medios || []), ...videosExcel].sort((a, b) =>
      (b.fecha || "").localeCompare(a.fecha || "") || String(a.codigo || "~").localeCompare(String(b.codigo || "~")) || a.n - b.n || a.nombre.localeCompare(b.nombre));
  }

  async function cargarGaleria(forzar) {
    if (galEstado === "cargando") return;
    const CLAVE = "andeanbio-fotos";
    let lista = null;
    if (!forzar) { try { const c = JSON.parse(sessionStorage.getItem(CLAVE) || "null"); if (c && Date.now() - c.t < 10 * 60 * 1000) lista = c.l; } catch (e) { /* sin caché */ } }
    if (!lista) {
      galEstado = "cargando"; renderGaleria();
      try {
        const r = await fetch(`https://api.github.com/repos/${REPO.dueno}/${REPO.repo}/git/trees/${RAMA}?recursive=1`, { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" });
        if (!r.ok) throw new Error("HTTP " + r.status);
        const j = await r.json();
        lista = (j.tree || []).filter((x) => x.type === "blob" && x.path.startsWith(CARPETA_FOTOS)).map((x) => [x.path, x.size]);
        try { sessionStorage.setItem(CLAVE, JSON.stringify({ t: Date.now(), l: lista })); } catch (e) { /* sin caché */ }
      } catch (e) {
        galEstado = "error"; if (!medios) medios = [];
        renderGaleria(); refrescarFichaFotos(); return;
      }
    }
    medios = lista.map(([p, s]) => medioDeRuta(p, s)).filter(Boolean);
    galEstado = "ok";
    renderGaleria(); refrescarFichaFotos(); renderPreparar();
  }

  function llenarFiltrosGaleria() {
    const vE = $("gal-esp").value, vN = $("gal-ent").value, vT = $("gal-etapa").value;
    $("gal-esp").innerHTML = `<option value="">${esc(t("gal.todas.esp"))}</option>` + ESPECIES.map((e) => `<option value="${e.letra}">${esc(tEsp(e.nombre))}</option>`).join("") + `<option value="G">${esc(t("gal.general"))}</option>`;
    $("gal-esp").value = vE;
    const cods = Object.keys(POSICION).filter((c) => !$("gal-esp").value || $("gal-esp").value === c[6]).sort();
    $("gal-ent").innerHTML = `<option value="">${esc(t("gal.todas.ent"))}</option>` + cods.map((c) => `<option>${c}</option>`).join("");
    $("gal-ent").value = cods.includes(vN) ? vN : "";
    $("gal-ent").disabled = $("gal-esp").value === "G";
    $("gal-etapa").innerHTML = `<option value="">${esc(t("gal.todas.etapa"))}</option>` + ETAPAS.map((k) => `<option value="${k}">${esc(etq(k))}</option>`).join("");
    $("gal-etapa").value = vT;
  }
  function miniatura(m, i, grupo) {
    const cod = m.codigo === "GENERAL" ? t("gal.general.c") : m.codigo || t("gal.sinclas");
    const color = m.codigo && m.codigo !== "GENERAL" ? esp(ESPECIES.find((e) => e.letra === m.codigo[6]).nombre).band : "#9fd0a5";
    const img = m.tipo === "foto" ? `<img src="${esc(m.src)}" alt="" loading="lazy" decoding="async">`
      : m.tipo === "youtube" ? `<img src="${esc(m.src)}" alt="" loading="lazy">`
      : m.tipo === "video" ? `<video src="${esc(m.src)}#t=0.5" preload="metadata" muted playsinline></video>` : `<span class="gal-link">↗</span>`;
    const play = m.tipo === "foto" ? "" : `<span class="gal-play" aria-hidden="true">▶</span>`;
    return `<button type="button" class="gal-item" data-grupo="${grupo}" data-i="${i}" aria-label="${esc(t("gal.ver", { c: cod, e: etq(m.etapa) }))}">
      <span class="gal-img">${img}${play}</span>
      <span class="gal-pie">${grupo === "ficha"
        ? `<strong>${esc(etq(m.etapa))}</strong> <span>${ddsDe(m.fecha) !== null ? esc(t("gal.dds.c", { d: ddsDe(m.fecha) })) : ""}</span>`
        : `<span class="sw" style="background:${color}"></span><strong>${esc(cod)}</strong> <span>${esc(etq(m.etapa))}</span>`}</span></button>`;
  }
  let galGrupos = {};
  function renderGaleria() {
    if (!$("gal-lista")) return;
    llenarFiltrosGaleria();
    const fE = $("gal-esp").value, fN = $("gal-ent").value, fT = $("gal-etapa").value;
    const todos = todosMedios();
    const lista = todos.filter((m) => (!fE || (fE === "G" ? m.codigo === "GENERAL" : m.codigo && m.codigo[6] === fE)) && (!fN || m.codigo === fN) && (!fT || m.etapa === fT));
    const nf = todos.filter((m) => m.tipo === "foto").length, nv = todos.length - nf;
    $("gal-estado").textContent = galEstado === "cargando" ? t("gal.cargando") : galEstado === "error" ? t("gal.error") : todos.length ? t("gal.cuenta", { f: nf, v: nv }) : "";
    if (!lista.length) {
      $("gal-lista").innerHTML = galEstado === "cargando" ? "" : `<p class="vacio">${esc(todos.length ? t("gal.vacio.filtro") : t(investigador ? "gal.vacio" : "gal.vacio.pub"))}</p>`;
      galGrupos = {}; return;
    }
    const porFecha = new Map();
    lista.forEach((m) => { const k = m.fecha || ""; if (!porFecha.has(k)) porFecha.set(k, []); porFecha.get(k).push(m); });
    galGrupos = { todo: lista };
    let idx = 0, html = "";
    porFecha.forEach((ms, f) => {
      const d = ddsDe(f);
      html += `<div class="gal-dia"><h3>${esc(f ? fechaLarga(f) : t("gal.sinfecha"))}${d !== null ? ` <span class="sub">· ${esc(t("gal.dds", { d }))}</span>` : ""}</h3><div class="gal-grid">`;
      ms.forEach((m) => { html += miniatura(m, idx++, "todo"); });
      html += `</div></div>`;
    });
    $("gal-lista").innerHTML = html;
  }

  // Fotos dentro de la ficha de cada entrada
  function fotosDeFicha(codigo) {
    const lista = todosMedios().filter((m) => m.codigo === codigo).reverse();
    galGrupos.ficha = lista;
    const cuerpo = medios === null ? `<p class="pend">${esc(t("fi.cargando"))}</p>`
      : lista.length ? `<div class="gal-grid gal-grid-mini">${lista.map((m, i) => miniatura(m, i, "ficha")).join("")}</div>`
      : `<p class="pend">${esc(t("fi.sinfotos"))}${investigador ? ` <a href="#subir-fotos">${esc(t("fi.comosubir"))}</a>` : ""}</p>`;
    return `<h3>${esc(t("fi.fotos"))}</h3>${cuerpo}`;
  }
  function refrescarFichaFotos() {
    const caja = $("ficha-fotos");
    if (caja && $("ficha").open) caja.innerHTML = fotosDeFicha($("ficha-titulo").textContent);
  }

  // Visor
  function abrirVisor(lista, i) {
    visorLista = lista; visorPos = i; pintarVisor();
    const dlg = $("visor");
    if (!dlg.open) { if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", ""); }
  }
  function pintarVisor() {
    const m = visorLista[visorPos]; if (!m) return;
    const cod = m.codigo === "GENERAL" ? t("gal.general") : m.codigo || t("gal.sinclas");
    $("visor-titulo").textContent = `${cod} · ${etq(m.etapa)}`;
    const d = ddsDe(m.fecha), e = m.codigo && m.codigo !== "GENERAL" ? ESPECIES.find((x) => x.letra === m.codigo[6]) : null;
    $("visor-meta").textContent = [e ? tEsp(e.nombre) : null, m.fecha ? fechaLarga(m.fecha) : null, d !== null ? t("gal.dds", { d }) : null].filter(Boolean).join(" · ");
    let h = "";
    if (m.tipo === "foto") h = `<img src="${esc(m.src)}" alt="${esc(`${cod}, ${etq(m.etapa)}`)}">`;
    else if (m.tipo === "video") h = `<video src="${esc(m.src)}" controls playsinline preload="metadata"></video>`;
    else if (m.tipo === "youtube") h = `<iframe src="https://www.youtube-nocookie.com/embed/${esc(m.yt)}" title="${esc(m.desc || cod)}" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe>`;
    h += m.tipo === "foto" ? "" : `<p class="sub visor-desc">${m.desc ? esc(m.desc) + " · " : ""}<a href="${esc(m.enlace || m.src)}" target="_blank" rel="noopener">${esc(t("gal.abrir"))}</a></p>`;
    $("visor-medio").innerHTML = h;
    $("visor-pos").textContent = t("gal.pos", { i: visorPos + 1, n: visorLista.length });
    $("visor-acc").hidden = !(investigador && m.ruta); $("va-form").hidden = true; $("va-estado").textContent = "";
    $("visor-ant").disabled = visorPos === 0; $("visor-sig").disabled = visorPos >= visorLista.length - 1;
  }
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest && ev.target.closest(".gal-item");
    if (b) abrirVisor(galGrupos[b.dataset.grupo] || [], +b.dataset.i);
  });
  $("visor-ant").addEventListener("click", () => { if (visorPos > 0) { visorPos--; pintarVisor(); } });
  $("visor-sig").addEventListener("click", () => { if (visorPos < visorLista.length - 1) { visorPos++; pintarVisor(); } });
  $("visor-cerrar").addEventListener("click", () => $("visor").close());
  $("visor").addEventListener("click", (ev) => { if (ev.target === $("visor")) $("visor").close(); });
  $("visor").addEventListener("close", () => { $("visor-medio").innerHTML = ""; });
  $("visor").addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowLeft") $("visor-ant").click();
    if (ev.key === "ArrowRight") $("visor-sig").click();
  });
  ["gal-esp", "gal-ent", "gal-etapa"].forEach((id) => $(id).addEventListener("change", renderGaleria));
  $("gal-recargar").addEventListener("click", () => cargarGaleria(true));

  // ---------- Preparar fotos: achicar, leer el QR y renombrar ----------
  let gpItems = [], gpSec = 0, gpOcupado = false;
  function llenarSelectsPreparar() {
    const vT = $("gp-etapa").value || "emergencia", vC = $("gp-cod").value;
    $("gp-etapa").innerHTML = ETAPAS.map((k) => `<option value="${k}">${esc(etq(k))}</option>`).join("");
    $("gp-etapa").value = vT;
    $("gp-cod").innerHTML = opcionesCodigo(true);
    $("gp-cod").value = vC;
    if (!$("gp-fecha").value) $("gp-fecha").value = hoyLima();
  }
  function opcionesCodigo(conVacio) {
    return (conVacio ? `<option value="">${esc(t("gp.cod.no"))}</option>` : "") + `<option value="GENERAL">${esc(t("gal.general"))}</option>` +
      ESPECIES.map((e) => `<optgroup label="${esc(tEsp(e.nombre))}">${Object.keys(POSICION).filter((c) => c[6] === e.letra).sort().map((c) => `<option>${c}</option>`).join("")}</optgroup>`).join("");
  }
  function nombresFinales() {
    const usados = {};
    (medios || []).forEach((m) => { if (m.codigo && m.fecha) { const k = `${m.codigo}_${m.fecha}_${m.etapa}`; usados[k] = Math.max(usados[k] || 0, m.n); } });
    const fecha = $("gp-fecha").value || hoyLima();
    gpItems.forEach((it) => {
      it.final = null;
      if (!it.incluir || !it.codigo || it.error) return;
      const k = `${it.codigo}_${fecha}_${it.etapa}`;
      usados[k] = (usados[k] || 0) + 1;
      const ext = it.tipo === "foto" ? "jpg" : (it.file.name.split(".").pop() || "mp4").toLowerCase();
      it.final = `${k}_${String(usados[k]).padStart(2, "0")}.${ext}`;
    });
  }
  const mb = (b) => fmt(Math.round((b / 1048576) * 10) / 10);
  function renderPreparar() {
    if (!$("gp-lista")) return;
    llenarSelectsPreparar();
    $("gp-limpiar").hidden = !gpItems.length;
    if (!gpItems.length) { $("gp-lista").innerHTML = ""; $("gp-descargar").disabled = $("gp-subir").disabled = true; if (!gpOcupado) $("gp-estado").textContent = t("gp.vacio"); return; }
    nombresFinales();
    $("gp-lista").innerHTML = gpItems.map((it, i) => {
      const nota = it.error ? `<span class="gp-nota gp-mal">${esc(t(it.error))}</span>`
        : it.origen === "qr" ? `<span class="gp-nota gp-bien">${esc(t("gp.qr.si"))}</span>`
        : it.origen === "hereda" ? `<span class="gp-nota">${esc(t("gp.qr.hereda"))}</span>` : "";
      const vista = it.tipo === "foto" ? `<img src="${it.url}" alt="" loading="lazy">` : `<span class="gp-vid" aria-hidden="true">▶</span>`;
      return `<div class="gp-fila${it.incluir && !it.error ? "" : " gp-off"}" data-i="${i}">
        <label class="gp-inc"><input type="checkbox" data-campo="incluir"${it.incluir && !it.error ? " checked" : ""}${it.error ? " disabled" : ""}><span class="sr">${esc(t("gp.incluir"))}</span></label>
        <span class="gp-mini">${vista}</span>
        <span class="gp-info"><span class="gp-orig">${esc(it.file.name)} · ${mb(it.file.size)} MB</span>
          <span class="gp-sel"><select data-campo="codigo" aria-label="${esc(t("gp.cod"))}">${opcionesCodigo(true)}</select>
          <select data-campo="etapa" aria-label="${esc(t("gp.etapa"))}">${ETAPAS.map((k) => `<option value="${k}">${esc(etq(k))}</option>`).join("")}</select></span>
          ${nota}
          <span class="gp-final">${it.final ? `${esc(t("gp.nombre"))} <code>${esc(it.final)}</code>` : ""}</span></span></div>`;
    }).join("");
    $("gp-lista").querySelectorAll(".gp-fila").forEach((el) => {
      const it = gpItems[+el.dataset.i];
      el.querySelector('[data-campo="codigo"]').value = it.codigo || "";
      el.querySelector('[data-campo="etapa"]').value = it.etapa;
    });
    const listos = gpItems.filter((it) => it.final).length, faltan = gpItems.filter((it) => it.incluir && !it.error && !it.codigo).length;
    $("gp-descargar").disabled = $("gp-subir").disabled = gpOcupado || !listos;
    if (!gpOcupado) $("gp-estado").textContent = [t("gp.listo", { n: listos }), faltan ? t("gp.faltan", { n: faltan }) : "", gpSec ? t("gp.fechafoto") : ""].filter(Boolean).join(" ");
  }
  $("gp-lista").addEventListener("change", (ev) => {
    const fila = ev.target.closest(".gp-fila"); if (!fila) return;
    const it = gpItems[+fila.dataset.i], c = ev.target.dataset.campo;
    if (c === "incluir") it.incluir = ev.target.checked;
    if (c === "codigo") { it.codigo = ev.target.value || null; it.origen = "mano"; }
    if (c === "etapa") { it.etapa = ev.target.value; it.etapaMano = true; }
    renderPreparar();
  });
  $("gp-cod").addEventListener("change", () => { gpItems.forEach((it) => { if (!it.origen || it.origen === "lote") { it.codigo = $("gp-cod").value || null; it.origen = it.codigo ? "lote" : null; } }); renderPreparar(); });
  $("gp-etapa").addEventListener("change", () => { gpItems.forEach((it) => { if (!it.etapaMano) it.etapa = $("gp-etapa").value; }); renderPreparar(); });
  $("gp-fecha").addEventListener("change", () => { gpSec = 0; renderPreparar(); });
  $("gp-limpiar").addEventListener("click", () => { gpItems.forEach((it) => it.url && URL.revokeObjectURL(it.url)); gpItems = []; gpSec = 0; renderPreparar(); });

  async function abrirImagen(file) {
    try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch (e) { /* probar con <img> */ }
    return new Promise((ok, mal) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { ok(im); setTimeout(() => URL.revokeObjectURL(u), 1000); }; im.onerror = mal; im.src = u; });
  }
  function lienzo(img, lado) {
    const w = img.width || img.naturalWidth, h = img.height || img.naturalHeight, k = Math.min(1, lado / Math.max(w, h));
    const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  let lectorQR = null;
  async function obtenerLectorQR() {
    if (lectorQR) return lectorQR;
    if ("BarcodeDetector" in window) {
      try {
        const fm = await window.BarcodeDetector.getSupportedFormats();
        if (fm.includes("qr_code")) { const det = new window.BarcodeDetector({ formats: ["qr_code"] }); lectorQR = async (img) => (await det.detect(lienzo(img, 2000))).map((x) => x.rawValue); return lectorQR; }
      } catch (e) { /* usar jsQR */ }
    }
    if (!window.jsQR) await new Promise((ok, mal) => { const s = document.createElement("script"); s.src = "jsQR.js"; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
    lectorQR = async (img) => {
      for (const lado of [1000, 1800]) {
        const c = lienzo(img, lado), d = c.getContext("2d").getImageData(0, 0, c.width, c.height);
        const r = window.jsQR(d.data, c.width, c.height, { inversionAttempts: "attemptBoth" });
        if (r && r.data) return [r.data];
        await new Promise((ok) => setTimeout(ok, 0));
      }
      return [];
    };
    return lectorQR;
  }
  $("gp-file").addEventListener("change", async (ev) => {
    const nuevos = [...(ev.target.files || [])].filter((f) => /^image\//.test(f.type) || /^video\//.test(f.type) || EXT_IMG.test(f.name) || EXT_VID.test(f.name) || /\.hei[cf]$/i.test(f.name));
    ev.target.value = "";
    if (!nuevos.length) return;
    nuevos.sort((a, b) => a.lastModified - b.lastModified || a.name.localeCompare(b.name));
    const items = nuevos.map((f) => {
      const tipo = /^video\//.test(f.type) || EXT_VID.test(f.name) ? "video" : "foto";
      const codigo = $("gp-cod").value || null;
      return { file: f, tipo, url: tipo === "foto" ? URL.createObjectURL(f) : null, codigo, origen: codigo ? "lote" : null, etapa: $("gp-etapa").value || "emergencia", incluir: true,
        error: tipo === "video" && f.size > LIMITE_GITHUB ? "gp.grande" : null };
    });
    gpItems = gpItems.concat(items);
    // Si todas las fotos son del mismo día, usar esa fecha
    const dias = new Set(nuevos.map((f) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date(f.lastModified))));
    if (dias.size === 1) { const d = [...dias][0]; if (d <= hoyLima() && d >= SIEMBRA_DEFECTO) { $("gp-fecha").value = d; gpSec = 1; } }
    gpOcupado = true; renderPreparar();
    // Leer QR: el código pasa a las fotos siguientes hasta la próxima etiqueta
    if ($("gp-qr").checked) {
      let lector = null;
      try { lector = await obtenerLectorQR(); } catch (e) { $("gp-estado").textContent = t("gp.qr.sin"); }
      let ultimo = null;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.tipo !== "foto" || it.error) continue;
        $("gp-estado").textContent = t("gp.leyendo", { i: i + 1, n: items.length });
        let cod = null;
        try {
          const img = await abrirImagen(it.file);
          if (lector) { const vals = await lector(img); for (const v of vals) { const m = /CRIBA-[MUPO]\d{2}/i.exec(v || ""); if (m) { cod = m[0].toUpperCase(); break; } } }
          if (img.close) img.close();
        } catch (e) { it.error = "gp.noimg"; continue; }
        if (cod) { it.codigo = cod; it.origen = "qr"; ultimo = cod; }
        else if (ultimo && it.origen !== "mano") { it.codigo = ultimo; it.origen = "hereda"; }
      }
    } else {
      for (const it of items) { if (it.tipo === "foto") { try { const img = await abrirImagen(it.file); if (img.close) img.close(); } catch (e) { it.error = "gp.noimg"; } } }
    }
    gpOcupado = false; renderPreparar();
  });
  async function prepararArchivos() {
    nombresFinales();
    const lista = gpItems.filter((it) => it.final), out = [];
    let antes = 0, despues = 0;
    for (let i = 0; i < lista.length; i++) {
      const it = lista[i];
      $("gp-estado").textContent = t("gp.preparando", { i: i + 1, n: lista.length });
      let blob = it.file;
      if (it.tipo === "foto") {
        try { const img = await abrirImagen(it.file); const c = lienzo(img, LADO_FOTO); if (img.close) img.close(); blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82)); } catch (e) { it.error = "gp.noimg"; continue; }
      }
      antes += it.file.size; despues += blob.size;
      out.push({ ruta: CARPETA_FOTOS + it.final, nombre: it.final, blob });
    }
    return { archivos: out, antes, despues };
  }
  $("gp-descargar").addEventListener("click", async () => {
    if (!gpItems.some((it) => it.final)) return;
    gpOcupado = true; $("gp-descargar").disabled = $("gp-subir").disabled = true;
    const { archivos, antes, despues } = await prepararArchivos();
    for (const f of archivos) {
      const a = document.createElement("a"), u = URL.createObjectURL(f.blob);
      a.href = u; a.download = f.nombre; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 20000);
      await new Promise((ok) => setTimeout(ok, 350));
    }
    gpOcupado = false; renderPreparar();
    $("gp-estado").textContent = t("gp.hecho", { n: archivos.length, mb: mb(despues), mb0: mb(antes) });
  });
  $("gp-subir").addEventListener("click", async () => {
    if (!gpItems.some((it) => it.final)) return;
    if (!ghToken()) { $("gp-estado").innerHTML = t("gh.falta"); return; }
    gpOcupado = true; $("gp-descargar").disabled = $("gp-subir").disabled = true;
    try {
      const { archivos } = await prepararArchivos();
      await ghPublicar(archivos, `Fotos de campo (${archivos.length})`, (i, n) => { $("gp-estado").textContent = t("gh.subiendo", { i, n }); });
      archivos.forEach((f) => { recientes[f.ruta] = Date.now(); if (medios) medios.push(medioDeRuta(f.ruta, f.blob.size)); });
      guardarCacheMedios(); renderGaleria();
      gpItems.forEach((it) => it.url && URL.revokeObjectURL(it.url)); gpItems = []; gpSec = 0;
      gpOcupado = false; renderPreparar();
      $("gp-estado").textContent = t("gh.listo.fotos", { n: archivos.length });

    } catch (e) { gpOcupado = false; renderPreparar(); $("gp-estado").textContent = t("gh.error", { m: e.message }); }
  });

  // ---------- Registrar visita desde el celular (se guarda en el dispositivo y se exporta al Excel) ----------
  const RG_CLAVE = "andeanbio-registro-v1";
  const RG_TIPOS = [
    { k: "emergencia", hoja: "Emergencia", forma: "conteo" },
    { k: "floracion", hoja: "Floración", forma: "conteo" },
    { k: "madurez", hoja: "Madurez", forma: "conteo" },
    { k: "tuberizacion", hoja: "Tuberización", forma: "marca" },
    { k: "altura", hoja: "Altura", forma: "altura" },
    { k: "cosecha", hoja: "Cosecha", forma: "cosecha" },
    { k: "morfologia", hoja: "Morfología", forma: "morfo" },
  ];
  const MORFO = ["habito_planta", "color_flor_rhs", "forma_tuberculo", "color_piel_rhs", "color_pulpa_rhs", "observaciones"];
  const CODIGOS = Object.keys(POSICION);
  let rg = { visitas: {}, exportado: {} }, rgBase = null, rgBaseNombre = "", previo = {};
  try { const g = JSON.parse(localStorage.getItem(RG_CLAVE) || "null"); if (g && g.visitas) rg = g; } catch (e) { /* sin almacenamiento */ }
  const rgGuardar = () => { try { localStorage.setItem(RG_CLAVE, JSON.stringify(rg)); } catch (e) { $("rg-estado").textContent = t("rg.nosave"); } };
  const rgTipo = () => RG_TIPOS.find((x) => x.k === $("rg-tipo").value) || RG_TIPOS[0];
  const rgClave = () => `${rgTipo().k}|${$("rg-fecha").value || hoyLima()}`;
  const rgDatos = (crear) => { const k = rgClave(); if (!rg.visitas[k] && crear) rg.visitas[k] = {}; return rg.visitas[k] || {}; };
  const tieneValor = (v) => v !== undefined && v !== null && !(Array.isArray(v) && v.every((x) => x === null || x === "")) &&
    !(typeof v === "object" && !Array.isArray(v) && Object.values(v).every((x) => x === null || x === ""));
  const fechaCorta = (f) => new Intl.DateTimeFormat(lang === "es" ? "es-PE" : "en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(f + "T00:00:00Z"));

  function renderRegistro() {
    if (!$("rg-lista")) return;
    const vT = $("rg-tipo").value || "emergencia", vE = $("rg-esp").value;
    $("rg-tipo").innerHTML = RG_TIPOS.map((x) => `<option value="${x.k}">${esc(t("rg.t." + x.k))}</option>`).join("");
    $("rg-tipo").value = vT;
    $("rg-esp").innerHTML = `<option value="">${esc(t("gal.todas.esp"))}</option>` + ESPECIES.map((e) => `<option value="${e.letra}">${esc(tEsp(e.nombre))}</option>`).join("");
    $("rg-esp").value = vE;
    if (!$("rg-fecha").value) $("rg-fecha").value = hoyLima();
    const tipo = rgTipo(), datos = rgDatos(false), soloPend = $("rg-pend").checked;
    $("rg-ayuda").innerHTML = t("rg.ayuda." + (tipo.forma === "conteo" ? tipo.k : tipo.forma));
    let html = "", sectorAnt = 0;
    CODIGOS.forEach((cod) => {
      if (vE && cod[6] !== vE) return;
      const v = datos[cod];
      if (soloPend && tieneValor(v)) return;
      const u = POSICION[cod], e = ESPECIES.find((x) => x.letra === cod[6]);
      if (u.sector !== sectorAnt) { html += `<h3 class="rg-sector">${esc(t("rg.sector", { s: u.sector }))}</h3>`; sectorAnt = u.sector; }
      const p = (previo[tipo.k] || {})[cod];
      const prev = p ? `<span class="rg-prev">${esc(t("rg.prev", { v: p[1], f: fechaCorta(p[0]) }))}</span>` : "";
      let campo = "";
      if (tipo.forma === "conteo") {
        campo = `<span class="rg-conteo" role="group" aria-label="${esc(t("rg.plantas", { c: cod }))}">` +
          [0, 1, 2, 3, 4, 5].map((n) => `<button type="button" data-n="${n}" aria-pressed="${v === n}">${n}</button>`).join("") + `</span>`;
      } else if (tipo.forma === "marca") {
        campo = `<label class="gp-check rg-marca"><input type="checkbox" data-campo="marca"${v ? " checked" : ""}> <span>${esc(t("rg.tub.si"))}</span></label>`;
      } else if (tipo.forma === "altura") {
        const a = Array.isArray(v) ? v : [];
        campo = `<span class="rg-nums">` + [0, 1, 2, 3, 4].map((i) => `<input type="number" inputmode="decimal" min="0" max="300" step="0.5" data-i="${i}" value="${a[i] ?? ""}" placeholder="P${i + 1}" aria-label="${esc(t("rg.alt.pl", { n: i + 1, c: cod }))}">`).join("") + `</span>`;
      } else if (tipo.forma === "cosecha") {
        const c = v || {};
        campo = `<span class="rg-nums rg-cos">` + [["pl", "rg.cos.pl", 1], ["nt", "rg.cos.nt", 1], ["pe", "rg.cos.pe", 1]].map(([k, l, st]) =>
          `<label><span>${esc(t(l))}</span><input type="number" inputmode="decimal" min="0" step="${st}" data-k="${k}" value="${c[k] ?? ""}"></label>`).join("") + `</span>`;
      } else {
        const m = Array.isArray(v) ? v : [];
        campo = `<span class="rg-morfo">` + MORFO.map((k, i) => `<label><span>${esc(t("v." + k))}</span><input type="text" data-i="${i}" value="${esc(m[i] ?? "")}"></label>`).join("") + `</span>`;
      }
      html += `<div class="rg-fila${tieneValor(v) ? " rg-ok" : ""}" data-cod="${cod}" style="--esp:${e.band}">
        <span class="rg-id"><strong>${esc(cod.slice(6))}</strong><small>${esc(t("rg.pos", { f: u.fila, c: u.columna }))}</small>${prev}</span>${campo}</div>`;
    });
    $("rg-lista").innerHTML = html || `<p class="vacio">${esc(t("rg.todo"))}</p>`;
    renderProgresoRg();
    renderResumenRg();
  }
  function renderProgresoRg() {
    const datos = rgDatos(false), n = CODIGOS.filter((c) => tieneValor(datos[c])).length;
    $("rg-prog").textContent = t("rg.prog", { n, t: CODIGOS.length });
  }
  function renderResumenRg() {
    const ks = Object.keys(rg.visitas).filter((k) => Object.values(rg.visitas[k]).some(tieneValor)).sort().reverse();
    $("rg-resumen").innerHTML = ks.length ? `<ul class="lista">${ks.map((k) => {
      const [tp, f] = k.split("|"), n = Object.values(rg.visitas[k]).filter(tieneValor).length;
      return `<li><strong>${esc(t("rg.t." + tp))}</strong> · ${esc(fechaLarga(f))} · ${esc(t(n === 1 ? "rg.n1" : "rg.n", { n }))}${rg.exportado[k] ? ` <span class="tag">${esc(t("rg.exp"))}</span>` : ""} <button type="button" class="enlace-btn rg-quitar" data-k="${esc(k)}">${esc(t("rg.quitar"))}</button></li>`;
    }).join("")}</ul>` : `<p class="pend">${esc(t("rg.nada"))}</p>`;
    $("rg-excel").disabled = $("rg-publicar").disabled = !ks.length;
  }
  function rgCambio(fila, valor) {
    const d = rgDatos(true), cod = fila.dataset.cod;
    if (tieneValor(valor)) d[cod] = valor; else delete d[cod];
    delete rg.exportado[rgClave()];
    rgGuardar();
    fila.classList.toggle("rg-ok", tieneValor(valor));
    renderProgresoRg(); renderResumenRg();
  }
  $("rg-lista").addEventListener("click", (ev) => {
    const b = ev.target.closest(".rg-conteo button"); if (!b) return;
    const fila = b.closest(".rg-fila"), n = +b.dataset.n, ya = b.getAttribute("aria-pressed") === "true";
    fila.querySelectorAll(".rg-conteo button").forEach((x) => x.setAttribute("aria-pressed", "false"));
    if (!ya) b.setAttribute("aria-pressed", "true");
    rgCambio(fila, ya ? null : n);
  });
  $("rg-lista").addEventListener("input", (ev) => {
    const fila = ev.target.closest(".rg-fila"); if (!fila) return;
    const forma = rgTipo().forma;
    if (forma === "marca") rgCambio(fila, ev.target.checked ? true : null);
    if (forma === "altura") rgCambio(fila, [...fila.querySelectorAll("input")].map((x) => num(x.value)));
    if (forma === "cosecha") { const o = {}; fila.querySelectorAll("input").forEach((x) => (o[x.dataset.k] = num(x.value))); rgCambio(fila, o); }
    if (forma === "morfo") rgCambio(fila, [...fila.querySelectorAll("input")].map((x) => x.value.trim() || null));
  });
  ["rg-tipo", "rg-fecha", "rg-esp", "rg-pend"].forEach((id) => $(id).addEventListener("change", renderRegistro));
  $("rg-resumen").addEventListener("click", (ev) => {
    const b = ev.target.closest(".rg-quitar"); if (!b) return;
    const [tp, f] = b.dataset.k.split("|");
    if (!window.confirm(t("rg.quitar.ok", { t: t("rg.t." + tp), f: fechaLarga(f) }))) return;
    delete rg.visitas[b.dataset.k]; delete rg.exportado[b.dataset.k]; rgGuardar(); renderRegistro();
  });
  $("rg-borrar").addEventListener("click", () => {
    if (!window.confirm(t("rg.borrar.ok"))) return;
    rg = { visitas: {}, exportado: {} }; rgGuardar(); renderRegistro();
  });
  $("rg-base").addEventListener("change", (ev) => {
    const f = ev.target.files && ev.target.files[0]; ev.target.value = "";
    if (!f) return;
    const lector = new FileReader();
    lector.onload = async () => {
      rgBase = lector.result; rgBaseNombre = f.name;
      try { await cargarXLSX(); previo = procesarRegistro(rgBase).previo || {}; } catch (e) { /* se valida al exportar */ }
      $("rg-estado").textContent = t("rg.base.ok", { f: f.name }); renderRegistro();
    };
    lector.readAsArrayBuffer(f);
  });

  // Libro nuevo con la misma estructura que la plantilla (si no hay Excel publicado ni elegido)
  function libroNuevo() {
    const X = window.XLSX, wb = X.utils.book_new();
    const sie = Date.UTC(2026, 10, 17) / 86400000 + 25569;
    const ins = X.utils.aoa_to_sheet([["Registro de campo · AndeanBio-AI · Ensayo Moray 2026–2027"], [], ["Fecha de siembra", sie], ["Densidad de siembra (plantas/ha)", 31250], ["Plantas por surco", 5]]);
    ins.B3.z = "dd/mm/yyyy"; X.utils.book_append_sheet(wb, ins, "Instrucciones");
    const base = (cod) => { const u = POSICION[cod], e = ESPECIES.find((x) => x.letra === cod[6]); return [cod, e.nombre, u.sector, u.fila, u.columna]; };
    const cab = ["Código", "Especie", "Sector", "Fila", "Columna"];
    ["Emergencia", "Floración", "Madurez"].forEach((h) => X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([cab.concat(Array.from({ length: 12 }, (_, i) => `Visita ${i + 1}`)), ["Fecha de la visita →"], ...CODIGOS.map(base)]), h));
    [["Tuberización", ["Fecha inicio de tuberización", "Observaciones"]], ["Altura", ["Fecha de medición", "Planta 1 (cm)", "Planta 2 (cm)", "Planta 3 (cm)", "Planta 4 (cm)", "Planta 5 (cm)", "Promedio (cm)"]],
      ["Cosecha", ["Fecha de cosecha", "Plantas cosechadas", "N.° de tubérculos (total)", "Peso total de tubérculos (g)"]],
      ["Morfología", ["Hábito de crecimiento", "Color de flor (RHS)", "Forma del tubérculo", "Color de piel (RHS)", "Color de pulpa (RHS)", "Observaciones"]]]
      .forEach(([h, extra]) => X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([cab.concat(extra), ...CODIGOS.map(base)]), h));
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([["Fecha", "Código (o GENERAL)", "Etapa", "Enlace del video (YouTube)", "Descripción"]]), "Videos");
    return wb;
  }
  function volcarVisitas(wb) {
    const X = window.XLSX;
    const hojaDe = (nombre) => { const k = wb.SheetNames.find((n) => sinTilde(n) === sinTilde(nombre)); return k ? wb.Sheets[k] : null; };
    const poner = (ws, r, c, v, z) => {
      const a = X.utils.encode_cell({ r, c });
      if (v === null || v === undefined || v === "") return;
      X.utils.sheet_add_aoa(ws, [[v]], { origin: a });
      if (z) ws[a].z = z;
    };
    const leer = (ws, r, c) => { const x = ws[X.utils.encode_cell({ r, c })]; return x && x.v !== undefined ? x.v : null; };
    const filasPorCodigo = (ws) => {
      const m = {}, rng = X.utils.decode_range(ws["!ref"] || "A1");
      for (let r = 0; r <= rng.e.r; r++) { const v = String(leer(ws, r, 0) || "").trim().toUpperCase(); if (/^CRIBA-[MUPO]\d{2}$/.test(v)) m[v] = r; }
      return m;
    };
    let n = 0;
    Object.entries(rg.visitas).forEach(([k, datos]) => {
      const [tp, fecha] = k.split("|"), tipo = RG_TIPOS.find((x) => x.k === tp);
      const cods = Object.keys(datos).filter((c) => tieneValor(datos[c]));
      if (!tipo || !cods.length) return;
      const ws = hojaDe(tipo.hoja); if (!ws) throw new Error("hoja " + tipo.hoja);
      const filas = filasPorCodigo(ws), ms = Date.UTC(...fecha.split("-").map((x, i) => (i === 1 ? x - 1 : +x))), serie = ms / 86400000 + 25569;
      if (tipo.forma === "conteo") {
        let col = null;
        for (let c = 5; c < 60; c++) { const v = leer(ws, 1, c); if (v !== null && v !== "" && diaUTC(v) === ms) { col = c; break; } }
        if (col === null) for (let c = 5; c < 60; c++) { const v = leer(ws, 1, c); if (v === null || v === "") { col = c; break; } }
        if (leer(ws, 0, col) === null) poner(ws, 0, col, `Visita ${col - 4}`);
        poner(ws, 1, col, serie, "dd/mm/yyyy");
        cods.forEach((c) => { if (filas[c] !== undefined) { poner(ws, filas[c], col, datos[c]); n++; } });
      } else {
        cods.forEach((c) => {
          const r = filas[c], v = datos[c]; if (r === undefined) return; n++;
          if (tipo.forma === "marca") { const ant = diaUTC(leer(ws, r, 5)); if (ant === null || ant > ms) poner(ws, r, 5, serie, "dd/mm/yyyy"); }
          if (tipo.forma === "altura") { poner(ws, r, 5, serie, "dd/mm/yyyy"); v.forEach((x, i) => poner(ws, r, 6 + i, x)); }
          if (tipo.forma === "cosecha") { poner(ws, r, 5, serie, "dd/mm/yyyy"); poner(ws, r, 6, v.pl); poner(ws, r, 7, v.nt); poner(ws, r, 8, v.pe); }
          if (tipo.forma === "morfo") v.forEach((x, i) => poner(ws, r, 5 + i, x));
        });
      }
    });
    return n;
  }
  async function construirExcel() {
    await cargarXLSX();
    let wb = null, origen = "nuevo";
    if (rgBase) { wb = window.XLSX.read(rgBase, { type: "array", cellFormula: true, cellNF: true }); origen = "propio"; }
    else {
      try { const r = await fetch(RUTA_REGISTRO, { cache: "no-store" }); if (r.ok) { wb = window.XLSX.read(await r.arrayBuffer(), { type: "array", cellFormula: true, cellNF: true }); origen = "publicado"; } } catch (e) { /* sin internet o sin Excel publicado */ }
    }
    if (!wb) wb = libroNuevo();
    const n = volcarVisitas(wb);
    const buf = window.XLSX.write(wb, { type: "array", bookType: "xlsx" });
    return { buf, n, origen, blob: new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }) };
  }
  async function vistaPreviaExcel(buf) {
    Object.keys(rg.visitas).forEach((k) => (rg.exportado[k] = Date.now())); rgGuardar();
    const res = procesarRegistro(buf);
    if (modo !== "real") await cargar(RUTA_REAL, "real");
    aplicarRegistro(res); modo = "archivo"; avisoClave = "av.excel"; aviso(); render();
    renderResumenRg();
  }
  $("rg-excel").addEventListener("click", async () => {
    $("rg-estado").textContent = t("rg.generando");
    try {
      const { buf, n, origen, blob } = await construirExcel();
      const a = document.createElement("a"), u = URL.createObjectURL(blob);
      a.href = u; a.download = "registro_campo.xlsx"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 20000);
      await vistaPreviaExcel(buf);
      $("rg-estado").textContent = t("rg.listo." + origen, { n, f: rgBaseNombre });
    } catch (e) { $("rg-estado").textContent = t("rg.error"); }
  });
  $("rg-publicar").addEventListener("click", async () => {
    if (!ghToken()) { $("rg-estado").innerHTML = t("gh.falta"); return; }
    if (!window.confirm(t("gh.confirma.excel"))) return;
    $("rg-estado").textContent = t("rg.generando"); $("rg-publicar").disabled = true;
    try {
      const { buf, n, blob } = await construirExcel();
      await ghPublicar([{ ruta: RUTA_REGISTRO, blob }], "Registro de campo actualizado", () => { $("rg-estado").textContent = t("gh.subiendo", { i: 1, n: 1 }); });
      await vistaPreviaExcel(buf);
      $("rg-estado").textContent = t("gh.listo.excel", { n });
    } catch (e) { $("rg-estado").textContent = t("gh.error", { m: e.message }); }
    finally { $("rg-publicar").disabled = false; renderResumenRg(); }
  });



  // ---------- Publicar directo en GitHub desde la página ----------
  // La llave (token) se guarda solo en este dispositivo; nunca se sube al repositorio.
  const CLAVE_GH = "andeanbio-gh-token";
  const ghToken = () => { try { return localStorage.getItem(CLAVE_GH) || ""; } catch (e) { return ""; } };
  async function gh(ruta, opciones = {}) {
    const r = await fetch(`https://api.github.com/repos/${REPO.dueno}/${REPO.repo}${ruta}`, {
      ...opciones, headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${ghToken()}`, "X-GitHub-Api-Version": "2022-11-28", ...(opciones.body ? { "Content-Type": "application/json" } : {}) },
    });
    if (!r.ok) {
      let m = "HTTP " + r.status; try { const j = await r.json(); if (j.message) m = j.message; } catch (e) { /* sin detalle */ }
      if (r.status === 401) m = t("gh.e401"); if (r.status === 403 || r.status === 404) m = t("gh.e403");
      throw new Error(m);
    }
    return r.status === 204 ? null : r.json();
  }
  const aBase64 = (blob) => new Promise((ok, mal) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(",")[1]); fr.onerror = mal; fr.readAsDataURL(blob); });
  // Un solo cambio (commit) con todos los archivos
  async function ghPublicar(archivos, mensaje, progreso, borrar = []) {
    const ref = await gh(`/git/ref/heads/${RAMA}`), base = ref.object.sha;
    const com = await gh(`/git/commits/${base}`), arbol = [];
    for (let i = 0; i < archivos.length; i++) {
      progreso && progreso(i + 1, archivos.length);
      const b = await gh("/git/blobs", { method: "POST", body: JSON.stringify({ content: await aBase64(archivos[i].blob), encoding: "base64" }) });
      arbol.push({ path: archivos[i].ruta, mode: "100644", type: "blob", sha: b.sha });
    }
    borrar.forEach((ruta) => arbol.push({ path: ruta, mode: "100644", type: "blob", sha: null }));
    const tree = await gh("/git/trees", { method: "POST", body: JSON.stringify({ base_tree: com.tree.sha, tree: arbol }) });
    const nuevo = await gh("/git/commits", { method: "POST", body: JSON.stringify({ message: mensaje + " (desde AndeanBio-AI)", tree: tree.sha, parents: [base] }) });
    await gh(`/git/refs/heads/${RAMA}`, { method: "PATCH", body: JSON.stringify({ sha: nuevo.sha }) });
  }
  async function renderGithub() {
    const tk = ghToken();
    $("gh-quitar").hidden = !tk; $("gh-token").value = "";
    if (!tk) { $("gh-estado").textContent = t("gh.no"); $("gh-estado").className = "gh-estado"; return; }
    $("gh-estado").textContent = t("gh.revisando");
    try {
      const r = await gh("");
      const ok = r.permissions && r.permissions.push;
      $("gh-estado").textContent = ok ? t("gh.ok") : t("gh.e403"); $("gh-estado").className = "gh-estado " + (ok ? "gh-bien" : "gh-mal");
    } catch (e) { $("gh-estado").textContent = e.message; $("gh-estado").className = "gh-estado gh-mal"; }
  }
  $("gh-guardar").addEventListener("click", () => {
    const v = $("gh-token").value.trim(); if (!v) return;
    try { localStorage.setItem(CLAVE_GH, v); } catch (e) { /* sin almacenamiento */ }
    renderGithub();
  });
  $("gh-quitar").addEventListener("click", () => { try { localStorage.removeItem(CLAVE_GH); } catch (e) { /* nada */ } renderGithub(); });


  // ---------- Corregir desde el visor: eliminar, cambiar datos o reemplazar (solo equipo) ----------
  function guardarCacheMedios() {
    try { sessionStorage.setItem("andeanbio-fotos", JSON.stringify({ t: Date.now(), l: (medios || []).map((m) => [m.ruta, m.tam]) })); } catch (e) { /* sin caché */ }
  }
  function nombreLibre(cod, fecha, etapa, ext, excepto) {
    let n = 0;
    (medios || []).forEach((m) => { if (m.ruta !== excepto && m.codigo === cod && m.fecha === fecha && m.etapa === etapa) n = Math.max(n, m.n); });
    return `${CARPETA_FOTOS}${cod}_${fecha}_${etapa}_${String(n + 1).padStart(2, "0")}.${ext}`;
  }
  function trasCambio(viejaRuta, nuevo) {
    const i = medios.findIndex((m) => m.ruta === viejaRuta);
    if (i >= 0) { if (nuevo) medios[i] = nuevo; else medios.splice(i, 1); }
    guardarCacheMedios(); renderGaleria(); refrescarFichaFotos();
    visorLista = visorLista.map((m) => (m.ruta === viejaRuta ? nuevo : m)).filter(Boolean);
    if (!visorLista.length) { $("visor").close(); return; }
    visorPos = Math.min(visorPos, visorLista.length - 1); pintarVisor();
  }
  async function accionVisor(fn) {
    if (!ghToken()) { $("va-estado").innerHTML = t("gh.falta"); return; }
    $("visor-acc").querySelectorAll("button,input,select").forEach((x) => (x.disabled = true));
    try { await fn(); } catch (e) { $("va-estado").textContent = t("gh.error", { m: e.message }); }
    finally { $("visor-acc").querySelectorAll("button,input,select").forEach((x) => (x.disabled = false)); }
  }
  $("va-borrar").addEventListener("click", () => accionVisor(async () => {
    const m = visorLista[visorPos]; if (!m || !window.confirm(t("va.borrar.ok", { f: m.nombre }))) return;
    $("va-estado").textContent = t("va.borrando");
    await ghPublicar([], `Eliminar ${m.nombre}`, null, [m.ruta]);
    trasCambio(m.ruta, null);
    $("gal-estado").textContent = t("va.borrado");
  }));
  $("va-cambiar").addEventListener("click", () => {
    const m = visorLista[visorPos]; if (!m) return;
    $("va-cod").innerHTML = opcionesCodigo(false); $("va-cod").value = m.codigo || "GENERAL";
    $("va-etapa").innerHTML = ETAPAS.map((k) => `<option value="${k}">${esc(etq(k))}</option>`).join(""); $("va-etapa").value = m.etapa;
    $("va-fecha").value = m.fecha || hoyLima();
    $("va-form").hidden = false;
  });
  $("va-cancelar").addEventListener("click", () => { $("va-form").hidden = true; });
  $("va-guardar").addEventListener("click", () => accionVisor(async () => {
    const m = visorLista[visorPos]; if (!m) return;
    const ext = (m.nombre.split(".").pop() || "jpg").toLowerCase().replace("jpeg", "jpg");
    const ruta = nombreLibre($("va-cod").value, $("va-fecha").value || hoyLima(), $("va-etapa").value, ext, m.ruta);
    if (ruta === m.ruta) { $("va-form").hidden = true; return; }
    $("va-estado").textContent = t("va.guardando");
    const r = await fetch(m.src, { cache: "no-store" }); if (!r.ok) throw new Error("HTTP " + r.status);
    const blob = await r.blob();
    await ghPublicar([{ ruta, blob }], `Cambiar datos de ${m.nombre}`, null, [m.ruta]);
    recientes[ruta] = Date.now();
    trasCambio(m.ruta, medioDeRuta(ruta, blob.size));
    $("va-estado").textContent = t("va.guardado");
  }));
  $("va-file").addEventListener("change", (ev) => accionVisor(async () => {
    const f = ev.target.files && ev.target.files[0]; ev.target.value = "";
    const m = visorLista[visorPos]; if (!f || !m) return;
    const esVideo = /^video\//.test(f.type) || EXT_VID.test(f.name);
    if (esVideo && f.size > LIMITE_GITHUB) { $("va-estado").textContent = t("gp.grande"); return; }
    $("va-estado").textContent = t("va.guardando");
    let blob = f, ext = (f.name.split(".").pop() || "mp4").toLowerCase();
    if (!esVideo) { const img = await abrirImagen(f); const c = lienzo(img, LADO_FOTO); if (img.close) img.close(); blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82)); ext = "jpg"; }
    const base = m.ruta.replace(/\.[^.]+$/, "");
    const ruta = m.codigo && m.fecha ? `${base}.${ext}` : nombreLibre(m.codigo || "GENERAL", m.fecha || hoyLima(), m.etapa, ext, m.ruta);
    await ghPublicar([{ ruta, blob }], `Reemplazar ${m.nombre}`, null, ruta === m.ruta ? [] : [m.ruta]);
    recientes[ruta] = Date.now();
    trasCambio(m.ruta, medioDeRuta(ruta, blob.size));
    $("va-estado").textContent = t("va.reemplazado");
  }));

  // ---------- Acceso del equipo: usuario y contraseña ----------
  // La contraseña nunca se guarda: datos/acceso.json solo tiene una huella (PBKDF2-SHA-256) que no se puede revertir.
  const RUTA_ACCESO = "datos/acceso.json", ITER_ACCESO = 150000;
  const aHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const deHex = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));
  async function huella(usuario, clave, sal, iter) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(usuario.trim().toLowerCase() + "\n" + clave), "PBKDF2", false, ["deriveBits"]);
    return aHex(await crypto.subtle.deriveBits({ name: "PBKDF2", salt: deHex(sal), iterations: iter, hash: "SHA-256" }, base, 256));
  }
  async function leerAcceso() {
    try { const r = await fetch(RUTA_ACCESO, { cache: "no-store" }); if (r.ok) { const j = await r.json(); if (j && Array.isArray(j.cuentas)) return j; } } catch (e) { /* sin archivo */ }
    return null;
  }
  function abrirAcceso() {
    $("acc-error").textContent = ""; $("acc-clave").value = ""; $("acc-primera").hidden = true;
    leerAcceso().then((acc) => { if (!acc || !acc.cuentas.length) { $("acc-error").textContent = t("acc.sincuentas"); $("acc-primera").hidden = false; } });
    const d = $("acceso"); if (!d.open) { if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", ""); }
    $("acc-usuario").focus();
  }
  $("btn-acceso").addEventListener("click", abrirAcceso);
  $("btn-acceso-nav").addEventListener("click", abrirAcceso);
  // Si aún no hay cuentas, el diálogo ofrece crear la primera (solo funciona mientras no exista datos/acceso.json)
  $("acc-primera").addEventListener("click", async () => {
    const acc = await leerAcceso();
    if (acc && acc.cuentas.length) { $("acc-primera").hidden = true; $("acc-error").textContent = t("acc.yahay"); return; }
    investigador = true; try { localStorage.setItem(CLAVE_INV, "1"); } catch (e) { /* sin almacenamiento */ }
    aplicarModoInv(); $("acceso").close();
    location.hash = "#registrar";
    setTimeout(() => { const c = $("cuentas"); if (c) c.scrollIntoView(); $("cu-usuario").focus(); }, 300);
  });
  async function revisarCuentas() {
    const acc = await leerAcceso(), hay = !!(acc && acc.cuentas.length);
    $("cu-aviso").hidden = hay;
    return hay;
  }
  $("acc-cerrar").addEventListener("click", () => $("acceso").close());
  $("acc-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const u = $("acc-usuario").value, c = $("acc-clave").value;
    if (!u.trim() || !c) return;
    $("acc-entrar").disabled = true; $("acc-error").textContent = t("acc.revisando");
    try {
      if (!window.crypto || !crypto.subtle) throw new Error("sin crypto");
      const acc = await leerAcceso();
      if (!acc || !acc.cuentas.length) { $("acc-error").textContent = t("acc.sincuentas"); $("acc-primera").hidden = false; return; }
      let ok = false;
      for (const cu of acc.cuentas) { if ((await huella(u, c, cu.sal, cu.iter || ITER_ACCESO)) === cu.huella) { ok = true; break; } }
      if (!ok) { $("acc-error").textContent = t("acc.mal"); return; }
      investigador = true; try { localStorage.setItem(CLAVE_INV, "1"); } catch (e) { /* sin almacenamiento */ }
      aplicarModoInv(); $("acceso").close(); $("acc-clave").value = "";
      if (location.hash === "#registrar") mostrarVista(); else location.hash = "#registrar";
    } catch (e) { $("acc-error").textContent = t("acc.error"); }
    finally { $("acc-entrar").disabled = false; }
  });
  $("cu-crear").addEventListener("click", async () => {
    const u = $("cu-usuario").value.trim(), c = $("cu-clave").value, c2 = $("cu-clave2").value;
    if (u.length < 3) { $("cu-estado").textContent = t("cu.corto.u"); return; }
    if (c.length < 8) { $("cu-estado").textContent = t("cu.corto.c"); return; }
    if (c !== c2) { $("cu-estado").textContent = t("cu.distintas"); return; }
    try {
      const sal = aHex(crypto.getRandomValues(new Uint8Array(16)));
      const nueva = { sal, iter: ITER_ACCESO, huella: await huella(u, c, sal, ITER_ACCESO) };
      const prev = await leerAcceso();
      const json = { nota: "Huellas de acceso del equipo AndeanBio-AI. No contiene contraseñas.", cuentas: (prev ? prev.cuentas : []).concat([nueva]) };
      const blob = new Blob([JSON.stringify(json, null, 2)], { type: "application/json" });
      const a = document.createElement("a"), url = URL.createObjectURL(blob);
      a.href = url; a.download = "acceso.json"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 20000);
      $("cu-clave").value = ""; $("cu-clave2").value = "";
      $("cu-estado").textContent = t(prev ? "cu.listo.mas" : "cu.listo", { n: json.cuentas.length });
    } catch (e) { $("cu-estado").textContent = t("acc.error"); }
  });

  // ---------- Clima desde la siembra (Open-Meteo: pronóstico con días pasados + archivo histórico) ----------
  const SIEMBRA_MS = Date.UTC(2026, 10, 17);
  let desde = null, desdeEstado = "cargando", baseGD = 4;
  try { baseGD = Number(localStorage.getItem("andeanbio-base-gd")) || 4; } catch (e) { /* por defecto */ }
  const isoDia = (ms) => new Date(ms).toISOString().slice(0, 10);
  const hoyMs = () => { const [y, m, d] = hoyLima().split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const kc = (d) => (d < 30 ? 0.5 : d < 60 ? 0.8 : d < 120 ? 1.1 : 0.8);
  async function cargarDesdeSiembra() {
    const hoy = hoyMs(), dias = Math.round((hoy - SIEMBRA_MS) / 86400000);
    if (dias < 0) { desdeEstado = "antes"; renderDesde(); return; }
    let cache = null;
    try { cache = JSON.parse(localStorage.getItem("andeanbio-desde") || "null"); } catch (e) { /* sin caché */ }
    if (cache && cache.hoy === isoDia(hoy) && Date.now() - cache.t < 6 * 3600 * 1000) { desde = cache.d; desdeEstado = "ok"; renderDesde(); return; }
    const vars = "temperature_2m_max,temperature_2m_min,precipitation_sum,et0_fao_evapotranspiration";
    const base = `latitude=${LAT}&longitude=${LON}&elevation=${ALT}&daily=${vars}&timezone=America%2FLima`;
    const porDia = {};
    const meter = (j) => { const d = j.daily; d.time.forEach((f, i) => { porDia[f] = { tmax: d.temperature_2m_max[i], tmin: d.temperature_2m_min[i], lluvia: d.precipitation_sum[i], et0: d.et0_fao_evapotranspiration[i] }; }); };
    try {
      const pasados = Math.min(92, dias);
      if (dias > pasados) {
        const r = await fetch(`https://archive-api.open-meteo.com/v1/archive?${base}&start_date=${isoDia(SIEMBRA_MS)}&end_date=${isoDia(hoy - pasados * 86400000)}`);
        if (r.ok) meter(await r.json());
      }
      const r2 = await fetch(`https://api.open-meteo.com/v1/forecast?${base}&past_days=${pasados}&forecast_days=1`);
      if (!r2.ok) throw new Error(r2.status);
      meter(await r2.json());
      desde = Object.keys(porDia).filter((f) => f >= isoDia(SIEMBRA_MS) && f <= isoDia(hoy)).sort().map((f) => ({ fecha: f, ...porDia[f] }));
      desdeEstado = "ok";
      try { localStorage.setItem("andeanbio-desde", JSON.stringify({ t: Date.now(), hoy: isoDia(hoy), d: desde })); } catch (e) { /* sin caché */ }
    } catch (e) {
      if (cache && cache.d) { desde = cache.d; desdeEstado = "cache"; } else desdeEstado = "error";
    }
    renderDesde(); renderCurvaEm();
  }
  // Acumulados día a día desde la siembra
  function acumulados() {
    if (!desde) return [];
    let gd = 0, ll = 0, et = 0;
    return desde.map((d) => {
      const dd = Math.round((Date.parse(d.fecha + "T00:00:00Z") - SIEMBRA_MS) / 86400000);
      const gdd = d.tmax === null || d.tmin === null ? 0 : Math.max(0, (d.tmax + d.tmin) / 2 - baseGD);
      gd += gdd; ll += d.lluvia || 0; et += (d.et0 || 0) * kc(dd);
      return { ...d, dds: dd, gd, ll, et, etc: (d.et0 || 0) * kc(dd) };
    });
  }
  const gdEnDia = (acc, dds) => { const x = acc.find((a) => a.dds === dds) || (acc.length && dds > acc[acc.length - 1].dds ? acc[acc.length - 1] : null); return x ? x.gd : null; };
  function lineas(svgEl, series, opc) {
    const W = svgEl.clientWidth, H = svgEl.clientHeight;
    if (!W || !H) return;
    const izq = 46, der = 96, arr = 14, abj = 34;
    const pts = series.flatMap((s) => s.puntos);
    if (!pts.length) { svgEl.innerHTML = ""; return; }
    const xmax = Math.max(opc.xmin, ...pts.map((p) => p.x)) * 1.05, ymax = opc.ymax ?? Math.max(10, ...pts.map((p) => p.y)) * 1.12;
    const x = (v) => izq + (v / xmax) * (W - izq - der), y = (v) => arr + (1 - v / ymax) * (H - arr - abj);
    let s = "";
    const paso = (m) => { const r = m / 5, b = 10 ** Math.floor(Math.log10(r)), f = r / b; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * b; };
    const py = paso(ymax), px = paso(xmax);
    for (let v = 0; v <= ymax; v += py) s += `<line x1="${izq}" x2="${W - der}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="var(--line)"/><text x="${izq - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" font-size="12" fill="var(--mute)">${fmt(v, 0)}${esc(opc.ysuf || "")}</text>`;
    for (let v = 0; v <= xmax; v += px) s += `<text x="${x(v).toFixed(1)}" y="${H - abj + 18}" text-anchor="middle" font-size="12" fill="var(--mute)">${fmt(v, 0)}</text>`;
    s += `<text x="${((izq + W - der) / 2).toFixed(1)}" y="${H - 2}" text-anchor="middle" font-size="12" fill="var(--mute)">${esc(opc.xtit)}</text>`;
    series.forEach((se) => {
      if (se.puntos.length > 1) s += `<polyline fill="none" stroke="${se.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"${se.guion ? ' stroke-dasharray="6 4"' : ""} points="${se.puntos.map((p) => `${x(p.x).toFixed(1)},${y(p.y).toFixed(1)}`).join(" ")}"/>`;
      if (se.marcas) se.puntos.forEach((p) => { s += `<g data-tip="${esc(p.tip || "")}"><circle cx="${x(p.x).toFixed(1)}" cy="${y(p.y).toFixed(1)}" r="12" fill="transparent"/><circle cx="${x(p.x).toFixed(1)}" cy="${y(p.y).toFixed(1)}" r="5" fill="${se.color}" stroke="var(--bg)" stroke-width="2"/></g>`; });
      const u = se.puntos[se.puntos.length - 1];
      s += `<text x="${(x(u.x) + 9).toFixed(1)}" y="${(y(u.y) + 4 + (se.dy || 0)).toFixed(1)}" font-size="12.5" font-weight="600" fill="var(--ink)">${esc(se.nombre)}</text>`;
    });
    svgEl.innerHTML = s;
  }
  function renderDesde() {
    if (!$("cs-tiles")) return;
    $("cs-base").value = String(baseGD);
    if (desdeEstado === "cargando") { $("cs-tiles").innerHTML = `<p class="sub">${esc(t("cs.cargando"))}</p>`; return; }
    if (desdeEstado === "error" || desdeEstado === "antes") { $("cs-tiles").innerHTML = `<p class="sub">${esc(t(desdeEstado === "antes" ? "cs.antes" : "cs.error"))}</p>`; $("cs-svg").innerHTML = ""; $("cs-riego").innerHTML = ""; $("cs-ley").innerHTML = ""; return; }
    const acc = acumulados(), u = acc[acc.length - 1];
    if (!u) return;
    const ult7 = acc.slice(-7), ll7 = ult7.reduce((a, d) => a + (d.lluvia || 0), 0), et7 = ult7.reduce((a, d) => a + d.etc, 0), bal7 = ll7 - et7;
    const tiles = [["cs.t.dias", fmt(u.dds, 0), t("cs.u.dias")], ["cs.t.gd", fmt(u.gd, 0), t("cs.u.gd", { b: baseGD })], ["cs.t.lluvia", fmt(u.ll, 0) + " mm", ""], ["cs.t.etc", fmt(u.et, 0) + " mm", t("cs.u.etc")], ["cs.t.bal", (bal7 >= 0 ? "+" : "") + fmt(bal7, 0) + " mm", t("cs.u.bal")]];
    $("cs-tiles").innerHTML = tiles.map(([k, v, n]) => `<div class="cl-card"><span>${esc(t(k))}</span><b>${esc(v)}</b>${n ? `<span>${esc(n)}</span>` : ""}</div>`).join("");
    lineas($("cs-svg"), [
      { nombre: t("cs.s.lluvia"), color: "#2c6fbb", puntos: acc.map((d) => ({ x: d.dds, y: d.ll })) },
      { nombre: t("cs.s.etc"), color: "#d9730d", guion: true, puntos: acc.map((d) => ({ x: d.dds, y: d.et })) },
    ], { xmin: 30, xtit: t("cs.eje.x"), ysuf: " mm" });
    $("cs-ley").innerHTML = `<span><i style="background:#2c6fbb"></i>${esc(t("cs.s.lluvia"))}</span><span><i class="guion" style="border-color:#d9730d"></i>${esc(t("cs.s.etc"))}</span>`;
    const prox = pron && pron.daily && pron.daily.precipitation_sum ? pron.daily.precipitation_sum.slice(1, 4).reduce((a, b) => a + (b || 0), 0) : null;
    let cls = "al al-ok", msg = t("cs.r.ok");
    if (bal7 < -10) { cls = prox !== null && prox >= 5 ? "al al-lluvia" : "al al-riesgo"; msg = prox !== null && prox >= 5 ? t("cs.r.viene", { d: fmt(-bal7, 0), p: fmt(prox, 0) }) : t("cs.r.regar", { d: fmt(-bal7, 0) }); }
    $("cs-riego").className = cls; $("cs-riego").textContent = msg;
    $("cs-est").textContent = desdeEstado === "cache" ? t("cs.cache") : "";
  }
  $("cs-base").addEventListener("change", () => {
    baseGD = Number($("cs-base").value) || 4;
    try { localStorage.setItem("andeanbio-base-gd", String(baseGD)); } catch (e) { /* nada */ }
    renderDesde(); renderCurvaEm();
  });

  // ---------- Curva de emergencia por especie ----------
  function renderCurvaEm() {
    if (!$("ce-svg")) return;
    const eje = $("ce-eje").value, medida = $("ce-medida").value, acc = acumulados();
    const usarGD = eje === "gd" && acc.length;
    if (!curvaEmergencia.length) { $("ce-svg").innerHTML = ""; $("ce-vacio").hidden = false; $("ce-fig").hidden = true; $("ce-res").innerHTML = ""; return; }
    $("ce-vacio").hidden = true; $("ce-fig").hidden = false;
    const xDe = (dds) => (usarGD ? gdEnDia(acc, dds) : dds);
    const series = ESPECIES.map((e) => ({
      nombre: tEsp(e.nombre), color: e.band, marcas: true,
      puntos: curvaEmergencia.filter((v) => v.esp[e.letra]).map((v) => {
        const d = v.esp[e.letra], val = medida === "e50" ? d.p50 : d.pct, xv = xDe(v.dds);
        return xv === null ? null : { x: xv, y: val, tip: t("ce.tip", { e: tEsp(e.nombre), d: v.dds, gd: usarGD ? " · " + t("ce.gd", { g: fmt(xv, 0) }) : "", v: fmt(val), m: t(medida === "e50" ? "ce.m.e50" : "ce.m.pct"), n: d.n }) };
      }).filter(Boolean),
    })).filter((s) => s.puntos.length);
    // Evita que las etiquetas finales se encimen
    const fin = series.map((s, i) => ({ i, y: s.puntos[s.puntos.length - 1].y })).sort((a, b) => b.y - a.y);
    for (let k = 1; k < fin.length; k++) if (fin[k - 1].y - fin[k].y < 6) series[fin[k].i].dy = 14 * k;
    lineas($("ce-svg"), series, { xmin: usarGD ? 200 : 30, ymax: 100, ysuf: " %", xtit: t(usarGD ? "ce.eje.gd" : "ce.eje.dds", { b: baseGD }) });
    $("ce-ley").innerHTML = series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.nombre)}</span>`).join("");
    $("ce-aviso").textContent = eje === "gd" && !acc.length ? t("ce.singd") : "";
    // Resumen: mediana de días a 50 % de emergencia por especie
    const med = (a) => { const b = a.slice().sort((x, y) => x - y), m = Math.floor(b.length / 2); return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
    $("ce-res").innerHTML = ESPECIES.map((e) => {
      const fs = filas.filter((f) => f.codigo_criba[6] === e.letra), v = fs.map((f) => f.dds_emergencia).filter((x) => x !== null && x !== undefined);
      if (!fs.length) return "";
      const gd = v.length && acc.length ? gdEnDia(acc, Math.round(med(v))) : null;
      return `<li><span class="sw" style="background:${e.band}"></span><strong>${esc(tEsp(e.nombre))}:</strong> ${esc(v.length ? t("ce.r.si", { k: v.length, n: fs.length, d: fmt(med(v), 0) }) + (gd !== null ? " " + t("ce.r.gd", { g: fmt(gd, 0) }) : "") : t("ce.r.no", { n: fs.length }))}</li>`;
    }).join("");
  }
  ["ce-eje", "ce-medida"].forEach((id) => $(id).addEventListener("change", renderCurvaEm));
  new ResizeObserver(() => { renderCurvaEm(); renderDesde(); }).observe($("ce-svg"));
  new ResizeObserver(() => renderDesde()).observe($("cs-svg"));
  cargarDesdeSiembra();

  // ---------- Arranque ----------
  aplicarIdioma();
  mostrarVista();
  cargar(RUTA_REAL, "real");
  cargarPronostico();
  cargarMedidos();
  setInterval(cargarPronostico, 30 * 60 * 1000);
}
