/* ============================================================================
   UTILIDADES  ·  js/core/utilidades.js
   ----------------------------------------------------------------------------
   Funciones pequeñas que usan TODOS los demás archivos. No dependen de nada.
   Se cargan primero en cada página.

   Atajos globales (se usan tanto que conviene que sean cortos):
     $(selector, raiz?)   → primer elemento que coincide (o null)
     $$(selector, raiz?)  → arreglo con todos los elementos que coinciden
     esc(texto)           → texto seguro para meter en HTML (evita inyección)

   El resto vive en el objeto Util (Util.dinero, Util.norm, Util.param…).

   ⚠ No cambies el formato de Util.norm sin revisar api/lib/modelo.php
     (función normalizar_busqueda): ambos deben producir el mismo texto para
     que el buscador dé los mismos resultados con y sin servidor.
   ============================================================================ */
"use strict";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

window.Util = (() => {
  const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
  /* true si el visitante pidió "reducir movimiento" en su sistema. */
  const RM = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Número >= 0 con hasta 2 decimales (precios). Texto vacío o inválido → 0. */
  /* Precio entre 0 y 100,000,000 con 2 decimales (igual que precio() en api/lib/modelo.php). */
  const precio = v => { const n = Math.round(Number(v) * 100) / 100; return isFinite(n) ? limitar(n, 0, 1e8) : 0; };

  /* Entero >= 0, o null si viene vacío (se usa para "existencia": null = sin control). */
  const enteroONulo = v => (v === "" || v === null || v === undefined || !isFinite(Number(v))) ? null : limitar(Math.round(Number(v)), 0, 1e9);

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  /* Formato de dinero de toda la tienda: 2950 → "$2,950" · 149.5 → "$149.50".
     Si algún día vendes en otra moneda, este es el único lugar que cambia. */
  const fmt0 = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const fmt2 = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const dinero = n => { n = Number(n) || 0; return (Number.isInteger(n) ? fmt0 : fmt2).format(n); };

  /* Texto para buscar: minúsculas, sin acentos y sin signos raros.
     "Flor de Mayo" → "flor de mayo" · "Cocción" → "coccion" · "Ñame" → "name" */
  const norm = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

  /* Identificador para direcciones y archivos: "Flor de mayo" → "flor-de-mayo". */
  const slug = (s, max = 40) => norm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, max).replace(/-+$/, "");

  /* Id corto y único: uid("p") → "p-k3j9a1". */
  const uid = p => p + "-" + Math.random().toString(36).slice(2, 8);

  const clone = o => JSON.parse(JSON.stringify(o));

  /* Espera a que el usuario deje de escribir antes de ejecutar fn. */
  function debounce(fn, ms = 150){ let t = 0; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

  /* Lee un parámetro de la dirección: con "producto.html?id=negro", param("id") → "negro". */
  const param = k => new URLSearchParams(location.search).get(k) || "";

  /* Plural sencillo: plural(1, "producto") → "1 producto"; plural(3, "producto") → "3 productos". */
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : (varios || uno + "s")}`;

  /* Aviso flotante que desaparece solo. tipo: "" | "ok" | "error" */
  let toastT = 0;
  function toast(msg, tipo = ""){
    $$(".toast").forEach(t => t.remove());
    const t = document.createElement("div");
    t.className = "toast" + (tipo ? " " + tipo : "");
    t.setAttribute("role", tipo === "error" ? "alert" : "status");
    t.textContent = msg;
    (document.querySelector("dialog[open]") || document.body).appendChild(t);
    clearTimeout(toastT); toastT = setTimeout(() => t.remove(), tipo === "error" ? 6000 : 3600);
  }

  /* Botón de dos toques para acciones que borran: el primero pide confirmación
     (cambia el texto), el segundo ejecuta. Se desarma solo a los 4 segundos. */
  function confirmar(btn, pregunta, fn){
    const antes = btn._antes;   // contenido original (con su ícono)
    if (btn.classList.contains("armado")){ btn.classList.remove("armado"); btn.innerHTML = antes; fn(); return; }
    btn.classList.add("armado"); btn._antes = btn.innerHTML; btn.textContent = pregunta;
    setTimeout(() => { if (btn.isConnected && btn.classList.contains("armado")){ btn.classList.remove("armado"); btn.innerHTML = btn._antes; } }, 4000);
  }

  /* Anima un número de 0 a "hasta" (se usa en precios y cifras). */
  function contar(el, hasta, dur = 700, fmt = v => String(v)){
    if (!el) return;
    if (RM){ el.textContent = fmt(hasta); return; }
    const t0 = performance.now();
    (function paso(t){
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(k < 1 ? Math.round(hasta * e) : hasta);
      if (k < 1) requestAnimationFrame(paso);
    })(t0);
  }

  /* Lee/escribe en localStorage sin romper la página si el navegador lo bloquea. */
  const guardado = {
    leer(k, def = null){ try { const v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); } catch(e){ return def; } },
    escribir(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch(e){ return false; } },
    borrar(k){ try { localStorage.removeItem(k); } catch(e){} }
  };

  return { RM, precio, enteroONulo, clamp, dinero, norm, slug, uid, clone, debounce, param, plural, toast, confirmar, contar, guardado };
})();

if(typeof document!=="undefined"){
 document.addEventListener('invalid',e=>{e.target.setAttribute('aria-invalid','true');e.target.scrollIntoView({block:'center',behavior:Util.RM?'instant':'smooth'});},true);
 document.addEventListener('input',e=>{if(e.target.hasAttribute('aria-invalid'))e.target.removeAttribute('aria-invalid');});
}
