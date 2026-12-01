// Die 16 Markerfarben von DaVinci Resolve. id ist der Name in der Markerdatei.
export const FARBEN = [
  ['Blue', 'Blau', '#2d8fe6'], ['Cyan', 'Cyan', '#15c9cc'], ['Green', 'Grün', '#1fb83f'], ['Yellow', 'Gelb', '#f0a51e'],
  ['Red', 'Rot', '#e8412c'], ['Pink', 'Pink', '#ff6fd0'], ['Purple', 'Violett', '#a659f5'], ['Fuchsia', 'Fuchsia', '#cf3d80'],
  ['Rose', 'Rosé', '#ffa1b9'], ['Lavender', 'Lavendel', '#a89bd0'], ['Sky', 'Himmel', '#92e2fd'], ['Mint', 'Mint', '#72db00'],
  ['Lemon', 'Zitrone', '#dce95a'], ['Sand', 'Sand', '#c4915e'], ['Cocoa', 'Kakao', '#8a6a5a'], ['Cream', 'Creme', '#f5ebe1'],
].map(([id, name, hex]) => ({ id, name, hex }));
const I = Object.fromEntries(FARBEN.map(f => [f.id, f]));
export const farbe = id => I[id] || I.Blue;
