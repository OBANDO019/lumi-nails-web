import { useState } from "react";
import { api } from "./api.js";

function RecoveryFrame({ eyebrow, title, description, children }) {
  return <div className="recovery-page">
    <a className="brand recovery-brand" href="/">lumi<span>nails</span></a>
    <section className="recovery-card">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p className="recovery-description">{description}</p>
      {children}
    </section>
    <a className="recovery-back" href="/">← Volver al sitio</a>
  </div>;
}

function Feedback({ value }) {
  return value && <p className={`recovery-feedback ${value.type}`} role="status">{value.text}</p>;
}

export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [sending, setSending] = useState(false);

  const submit = async event => {
    event.preventDefault();
    setSending(true);
    setFeedback(null);
    try {
      const result = await api("/forgot-password", { method: "POST", body: { email } });
      setFeedback({ type: "success", text: result.message });
    } catch (error) {
      setFeedback({ type: "error", text: error.message });
    } finally {
      setSending(false);
    }
  };

  return <RecoveryFrame eyebrow="Acceso al equipo" title="Recupera tu contraseña" description="Escribe el correo de tu cuenta y te enviaremos un enlace para crear una nueva.">
    <form className="recovery-form" onSubmit={submit}>
      <label htmlFor="recovery-email">Correo electrónico</label>
      <input id="recovery-email" type="email" autoComplete="email" maxLength="254" required value={email}
        onChange={event => setEmail(event.target.value)} placeholder="tu@correo.com" />
      <Feedback value={feedback} />
      <button className="button-primary" type="submit" disabled={sending}>{sending ? "Enviando..." : "Enviar enlace"}</button>
    </form>
    <p className="recovery-footnote">El enlace de recuperación vence en 30 minutos.</p>
  </RecoveryFrame>;
}

export function ResetPassword() {
  const token = new URLSearchParams(window.location.search).get("token") || "";
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [saving, setSaving] = useState(false);
  const [finished, setFinished] = useState(false);

  const submit = async event => {
    event.preventDefault();
    if (password.length < 8 || password.length > 128) {
      setFeedback({ type: "error", text: "La contraseña debe tener entre 8 y 128 caracteres." });
      return;
    }
    if (password !== confirmation) {
      setFeedback({ type: "error", text: "Las contraseñas no coinciden." });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await api("/reset-password", { method: "POST", body: { token, password } });
      setFinished(true);
      setPassword("");
      setConfirmation("");
    } catch (error) {
      setFeedback({ type: "error", text: error.message });
    } finally {
      setSaving(false);
    }
  };

  return <RecoveryFrame eyebrow="Acceso al equipo" title={finished ? "Contraseña actualizada" : "Crea una nueva contraseña"}
    description={finished ? "Tu contraseña ya está lista. Inicia sesión con ella para volver a tu espacio de trabajo." : "Elige una contraseña segura para proteger tu cuenta."}>
    {!token ? <p className="recovery-feedback error">Este enlace no es válido. Solicita uno nuevo para continuar.</p>
      : finished ? <a className="button-primary recovery-cta" href="/admin">Volver a iniciar sesión</a>
        : <form className="recovery-form" onSubmit={submit}>
          <label htmlFor="new-password">Nueva contraseña</label>
          <input id="new-password" type={visible ? "text" : "password"} autoComplete="new-password" minLength="8" maxLength="128" required value={password}
            onChange={event => setPassword(event.target.value)} />
          <label htmlFor="confirm-password">Confirma la contraseña</label>
          <input id="confirm-password" type={visible ? "text" : "password"} autoComplete="new-password" minLength="8" maxLength="128" required value={confirmation}
            onChange={event => setConfirmation(event.target.value)} />
          <button className="password-toggle recovery-toggle" type="button" onClick={() => setVisible(value => !value)}>{visible ? "Ocultar contraseñas" : "Mostrar contraseñas"}</button>
          <p className="recovery-footnote">Usa al menos 8 caracteres.</p>
          <Feedback value={feedback} />
          <button className="button-primary" type="submit" disabled={saving}>{saving ? "Guardando..." : "Guardar contraseña"}</button>
        </form>}
  </RecoveryFrame>;
}
