export const isMac = /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);

const MAC: Record<string, string> = { mod: '⌘', shift: '⇧', alt: '⌥', del: '⌫' };
const WIN: Record<string, string> = { mod: 'Ctrl', shift: 'Shift', alt: 'Alt', del: 'Del' };

/** 'mod+shift+Z' becomes '⇧⌘Z' on a Mac and 'Ctrl+Shift+Z' elsewhere. */
export function formatShortcut(shortcut: string) {
  // The lookbehind keeps a literal plus key, as in 'mod++'.
  const parts = shortcut.split(/(?<=[^+])\+/);
  if (!isMac) return parts.map((part) => WIN[part] ?? part).join('+');
  // Apple lists modifiers as option, shift, command.
  const order = ['alt', 'shift', 'mod'];
  const mods = order.filter((mod) => parts.includes(mod));
  const keys = parts.filter((part) => !order.includes(part));
  return [...mods, ...keys].map((part) => MAC[part] ?? part).join('');
}
