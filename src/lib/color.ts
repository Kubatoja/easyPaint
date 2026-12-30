/** Toolbar palette. The order matches the number keys 1-9 and 0. */
export const PALETTE = [
  { name: 'Red', value: '#ff3b30' },
  { name: 'Orange', value: '#ff9500' },
  { name: 'Yellow', value: '#ffcc00' },
  { name: 'Green', value: '#34c759' },
  { name: 'Light blue', value: '#32ade6' },
  { name: 'Blue', value: '#007aff' },
  { name: 'Purple', value: '#af52de' },
  { name: 'Black', value: '#000000' },
  { name: 'Gray', value: '#8e8e93' },
  { name: 'White', value: '#ffffff' },
];

export interface Hsv {
  h: number;
  s: number;
  v: number;
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number) {
  return '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}

export function hexToHsv(hex: string): Hsv {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d + 6) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return { h: h * 60, s: max ? d / max : 0, v: max };
}

export function hsvToHex({ h, s, v }: Hsv) {
  function channel(n: number) {
    const k = (n + h / 60) % 6;
    return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255;
  }
  return rgbToHex(channel(5), channel(3), channel(1));
}

/** Accepts 'f00', '#ff0000' and similar; returns null for anything else. */
export function parseHex(input: string) {
  const raw = input.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(raw)) return '#' + raw.replace(/./g, '$&$&');
  return /^[0-9a-f]{6}$/.test(raw) ? '#' + raw : null;
}

/** Plate color that keeps text of the given color readable. */
export function contrastPlate(hex: string) {
  const [r, g, b] = hexToRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 165 ? '#1c1c1e' : '#ffffff';
}
