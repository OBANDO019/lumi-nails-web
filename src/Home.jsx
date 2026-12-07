import { useEffect, useState } from "react";
import { api, cop } from "./api.js";
import { getCountries, getCountryCallingCode, parsePhoneNumberFromString } from "libphonenumber-js";
const HRS = [9, 10, 11, 12, 14, 15, 16, 17];
const countryNames = new Intl.DisplayNames(["es"], { type: "region" });
const PHONE_COUNTRIES = getCountries().map(country => ({
  country,
  name: countryNames.of(country) || country,
  callingCode: getCountryCallingCode(country)
})).sort((a, b) => a.name.localeCompare(b.name, "es"));
export default function Home() {
  const [svcs, setS] = useState([]), [techs, setT] = useState([]), [gal, setG] = useState([]), [busy, setB] = useState([]), [cfg, setC] = useState({});
  const [phoneCountry, setPhoneCountry] = useState("CO");
  const [f, setF] = useState({ svc: "", tech: "", date: "", h: null, name: "", phone: "", notes: "" }), [msg, setMsg] = useState(null), [wait, setW] = useState(false), [errors, setErrors] = useState({});
  const set = (k, v) => { setF(p => ({ ...p, [k]: v })); setErrors(p => ({ ...p, [k]: "" })); setMsg(null); };
  useEffect(() => { api("/services").then(r => { setS(r); set("svc", r[0]?.id || ""); }); api("/techs").then(setT); api("/gallery").then(setG); api("/config").then(setC); }, []);
  const loadBusy = () => f.date && api("/busy?date=" + f.date).then(setB);
  useEffect(() => { loadBusy(); }, [f.date]);
  const mins = svcs.find(s => s.id === f.svc)?.minutes || 60;
  const ms = h => Date.parse(`${f.date}T${String(h).padStart(2, "0")}:00:00-05:00`);
  const free = h => {
    const s = ms(h), e = s + mins * 6e4, m = h * 60;
    if (new Date(ms(12)).getUTCDay() === 0 || s < Date.now() + 2 * 36e5 || m + mins > 1080 || (m < 840 && m + mins > 780)) return false;
    return (f.tech ? techs.filter(t => t.id === f.tech) : techs).some(t => !busy.some(x => x.tech_id === t.id && x.s < e && x.e > s));
  };
  const book = async event => {
    event.preventDefault();
    const name = f.name.trim(), parsedPhone = parsePhoneNumberFromString(f.phone.trim(), phoneCountry), phone = parsedPhone?.number || "", notes = f.notes.trim(), nextErrors = {};
    if (!svcs.some(s => s.id === f.svc)) nextErrors.svc = "Selecciona un servicio disponible.";
    if (f.tech && !techs.some(t => t.id === f.tech)) nextErrors.tech = "Selecciona una manicurista disponible.";
    if (!f.date) nextErrors.date = "Selecciona una fecha.";
    if (f.h == null || !free(f.h)) nextErrors.slot = f.h == null ? "Elige un horario disponible." : "Ese horario ya no está disponible. Elige otro.";
    if (name.length < 2 || name.length > 80 || !/^(?=.*\p{L})[\p{L}\p{M}\s.'’-]+$/u.test(name)) nextErrors.name = "Escribe un nombre de 2 a 80 caracteres, solo con letras.";
    if (f.phone.length > 25 || !parsedPhone?.isValid()) nextErrors.phone = "Revisa el país y el número de WhatsApp.";
    if (notes.length > 300) nextErrors.notes = "Las notas no pueden superar 300 caracteres.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setW(true); setMsg(null);
    try {
      const r = await api("/book", { method: "POST", body: { service_id: f.svc, tech_id: f.tech || null, start: new Date(ms(f.h)).toISOString(), name, phone, notes } });
      const txt = `Hola Lumi Nails, soy ${name}. Reservé ${r.service} con ${r.tech} el ${f.date} a las ${f.h}:00.`;
      set("h", null); setMsg({ ok: 1, r, txt });
    } catch (e) { setMsg({ err: e.message }); }
    setW(false); loadBusy();
  };
  return (<div className="home-page">
    <header className="site-header"><a className="brand" href="/">lumi<span>nails</span></a><nav aria-label="Navegación principal"><a href="#servicios">Servicios</a>{gal.length > 0 && <a href="#galeria">Diseños</a>}</nav><div className="header-actions"><a className="team-access" href="/admin">Acceso al equipo</a><a className="header-booking" href="#reservar">Reservar <span>↗</span></a></div></header>
    <section className="hero">
      <div className="hero-copy"><p className="eyebrow">Estudio de uñas · Envigado</p><h1>Manicure y<br />diseños <em>a tu manera.</em></h1>
        <p className="hero-intro">Manicure, acrílico, gel y nail art en Envigado. Atención con cita previa.</p>
        <div className="hero-actions"><a className="button-primary" href="#reservar">Agendar cita <span>↗</span></a><a className="text-link" href="#servicios">Conocer servicios</a></div>
        <p className="hero-note">Lunes a sábado · 9:00 a. m. – 6:00 p. m.</p></div>
      <div className="hero-visual">{gal[0] ? <img src={gal[0].url} alt={gal[0].title || "Diseño de uñas de Lumi Nails"} /> : <div className="hero-placeholder"><span>lumi</span><small>Nails Studio · Envigado</small></div>}
        <div className="photo-caption"><span>Diseños del estudio</span><b>Lumi Nails · Envigado</b></div></div>
    </section>
    <section className="services-section" id="servicios"><div className="section-heading"><div><p className="eyebrow">Servicios</p><h2>Manos cuidadas,<br /><em>como te gustan.</em></h2></div><p>Consulta duración y precios. Si necesitas ayuda para elegir, pregúntanos al reservar.</p></div>
    <div className="services-grid">{svcs.map((s, i) => <article className="service-card" key={s.id}><span className="service-number">{String(i + 1).padStart(2, "0")}</span><h3>{s.name}</h3><div className="service-meta"><span>{s.minutes} min</span><strong>{cop(s.price)}</strong></div></article>)}</div></section>
    {gal.length > 0 && <section className="gallery-section" id="galeria"><div className="section-heading"><div><p className="eyebrow">Galería</p><h2>Diseños<br /><em>recientes.</em></h2></div><p>Una muestra de los trabajos del estudio. Puedes traer una referencia para tu cita.</p></div>
      <div className={`gallery-grid gallery-grid-${Math.min(gal.length, 3)}`}>{gal.map((g, i) => <figure className={`gallery-item gallery-item-${i % 3}`} key={g.id}><img src={g.url} alt={g.title || "Diseño de uñas"} loading="lazy" /><figcaption>{!g.title || g.title.toLowerCase() === "images" || /^[a-f0-9-]{20,}$/i.test(g.title) ? "Diseño de uñas" : g.title}</figcaption></figure>)}</div></section>}
    <section className="booking-section" id="reservar"><div className="booking-copy"><p className="eyebrow">Reservas</p><h2>Agenda<br />tu cita.</h2><p>Elige el servicio y el horario que prefieras. Las citas se atienden de lunes a sábado.</p><div className="booking-hours"><span>Horario del estudio</span><strong>Lun – sáb · 9:00 a. m. – 6:00 p. m.</strong></div></div>
    <form className="booking-form" onSubmit={book}>
      <label htmlFor="booking-service">Servicio</label><select id="booking-service" required value={f.svc} aria-invalid={!!errors.svc} onChange={e => { set("svc", e.target.value); set("h", null); }}>{svcs.map(s => <option key={s.id} value={s.id}>{s.name} · {s.minutes} min · {cop(s.price)}</option>)}</select>
      {errors.svc && <p className="field-error">{errors.svc}</p>}
      <label htmlFor="booking-tech">Manicurista</label><select id="booking-tech" value={f.tech} aria-invalid={!!errors.tech} onChange={e => { set("tech", e.target.value); set("h", null); }}><option value="">Cualquiera disponible</option>{techs.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      {errors.tech && <p className="field-error">{errors.tech}</p>}
      <label htmlFor="booking-date">Fecha</label><input id="booking-date" type="date" required aria-invalid={!!errors.date} value={f.date} min={new Date(Date.now() - 5 * 36e5).toISOString().slice(0, 10)} onChange={e => { set("date", e.target.value); set("h", null); }} />
      {errors.date && <p className="field-error">{errors.date}</p>}
      {f.date && <div className="booking-slots" role="group" aria-label="Horarios disponibles" aria-invalid={!!errors.slot}>{HRS.map(h => <button type="button" key={h} className={f.h === h ? "selected" : ""} disabled={!free(h)} onClick={() => set("h", h)}>{h}:00</button>)}
        {errors.slot && <p className="field-error slot-error" role="alert">{errors.slot}</p>}
        {HRS.every(h => !free(h)) && <p className="form-note">No hay horarios disponibles ese día. Prueba otra fecha o servicio.</p>}</div>}
      <div className="booking-fields"><div><label htmlFor="booking-name">Tu nombre</label><input id="booking-name" placeholder="¿Cómo te llamas?" required minLength={2} maxLength={80} autoComplete="name" aria-invalid={!!errors.name} aria-describedby={errors.name ? "booking-name-error" : undefined} value={f.name} onChange={e => set("name", e.target.value.replace(/[^\p{L}\p{M}\s.'’-]/gu, ""))} />
          {errors.name && <p className="field-error" id="booking-name-error">{errors.name}</p>}</div>
        <div><label htmlFor="booking-phone-country">WhatsApp</label><div className="phone-input-group">
          <select id="booking-phone-country" aria-label="País del WhatsApp" value={phoneCountry} onChange={e => { setPhoneCountry(e.target.value); setErrors(p => ({ ...p, phone: "" })); }}>
            {PHONE_COUNTRIES.map(({ country, name, callingCode }) => <option key={country} value={country}>{name} (+{callingCode})</option>)}
          </select>
          <input id="booking-phone" type="tel" placeholder="Número local" inputMode="tel" autoComplete="tel-national" required maxLength={25} aria-label="Número de WhatsApp" aria-invalid={!!errors.phone} aria-describedby={errors.phone ? "booking-phone-error" : undefined} value={f.phone} onChange={e => set("phone", e.target.value)} />
        </div>
          {errors.phone && <p className="field-error" id="booking-phone-error">{errors.phone}</p>}
          <p className="form-note phone-hint">El prefijo internacional se añade según el país elegido.</p></div></div>
      <label htmlFor="booking-notes">¿Algo que debamos saber? <span className="optional">(opcional)</span></label><textarea id="booking-notes" rows="2" maxLength={300} placeholder="Notas, alergias o un diseño de referencia" value={f.notes} onChange={e => set("notes", e.target.value)} />
      {errors.notes && <p className="field-error">{errors.notes}</p>}
      <button className="button-primary booking-submit" type="submit" disabled={wait}>{wait ? "Confirmando…" : "Confirmar cita"} <span>↗</span></button>
      {msg?.err && <div className="msg error-msg" role="alert">No se pudo reservar: {msg.err}</div>}
      {msg?.ok && <div className="msg success-msg">¡Listo! Tu cita quedó registrada con {msg.r.tech}. <a href={`https://wa.me/${cfg.whatsapp}?text=${encodeURIComponent(msg.txt)}`} target="_blank" rel="noreferrer">Avisar por WhatsApp ↗</a></div>}
      <p className="form-note">Tus datos se usan únicamente para gestionar tu cita.</p>
    </form></section>
    <footer className="site-footer"><a className="brand" href="/">lumi<span>nails</span></a><span>Lumi Nails Studio · Envigado, Antioquia</span></footer>
  </div>);
}
