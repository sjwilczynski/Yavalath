import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../tailwind.css";
import "./styles/animations.css";
import AppProviders from "./AppProviders";

const root = document.getElementById("root");
if (!root) throw new Error("No #root element found");

createRoot(root).render(
  <StrictMode>
    <AppProviders />
  </StrictMode>,
);
