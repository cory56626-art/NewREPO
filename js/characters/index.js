// The roster. Add a character file here and it shows up everywhere.
import steve from './steve.js';
import goku from './goku.js';
import naruto from './naruto.js';
import luffy from './luffy.js';
import { shade, svgImage } from '../core.js';

export const ROSTER = [steve, goku, naruto, luffy];
export const COMING_SOON = 2;

for (const ch of ROSTER) {
  ch.backLook = {};
  for (const k in ch.look) ch.backLook[k] = ch.look[k].startsWith('#') ? shade(ch.look[k], -0.28) : ch.look[k];
  for (const a of [...ch.abilities, ch.ult]) a.img = svgImage(a.icon);
  for (const [k, d] of Object.entries(ch.moves)) d.id = k;
}

export const byId = id => ROSTER.find(c => c.id === id) || ROSTER[0];
