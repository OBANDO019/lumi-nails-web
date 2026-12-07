export const api = (p, o = {}) =>
  fetch("/api" + p, { ...o, credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: o.body === undefined ? undefined : JSON.stringify(o.body) })
    .then(async r => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "Error"); return d; });
export const cop = n => "$" + Number(n).toLocaleString("es-CO");
export const fmt = s => new Date(s).toLocaleString("es-CO", { timeZone: "America/Bogota", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
