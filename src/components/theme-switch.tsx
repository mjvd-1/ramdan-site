"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

export type Theme = "light" | "dark" | "system";
const KEY = "ramdan-theme";

/** Runs in <head> before the page paints, so a saved dark choice never flashes white. */
export const themeBootScript = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

function apply(theme: Theme) {
  const root = document.documentElement;
  if (theme === "system") delete root.dataset.theme;
  else root.dataset.theme = theme;
  try {
    if (theme === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {}
}

const OPTIONS: { value: Theme; label: string; Icon: typeof Sun }[] = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
];

/** Light / Dark / System switch, drawn for the navy sidebar. */
export default function ThemeSwitch() {
  const [theme, setTheme] = useState<Theme>("system");

  useEffect(() => {
    const t = document.documentElement.dataset.theme;
    setTheme(t === "light" || t === "dark" ? t : "system");
  }, []);

  return (
    <div role="radiogroup" aria-label="Colour theme" className="grid grid-cols-3 gap-1 rounded-md bg-white/10 p-1">
      {OPTIONS.map(({ value, label, Icon }) => {
        const on = theme === value;
        return (
          <button key={value} type="button" role="radio" aria-checked={on} title={`${label} theme`}
            onClick={() => { setTheme(value); apply(value); }}
            className={`flex items-center justify-center gap-1 rounded px-1.5 py-1 text-xs font-semibold transition-colors ${on ? "bg-white text-brand" : "text-[#c9d3e8] hover:bg-white/10 hover:text-white"}`}>
            <Icon size={13} /> {label}
          </button>
        );
      })}
    </div>
  );
}
