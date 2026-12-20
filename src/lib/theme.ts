/**
 * Light and dark appearance. Dark is the brand default; a visitor's choice is kept in localStorage
 * under one key and never sent anywhere. The attribute is set before first paint by THEME_SCRIPT.
 */
export type Theme = "dark" | "light";

export const THEME_KEY = "vagalab-theme";

/** Canvas colours for the browser chrome (meta theme-color); mirror --bg-primary in globals.css. */
export const THEME_COLOR: Record<Theme, string> = { dark: "#0B0C0E", light: "#FAF9F6" };

export const THEME_SCRIPT = `try{if(localStorage.getItem("${THEME_KEY}")==="light")document.documentElement.dataset.theme="light"}catch{}`;
