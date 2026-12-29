import "./styles/tokens.css";
import "./styles/base.css";
import { createRoot } from "react-dom/client";
import { App } from "./App.jsx";
import { GuestApp } from "./views/Guest/GuestApp.jsx";

export function isGuestPath(pathname = window.location.pathname) {
  return pathname === "/guest" || pathname.startsWith("/guest/");
}

const rootElement = document.getElementById("root");
if (rootElement) {
  createRoot(rootElement).render(isGuestPath() ? <GuestApp /> : <App />);
}
