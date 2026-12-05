import { createRoot } from "react-dom/client";
import "@fontsource-variable/dm-sans";
import { App } from "./App";
try {
  const p = JSON.parse(localStorage.getItem("fluency.preferences") ?? "{}");
  if (["light", "dark", "system"].includes(p.theme))
    document.documentElement.dataset.theme = p.theme;
} catch {
  /* Use the system theme until IndexedDB opens. */
}
createRoot(document.getElementById("root")!).render(<App />);
