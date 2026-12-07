import React from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
import Home from "./Home.jsx";
import Admin from "./Admin.jsx";
import { ForgotPassword, ResetPassword } from "./PasswordRecovery.jsx";
class Err extends React.Component {
  state = { e: null };
  static getDerivedStateFromError(e) { return { e }; }
  render() { return this.state.e ? <pre style={{ padding: 20, color: "#b00020", whiteSpace: "pre-wrap" }}>Error: {String(this.state.e.message)}</pre> : this.props.children; }
}
const page = location.pathname === "/forgot-password" ? <ForgotPassword />
  : location.pathname === "/reset-password" ? <ResetPassword />
    : location.pathname.startsWith("/admin") ? <Admin /> : <Home />;
createRoot(document.getElementById("root")).render(<Err><main>{page}</main></Err>);
