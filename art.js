/* Drawings and palette. "g" is the main shape colour, "d" the detail colour, "k" the tile colour showing through. */
(function (root) {
'use strict';
const C = { paper: '#F9EEDB', ink: '#222236', spice: '#8C3626', saffron: '#D3A040', cobalt: '#245569', emerald: '#317048', dune: '#DEC894', foam: '#E7D7B3',
  kasbah: '#A48A5F', terracotta: '#B97440', rust: '#A65028', rose: '#CB9076', indigo: '#222236', plum: '#4C3240' };
const duo = { spice: ['paper','saffron'], saffron: ['indigo','spice'], cobalt: ['paper','saffron'], emerald: ['paper','saffron'], dune: ['spice','indigo'], foam: ['cobalt','rust'],
  kasbah: ['indigo','foam'], terracotta: ['paper','indigo'], rust: ['paper','saffron'], rose: ['indigo','spice'], indigo: ['saffron','rose'], plum: ['rose','saffron'] };
const star8 = (x, y, r) => { let p = ''; for (let i = 0; i < 16; i++) { const a = Math.PI * i / 8, q = i % 2 ? r * .765 : r; p += (i ? 'L' : 'M') + (x + q * Math.sin(a)).toFixed(1) + ' ' + (y - q * Math.cos(a)).toFixed(1); } return p + 'Z'; };
const dots = (cls, r, pts) => pts.map(([x, y]) => `<circle class="${cls}" cx="${x}" cy="${y}" r="${r}"/>`).join('');
const G = {
  star: `<path class="g" d="${star8(24,24,17)}"/><path class="k" d="${star8(24,24,11)}"/><path class="d" d="${star8(24,24,7)}"/>`,
  bowl: `<path class="d" d="M10 22c3-8 9-11 14-11s11 3 14 11z"/><path class="g" d="M6 22h36c0 9-5 15-11 17v2H17v-2C11 37 6 31 6 22z"/><path class="k" d="M12 27h24l-1.200 3H13.200z"/>`,
  mug: `<path class="g" d="M9 15h24v20a5 5 0 0 1-5 5H14a5 5 0 0 1-5-5z"/><path class="gs" d="M33 20h3a5 5 0 0 1 0 12h-3"/><path class="ds" d="M16 11c-2-3 2-4 0-7M25 11c-2-3 2-4 0-7"/>`,
  jar: `<rect class="d" x="14" y="6" width="20" height="6" rx="1.500"/><path class="g" d="M13 14h22c3 2 4 4 4 7v17a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4V21c0-3 1-5 4-7z"/><path class="k" d="M14 23h20v11H14z"/><path class="d" d="${star8(24,28.5,4)}"/>`,
  milk: `<path class="g" d="M17 5h14v7l5 8v19a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V20l5-8z"/><path class="d" d="M12 24h24v10H12z"/><path class="k" d="M17 9h14v2H17z"/>`,
  tub: `<path class="d" d="M12 16c2-8 7-10 12-10s8 5 12 10z"/><rect class="g" x="7" y="16" width="34" height="6" rx="2"/><path class="g" d="M10 24h28l-3 17H13z"/><path class="k" d="M12.500 29h23l-.800 5H13.300z"/>`,
  crock: `<rect class="d" x="16" y="5" width="16" height="5" rx="2"/><path class="g" d="M14 11h20c6 5 7 10 7 15 0 7-3 12-7 16H14c-4-4-7-9-7-16 0-5 1-10 7-15z"/><path class="k" d="M8 22h32v2H8zM8 31h32v2H8z"/>${dots('d',2,[[14,27.500],[24,27.500],[34,27.500]])}`,
  egg: `<path class="g" d="M24 5c8 0 14 13 14 22a14 14 0 0 1-28 0C10 18 16 5 24 5z"/><circle class="d" cx="24" cy="28" r="7.500"/>`,
  bread: `<path class="g" d="M14 8h20c7 0 9 9 4 12v18a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3V20C5 17 7 8 14 8z"/>${dots('d',1.8,[[18,18],[28,16],[23,24],[32,25],[17,31],[27,33]])}`,
  beans: `<path class="g" d="M12 9c7-4 13 3 10 9-2 4-3 5-2 8-6 4-14-1-14-8 0-4 2-7 6-9z"/><path class="d" d="M31 13c7-1 11 5 9 11-2 5-6 6-8 10-6 0-10-5-8-11 1-5 3-9 7-10z"/><path class="g" d="M14 30c5-2 9 2 13 3 3 1 4 6 1 8-5 4-14 3-17-2-2-4 0-8 3-9z"/>`,
  leaf: `<path class="g" d="M40 6C20 5 8 14 8 28c0 4 1 6 3 9C27 40 41 30 40 6z"/><path class="ks" d="M33 14 9 42M27 20v10M20 27v8M27 20h-9"/>`,
  fish: `<path class="g" d="M4 24C10 14 24 10 33 21l10-8v22l-10-8C24 38 10 34 4 24z"/><circle class="k" cx="13" cy="22" r="2"/><path class="ds" d="M20 17c3 4 3 10 0 14M26 18c2 4 2 8 0 12"/>`,
  can: `<path class="g" d="M10 12h28v25c0 3-6 5-14 5s-14-2-14-5z"/><ellipse class="d" cx="24" cy="11" rx="14" ry="5"/><path class="k" d="M10 21c4 3 24 3 28 0v11c-4 3-24 3-28 0z"/><path class="d" d="${star8(24,28,4)}"/>`,
  nut: `<path class="g" d="M24 5c11 0 17 9 17 19S34 43 24 43 7 34 7 24 13 5 24 5z"/><path class="ks" d="M24 7v34M18 12c-5 3 1 6-4 9s2 6-1 9 3 4 4 7M30 12c5 3-1 6 4 9s-2 6 1 9-3 4-4 7"/>`,
  seeds: [[14,14,-30],[28,11,20],[36,24,70],[22,24,0],[11,30,40],[29,34,-35],[18,38,80]].map(([x,y,a],i)=>`<path class="${i%3?'g':'d'}" transform="translate(${x} ${y}) rotate(${a})" d="M0-6c4 3 4 8 0 11-4-3-4-8 0-11z"/>`).join(''),
  butter: `<path class="g" d="M6 20 14 12h28l-6 8z"/><path class="g" d="M6 22h29v13H6z"/><path class="d" d="M37 21l6-7v12l-6 8z"/><path class="ks" d="M14 22v13M22 22v13"/>`,
  spoon: `<path class="d" d="M8 14c0-6 16-6 16 0 0 1 0 2-1 3H9c-1-1-1-2-1-3z"/><path class="g" d="M5 17h22c0 6-4 10-9 10l22 13c2 1 1 4-2 3L14 27C9 26 5 22 5 17z"/>`,
  stick: `<g transform="rotate(35 24 24)"><rect class="g" x="13" y="5" width="8" height="38" rx="4"/><path class="ks" d="M17 9v30"/><rect class="d" x="25" y="8" width="8" height="33" rx="4"/><path class="ks" d="M29 12v25"/></g>`,
  bottle: `<rect class="d" x="20" y="4" width="8" height="6" rx="1"/><path class="g" d="M20 11h8v8c5 2 7 5 7 9v12a3 3 0 0 1-3 3H16a3 3 0 0 1-3-3V28c0-4 2-7 7-9z"/><path class="k" d="M16 28h16v9H16z"/><path class="d" d="M24 29c4 3 3 7 0 7s-4-4 0-7z"/>`,
  apple: `<path class="g" d="M24 15c5-4 16-3 16 9 0 10-7 19-12 18-3-1-5-1-8 0C15 43 8 34 8 24c0-12 11-13 16-9z"/><path class="d" d="M25 12c0-6 4-8 9-8 0 5-4 8-9 8z"/><path class="ks" d="M14 22c1-2 2-3 4-3"/>`,
  banana: `<path class="g" d="M34 5l5 2c4 18-8 35-29 35-3 0-4-4-1-5C25 33 33 22 34 5z"/><path class="ks" d="M34 11c1 14-9 25-24 28"/>`,
  berries: `<path class="d" d="M20 12c2-6 8-8 14-7-1 5-6 9-14 7z"/>${dots('g',8.5,[[16,21],[32,21],[24,34]])}<path class="k" d="${star8(16,20,3.5)}"/><path class="k" d="${star8(32,20,3.5)}"/><path class="k" d="${star8(24,33,3.5)}"/>`,
  potato: `<path class="g" d="M13 12c8-7 22-4 27 6 5 11-3 21-14 22C14 42 4 36 5 26c1-6 4-10 8-14z"/>${dots('d',1.8,[[17,19],[28,16],[34,25],[22,28],[14,30],[29,34]])}`,
  pumpkin: `<path class="d" d="M22 13c0-5 1-8 6-9l1 4c-3 1-3 3-3 5z"/><path class="g" d="M24 13c6-3 19 0 19 14S32 43 24 41C16 43 5 41 5 27s13-17 19-14z"/><path class="ks" d="M24 14v26M16 15c-5 8-5 17 0 25M32 15c5 8 5 17 0 25"/>`,
  onion: `<path class="d" d="M20 5c2 3 2 5 4 8 2-3 2-5 5-8-1 4 0 7 1 9H19c1-3 2-6 1-9z"/><path class="g" d="M20 14h8c8 3 14 8 14 15 0 8-8 13-18 13S6 37 6 29c0-7 6-12 14-15z"/><path class="ks" d="M24 15v26M19 16c-7 7-7 17-1 24M29 16c7 7 7 17 1 24"/>`,
  carrot: `<path class="d" d="M30 15c-1-6 1-9 4-11 1 3 1 5 0 8 3-3 6-3 10-2-2 4-5 6-11 8z"/><path class="g" d="M19 17c5-5 14 3 11 9C26 34 15 41 6 43c-1 0-2-1-1-2 2-9 8-19 14-24z"/><path class="ks" d="M15 23l5 4M11 31l4 3"/>`,
  drumstick: `<path class="g" d="M18 9c9-7 24 0 23 12-1 9-10 13-17 11l-3 1-4-5v-3c-4-5-4-12 1-16z"/><path class="d" d="M16 28l4 4-7 6c1 4-5 6-6 2-4 0-2-6 1-6z"/><path class="ks" d="M24 13c5-2 11 1 11 7"/>`,
  shaker: `<path class="d" d="M15 14c0-13 18-13 18 0z"/><path class="g" d="M14 16h20l3 25a2 2 0 0 1-2 2H13a2 2 0 0 1-2-2z"/>${dots('k',1.4,[[20,10],[24,8.500],[28,10]])}<path class="k" d="M16 24h16l1 10H15z"/>`,
  wave: `<path class="gs w" d="M5 16c6-6 12-6 19 0s13 6 19 0"/><path class="ds w" d="M5 25c6-6 12-6 19 0s13 6 19 0"/><path class="gs w" d="M5 34c6-6 12-6 19 0s13 6 19 0"/>`
};
const NAMES = Object.keys(G), COLORS = Object.keys(duo);
function tile(food, url) {
  const c = duo[food.color] ? food.color : 'foam', [g, d] = duo[c];
  if (url) return `<span class="sw" style="--k:${C[c]}"><img src="${url}" alt=""></span>`;
  return `<span class="sw" style="--k:${C[c]};--g:${C[g]};--d:${C[d]}"><svg viewBox="0 0 48 48" aria-hidden="true">${G[food.glyph] || G.star}</svg></span>`;
}
root.ART = { C, G, NAMES, COLORS, duo, tile, star8 };
})(typeof window !== 'undefined' ? window : globalThis);
