import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { CadShell } from "./cad/CadShell";
import "./styles.css";

declare global {
  interface Window {
    studioCadDesktop?: {
      prompt(message: string, initialValue: string): string | null;
    };
  }
}

const desktop = window.studioCadDesktop;
if (desktop) {
  window.prompt = (message = "", initialValue = "") => desktop.prompt(message, initialValue);
}

const root = document.getElementById("root");
if (!root) throw new Error("#root missing");

createRoot(root).render(
  <StrictMode>
    <CadShell />
  </StrictMode>,
);
