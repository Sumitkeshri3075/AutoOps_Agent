import fs from "fs";
import path from "path";
const DIR = path.join(process.cwd(), "data");
const FILE = path.join(DIR, "incidents.json");
const read = () => { try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { return {}; } };
const write = (d) => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(d, null, 2)); };
export const listInc = () => Object.values(read()).sort((a, b) => b.createdAt - a.createdAt);
export const getInc = (id) => read()[id] || null;
export const createInc = (inc) => { const d = read(); d[inc.id] = inc; write(d); return inc; };
export const patchInc = (id, p) => { const d = read(); if (!d[id]) return; Object.assign(d[id], p); write(d); };
export const addEvent = (id, e) => {
  const d = read(); if (!d[id]) return;
  d[id].events.push({ n: d[id].events.length + 1, ts: Date.now(), ...e }); write(d);
};
