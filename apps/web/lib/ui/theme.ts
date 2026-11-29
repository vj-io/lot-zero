// Theme persistence (UI-R6.1): `data-theme` on <html>, choice in localStorage and a cookie.
// THEME_SCRIPT runs in <head> before first paint so a stored choice never flashes.

export type Theme = 'haunted' | 'lights';
export const THEME_KEY = 'lotzero.theme';
export const THEME_COOKIE = 'lotzero-theme';

export const THEME_SCRIPT = `(function(){try{var t=null;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}if(!t){var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=([^;]*)/);if(m)t=decodeURIComponent(m[1])}if(t==="lights"||t==="haunted")document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;

export function readTheme(): Theme {
  if (typeof document === 'undefined') return 'haunted';
  return document.documentElement.getAttribute('data-theme') === 'lights' ? 'lights' : 'haunted';
}

export function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute('data-theme', theme);
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // storage blocked (private mode): the cookie below still persists the choice
  }
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; SameSite=Lax`;
}
