// engine/clock.ts
var SEASONS = ["spring", "summer", "autumn", "winter"];
var DAY = 24 * 60;
var SEASON_DAYS = 15;
var YEAR_DAYS = SEASON_DAYS * 4;
var ramp = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)));
var lightAt = (hour) => Math.min(ramp(5, 7.5, hour), 1 - ramp(18.5, 21, hour));
var momentAt = (minutes) => {
  const index = Math.floor(minutes / DAY), hour = (minutes - index * DAY) / 60;
  return {
    day: index + 1,
    hour,
    light: lightAt(hour),
    season: SEASONS[Math.floor(index / SEASON_DAYS) % 4],
    year: Math.floor(index / YEAR_DAYS) + 1
  };
};

// engine/rng.ts
var mix = (h) => {
  h = Math.imul(h ^ h >>> 16, 73244475);
  h = Math.imul(h ^ h >>> 13, 859157353);
  return (h ^ h >>> 16) >>> 0;
};
var hash = (seed, ...n) => {
  let h = mix(seed + 2654435769);
  for (const k of n) h = mix(h ^ (k | 0) + 2654435769);
  return h / 4294967296;
};
var fade = (t) => t * t * (3 - 2 * t);
var noise = (seed, x, y) => {
  const i = Math.floor(x), j = Math.floor(y), u = fade(x - i), v = fade(y - j);
  const a = hash(seed, i, j), b = hash(seed, i + 1, j), c2 = hash(seed, i, j + 1), d = hash(seed, i + 1, j + 1);
  return (a + (b - a) * u) * (1 - v) + (c2 + (d - c2) * u) * v;
};
var fbm = (seed, x, y, octaves = 4) => {
  let sum = 0, size = 0.5, total = 0;
  for (let k = 0; k < octaves; k++) {
    sum += noise(seed + k * 101, x, y) * size;
    total += size;
    size /= 2;
    x *= 2;
    y *= 2;
  }
  return sum / total;
};

// engine/island.ts
var SIZE = 32;
var smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
var inland = (s, x, y) => {
  const a = (x / s.size - 0.5) * 2, b = (y / s.size - 0.5) * 2;
  const coast = 0.76 + (fbm(s.seed, a * 1.9 + 9, b * 1.9 + 9) - 0.5) * 0.75;
  return Math.min(coast - Math.hypot(a, b), (0.92 - Math.max(Math.abs(a), Math.abs(b))) * 2);
};
var mountainAt = (s, x, y) => {
  const d = Math.hypot(x - s.peak.x, y - s.peak.y) / s.size;
  const rough = (fbm(s.seed + 7, x * 0.45, y * 0.45, 3) - 0.5) * 0.1;
  return Math.max(0, 1 - (d + rough) / 0.2);
};
var streamDistance = (s, x, y) => {
  let best = Infinity;
  for (let i = 1; i < s.stream.length; i++) {
    const a = s.stream[i - 1], b = s.stream[i];
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, y - a.y - dy * t));
  }
  return best;
};
var heightAt = (s, x, y) => {
  const land = inland(s, x, y);
  if (land <= 0) return land * 100 * (1 + 5 * smooth(0.62, 1, Math.hypot(x / s.size - 0.5, y / s.size - 0.5) * 2));
  const m = mountainAt(s, x, y);
  const hills = fbm(s.seed + 3, x * 0.16, y * 0.16, 2) * 14 * smooth(0.12, 0.5, land);
  const peak = Math.pow(m, 1.35) * 190 * (0.72 + 0.56 * fbm(s.seed + 5, x * 0.6, y * 0.6, 3)) * smooth(0, 0.2, land);
  return 0.6 + 9 * smooth(0.02, 0.3, land) + hills + peak;
};
var classify = (s, x, y) => {
  const land = inland(s, x, y);
  if (land < -0.14) return "sea";
  if (land < 0) return "shallow";
  if (mountainAt(s, x, y) > 0.16) return "rock";
  if (streamDistance(s, x, y) < 0.5) return "stream";
  if (land < 0.11) return "sand";
  return fbm(s.seed + 11, x * 0.17, y * 0.17, 3) > 0.5 ? "jungle" : "grass";
};
var terrainAt = (i, x, y) => x < 0 || y < 0 || x >= i.size || y >= i.size ? "sea" : i.tiles[Math.floor(y) * i.size + Math.floor(x)];
var COST = { sand: 1, grass: 1, jungle: 1.4, stream: 3 };
var walkable = (t) => COST[t] !== void 0;
var makeIsland = (seed, size = SIZE) => {
  const peak = { x: size * (0.33 + hash(seed, 1) * 0.08), y: size * (0.33 + hash(seed, 2) * 0.08) };
  const shape = { size, seed, peak, stream: [] };
  const side = hash(seed, 3) < 0.5 ? 1 : -1;
  const angle = Math.PI / 4 + side * (0.75 + hash(seed, 4) * 0.3);
  const stream = [];
  for (let d = size * 0.09; d < size; d += 0.8) {
    const bend = Math.sin(d * 0.55 + hash(seed, 5) * 6) * 1.1;
    const p = { x: peak.x + Math.cos(angle) * d - Math.sin(angle) * bend, y: peak.y + Math.sin(angle) * d + Math.cos(angle) * bend };
    stream.push(p);
    if (inland(shape, p.x, p.y) < -0.03) break;
  }
  shape.stream = stream;
  const tiles = Array.from({ length: size * size }, (_, i) => classify(shape, i % size + 0.5, Math.floor(i / size) + 0.5));
  const island = { ...shape, tiles, camp: { x: 0, y: 0 } };
  let best = -Infinity;
  for (let y = 3; y < size - 3; y++) for (let x = 3; x < size - 3; x++) {
    let room2 = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const t = terrainAt(island, x + dx, y + dy);
      room2 += t === "grass" ? 1 : t === "sand" ? 0.9 : t === "jungle" ? 0.8 : -2;
    }
    const score = room2 - Math.hypot(x - size * 0.6, y - size * 0.6) * 1.2;
    if (score > best) {
      best = score;
      island.camp = { x, y };
    }
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++)
    if (tiles[y * size + x] === "jungle" && Math.hypot(x - island.camp.x, y - island.camp.y) < 4.3) tiles[y * size + x] = "grass";
  return island;
};

// engine/cast.ts
var WORD = {
  prudent: ["prudente", "prudente"],
  impulsive: ["impulsivo", "impulsiva"],
  generous: ["generoso", "generosa"],
  selfish: ["algo ego\xEDsta", "algo ego\xEDsta"],
  bossy: ["mand\xF3n", "mandona"],
  joker: ["bromista", "bromista"],
  fearful: ["miedoso", "miedosa"],
  curious: ["curioso", "curiosa"],
  stubborn: ["terco", "terca"],
  calm: ["tranquilo", "tranquila"],
  proud: ["orgulloso", "orgullosa"],
  caring: ["cuidador", "cuidadora"]
};
var VOICE = {
  prudent: "Piensa antes de hablar y avisa de lo que puede salir mal.",
  impulsive: "Habla deprisa y con exclamaciones.",
  generous: "Ofrece ayuda antes de que se la pidan.",
  selfish: "Pregunta siempre qu\xE9 gana.",
  bossy: "Da \xF3rdenes cortas.",
  joker: "Hace un chiste de todo.",
  fearful: "Duda y pregunta si es seguro.",
  curious: "Hace muchas preguntas.",
  stubborn: "Repite lo suyo hasta que le dan la raz\xF3n.",
  calm: "Pocas palabras y sin prisa.",
  proud: "Presume un poco de todo lo que hace.",
  caring: "Pregunta a los dem\xE1s c\xF3mo est\xE1n."
};
var SECRETS = [
  "huye de unas deudas",
  "no sabe leer",
  "tuvo un barco y lo perdi\xF3 jugando",
  "dej\xF3 a su hermano en el puerto",
  "viajaba con un nombre falso",
  "fue cocinero de un ministro y lo echaron",
  "tiene miedo a la oscuridad",
  "rob\xF3 el abrigo que lleva",
  "escrib\xEDa cartas a alguien que nunca contest\xF3",
  "se subi\xF3 al barco equivocado",
  "gan\xF3 un premio y no se lo dijo a nadie",
  "prometi\xF3 volver y no quiere",
  "cantaba en un teatro",
  "no ha visto nunca la nieve",
  "sabe d\xF3nde se hundi\xF3 otro barco",
  "se escap\xF3 de su propia boda"
];
var CHILD_SECRETS = ["tiene un cangrejo escondido", "sabe subir al faro por fuera", "habla con las gaviotas", "guarda una botella con un mapa", "quiere ver qu\xE9 hay detr\xE1s del mar", "enterr\xF3 un tesoro y no se acuerda de d\xF3nde"];
var first = (id, name, woman, age, traits, genes, words, secret, voice) => ({ id, name, woman, age, traits, genes, words, secret, voice, mark: 0 });
var FIRST = [
  first("marta", "Marta", true, 41, ["bossy", "prudent", "proud"], { skin: 0.2, hair: 2, cut: 3, top: 0 }, "mandona, prudente y orgullosa", "Decidi\xF3 zarpar aunque avisaban de tormenta.", "Da \xF3rdenes cortas. Casi nunca dice gracias."),
  first("leo", "Leo", false, 29, ["joker", "fearful", "selfish"], { skin: 0.35, hair: 1, cut: 2, top: 1 }, "bromista, miedoso y algo ego\xEDsta", "Esconde una lata de melocotones.", "Bromea cuando tiene miedo. Habla de comida."),
  first("iris", "Iris", true, 34, ["caring", "calm", "stubborn"], { skin: 0.65, hair: 0, cut: 1, top: 2 }, "cuidadora, tranquila y terca", "No termin\xF3 la carrera de medicina.", "Amable y precisa. Pregunta por la salud."),
  first("bruno", "Bruno", false, 63, ["proud", "stubborn", "generous"], { skin: 0.25, hair: 1, cut: 4, top: 3 }, "orgulloso, terco y generoso", "Ve cada vez peor y no lo cuenta.", "Viejo marino, seco. Compara todo con el mar."),
  first("noa", "Noa", true, 19, ["curious", "impulsive", "generous"], { skin: 0.1, hair: 3, cut: 0, top: 4 }, "curiosa, impulsiva y generosa", "Subi\xF3 al barco escapando de su casa.", "Joven, entusiasta, con preguntas y exclamaciones."),
  first("teo", "Teo", false, 38, ["calm", "caring", "prudent"], { skin: 0.8, hair: 0, cut: 5, top: 5 }, "tranquilo, cuidador y prudente", "Sabe hacer un barco y no quiere irse.", "Muy pocas palabras. A veces solo una.")
];
var firstOf = (id) => FIRST.find((f) => f.id === id);
var natureOf = (p) => {
  const known2 = firstOf(p.id);
  if (known2) return known2;
  const [a, b, c2] = p.traits.map((t) => WORD[t][p.woman ? 1 : 0]), list = p.parents?.length ? CHILD_SECRETS : SECRETS;
  return { traits: p.traits, words: c2 ? `${a}, ${b} y ${c2}` : `${a} y ${b}`, secret: `${list[p.mark % list.length].replace(/^./, (x) => x.toUpperCase())}.`, voice: VOICE[p.traits[0]] };
};
var pairKey = (a, b) => a < b ? `${a}|${b}` : `${b}|${a}`;

// engine/world.ts
var NEEDS = ["hunger", "thirst", "sleep", "health", "spirit"];
var usable = (b) => !!b && b.level >= 1 && !b.damaged;
var inWork = (b) => b.done < 1 && !b.idle;
var ageOf = (w, p) => Math.floor((w.minute - p.born) / LIFE_YEAR);
var GROWN = 14;
var grown = (w) => w.people.filter((p) => ageOf(w, p) >= GROWN);
var built = (w, kind) => w.buildings.some((b) => b.kind === kind && usable(b));
var LIFE_YEAR = SEASON_DAYS * DAY;

// engine/nature.ts
var YIELD = {
  tree: { stock: "wood", days: 12 },
  berries: { stock: "food", days: 7 },
  rock: { stock: "stone", days: 25 },
  fish: { stock: "food", days: 0 },
  herbs: { stock: "medicine", days: 8 },
  fibre: { stock: "fibre", days: 6 },
  stream: { stock: "water", days: 0 }
};
var isWet = (weather) => weather === "rain" || weather === "storm";

// engine/site.ts
var FULL = { tree: 8, berries: 4, rock: 30, fish: 12, herbs: 3, fibre: 5, stream: 1 };
var CAMP = [
  ["store", -1, -3],
  ["cabin", -3, -1],
  ["workshop", -3, -4],
  ["infirmary", 2, -4],
  ["shelter", -3, 2],
  ["well", 3, -1],
  ["garden", 1, 4],
  ["rack", 3, 2],
  ["torch", -1, 2],
  ["torch", 2, 0],
  ["torch", 0, -2]
];
var LOTS = 4;
var ROOMY = [3, 2];
var HOUSES = ["store", "cabin", "workshop", "infirmary", "shelter", "garden"];
var GIVES = { tree: "tree", fig: "tree", bush: "berries", boulder: "rock", palm: "fibre", reeds: "fibre", fern: "herbs" };
var makeSite = (island) => {
  const n = island.size, c2 = island.camp, id = (x, y) => y * n + x, fire = { x: c2.x + 0.5, y: c2.y + 0.5 };
  const at2 = (x, y) => terrainAt(island, x, y);
  const tiles = island.tiles.map((t, i) => ({ t, x: i % n, y: Math.floor(i / n) }));
  const blocked = /* @__PURE__ */ new Set([id(c2.x, c2.y)]);
  const open = (x, y) => x >= 0 && y >= 0 && x < n && y < n && walkable(at2(x, y)) && !blocked.has(id(x, y));
  const flood = () => {
    const seen = /* @__PURE__ */ new Set(), todo = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (open(c2.x + dx, c2.y + dy) && !todo.length) {
      todo.push({ x: c2.x + dx, y: c2.y + dy });
      seen.add(id(c2.x + dx, c2.y + dy));
    }
    while (todo.length) {
      const p = todo.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (open(p.x + dx, p.y + dy) && !seen.has(id(p.x + dx, p.y + dy))) {
        seen.add(id(p.x + dx, p.y + dy));
        todo.push({ x: p.x + dx, y: p.y + dy });
      }
    }
    return seen;
  };
  let reach = flood();
  const can = (x, y) => reach.has(id(Math.floor(x), Math.floor(y)));
  const near = (t, x, y) => [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([a, b]) => ({ x: x + a, y: y + b })).find((p) => at2(p.x, p.y) === t);
  const away = (p) => Math.hypot(p.x - c2.x, p.y - c2.y);
  const placed = [{ kind: "fire", ...fire, tile: c2 }];
  const place = (kind, tile, x = tile.x + 0.5, y = tile.y + 0.5) => {
    placed.push({ kind, x, y, tile });
    if (kind !== "torch" && kind !== "signal") blocked.add(id(tile.x, tile.y));
  };
  for (const [kind, dx, dy] of CAMP) {
    const want = { x: c2.x + dx, y: c2.y + dy }, fits = (x, y) => open(x, y) && at2(x, y) !== "stream";
    if (fits(want.x, want.y)) {
      place(kind, want);
      continue;
    }
    const big = HOUSES.includes(kind) ? 2 : 1;
    const spot = tiles.filter((p) => fits(p.x, p.y) && can(p.x, p.y) && away(p) >= (big === 2 ? 2.5 : 1.5) && placed.every((b) => Math.max(Math.abs(b.tile.x - p.x), Math.abs(b.tile.y - p.y)) >= big)).sort((a, b) => Math.hypot(a.x - want.x, a.y - want.y) - Math.hypot(b.x - want.x, b.y - want.y))[0];
    if (spot) place(kind, spot);
  }
  reach = flood();
  const shore = tiles.filter((p) => p.t === "sand" && near("shallow", p.x, p.y) && can(p.x, p.y));
  const cape = shore.toSorted((a, b) => b.x - b.y - (a.x - a.y))[0] ?? c2;
  place("lighthouse", cape, cape.x + 0.3, cape.y + 0.5);
  const front = shore.filter((p) => at2(p.x, p.y + 1) === "shallow" && open(p.x, p.y)), slipTo = (p) => Math.hypot(p.x - c2.x + 2, p.y - c2.y - 6);
  const slip = front.toSorted((a, b) => slipTo(a) - slipTo(b))[0] ?? shore.find((p) => open(p.x, p.y)) ?? c2;
  place("boat", slip, slip.x + 0.5, slip.y + 0.6);
  reach = flood();
  const sands = tiles.filter((p) => p.t === "sand" && can(p.x, p.y) && at2(p.x + 1, p.y) === "sand" && away(p) < 12).sort((a, b) => b.x + b.y - (a.x + a.y) || a.x - b.x);
  const sign = sands.find((p) => Math.hypot(p.x - slip.x, p.y - slip.y) > 3) ?? sands[0] ?? slip;
  place("signal", sign, sign.x + 0.9, sign.y + 0.5);
  const landings = shore.filter((p) => can(p.x, p.y) && Math.hypot(p.x - sign.x, p.y - sign.y) > 2 && Math.hypot(p.x - slip.x, p.y - slip.y) > 2).sort((a, b) => Math.abs(away(a) - 7) - Math.abs(away(b) - 7) || b.x + b.y - (a.x + a.y));
  const beach = landings[0] ?? sign, wet = near("shallow", beach.x, beach.y) ?? beach;
  const landing = tiles.filter((p) => can(p.x, p.y) && p.t !== "stream").sort((a, b) => Math.hypot(a.x - beach.x, a.y - beach.y) - Math.hypot(b.x - beach.x, b.y - beach.y)).slice(0, 6).map((p) => ({ x: p.x + 0.5, y: p.y + 0.5 }));
  const slots = placed.map(({ kind, x, y, tile }) => ({
    kind,
    x,
    y,
    tile: id(tile.x, tile.y),
    stands: [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([dx, dy]) => ({ x: tile.x + dx + 0.5, y: tile.y + dy + 0.5 })).filter((p) => can(p.x, p.y) && at2(p.x, p.y) !== "stream").slice(0, 3)
  }));
  const store = slots.find((s) => s.kind === "store"), drop = store.stands[0];
  const spread = (list, count, gap) => {
    const out2 = [];
    for (const p of list) if (out2.length < count && out2.every((q) => Math.hypot(q.x - p.x, q.y - p.y) >= gap)) out2.push(p);
    return out2;
  };
  const sources = [];
  const mid = (p) => ({ x: p.x + 0.5, y: p.y + 0.5 });
  const close = (a, b) => away(a) - away(b);
  const banks = shore.filter((p) => can(p.x, p.y)).sort(close);
  for (const p of spread(banks, 6, 3)) sources.push({ kind: "fish", ...mid(near("shallow", p.x, p.y)), stand: mid(p), full: FULL.fish });
  for (const p of spread(tiles.filter((p2) => p2.t !== "stream" && can(p2.x, p2.y) && near("stream", p2.x, p2.y)).sort(close), 3, 2)) sources.push({ kind: "stream", ...mid(near("stream", p.x, p.y)), stand: mid(p), full: FULL.stream });
  const edge = spread(tiles.filter((p) => p.t === "grass" && near("jungle", p.x, p.y) && can(p.x, p.y)).sort(close), 8, 2).map(mid);
  const ends = [...slots.filter((s) => s.kind !== "torch" && s.stands[0]).map((s) => s.stands[0]), ...sources.slice(0, 8).map((s) => s.stand), ...edge];
  const wear = lanes(island, reach, fire, ends);
  const plants = [], built2 = slots.map((s) => ({ x: s.x, y: s.y }));
  const standBy = (x, y) => {
    const toward = Math.atan2(fire.y - y, fire.x - x);
    for (const turn of [0, 0.8, -0.8, 1.6, -1.6, Math.PI]) {
      const p = { x: x + Math.cos(toward + turn) * 0.62, y: y + Math.sin(toward + turn) * 0.62 };
      if (can(p.x, p.y) && at2(p.x, p.y) !== "stream") return p;
    }
    return null;
  };
  const put = (kind, x, y, k) => {
    const gives = GIVES[kind], stand = gives ? standBy(x, y) : null;
    plants.push({ kind, x, y, variant: Math.floor(hash(island.seed + 60, k) * 4), phase: hash(island.seed + 61, k) * 6, source: gives && stand ? sources.length : null });
    if (gives && stand) sources.push({ kind: gives, x, y, stand, full: FULL[gives] });
  };
  const taken = (x, y, space) => built2.some((b) => Math.hypot(b.x - x, b.y - y) < space) || ends.some((s) => Math.hypot(s.x - x, s.y - y) < 0.55) || wear(x, y) > 0.45;
  for (const { t, x, y } of tiles) for (let k = 0; k < 4; k++) {
    const key = id(x, y) * 4 + k, h = hash(island.seed + 40, key), px = x + 0.1 + hash(island.seed + 41, key) * 0.8, py = y + 0.1 + hash(island.seed + 42, key) * 0.8;
    const water = streamDistance(island, px, py), far = Math.hypot(px - c2.x, py - c2.y), rock = mountainAt(island, px, py);
    if (t === "stream" || t === "sea" || t === "shallow") continue;
    if (water < 0.75) {
      if (water > 0.45 && rock < 0.05 && h < 0.2) put("reeds", px, py, key);
      continue;
    }
    if (taken(px, py, t === "jungle" ? 1.9 : 1.3)) continue;
    const covers = px + py > c2.x + c2.y + 1 && Math.abs(px - py - (c2.x - c2.y)) < 8 && far < 9;
    if (t === "jungle" && rock < 0.12) {
      if (k < 2) {
        if (h < 0.78 && !covers) put(h < 0.17 ? "fig" : h < 0.33 ? "palm" : "tree", px, py, key);
      } else if (h < 0.5) put(h < 0.3 ? "fern" : "bush", px, py, key);
    } else if (t === "grass") {
      if (k === 0 && h < 0.1 && far > 5.5 && !covers) put(h < 0.04 ? "palm" : "tree", px, py, key);
      else if (k === 1 && h < 0.16) put(h < 0.06 ? "fern" : "bush", px, py, key);
      else if (k === 2 && h < 0.03) put("boulder", px, py, key);
    } else if (t === "sand") {
      const inner = near("grass", x, y) ?? near("jungle", x, y);
      if (k === 0 && inner && h < 0.42 && !covers) put("palm", px, py, key);
      else if (k === 1 && h < 0.05) put("log", px, py, key);
      else if (k === 2 && h < 0.06) put("boulder", px, py, key);
      else if (k === 3 && inner && h < 0.12) put("bush", px, py, key);
    } else if (t === "rock") {
      const foot = [[1, 0], [0, 1], [-1, 0], [0, -1]].some(([a, b]) => can(x + a, y + b));
      if (k === 0 && foot) {
        const q = [[1, 0], [0, 1], [-1, 0], [0, -1]].find(([a, b]) => can(x + a, y + b));
        put("boulder", x + 0.5 + q[0] * 0.42, y + 0.5 + q[1] * 0.42, key);
      } else if (rock < 0.5 && h < 0.13) put(rock < 0.3 && h < 0.05 ? "bush" : "boulder", px, py, key);
    }
  }
  const around = (r, a) => ({ x: fire.x + Math.cos(a) * r, y: fire.y + Math.sin(a) * r });
  const tower = slots.find((s) => s.kind === "lighthouse"), seaward = near("shallow", cape.x, cape.y) ?? cape, lookout = tower.stands[0] ?? mid(beach);
  const beds = [], dry = (p) => can(p.x, p.y) && at2(p.x, p.y) !== "stream";
  for (const [dx, dy] of [[-1.6, 0.9], [-1.75, 2.3], [-0.75, 3.3], [-0.3, 1.9], [1.25, 2.4], [2.9, 0.75], [-3.1, 0.6], [2.2, 3.1], [-2.2, -1.4], [1.9, -1.6], [-2.6, 3.7], [0.6, 3.6]]) {
    const want = { x: fire.x + dx, y: fire.y + dy }, free = (p) => dry(p) && beds.every((b) => Math.hypot(b.x - p.x, b.y - p.y) > 1.2);
    beds.push(free(want) ? want : tiles.map(mid).filter((p) => free(p) && Math.hypot(p.x - fire.x, p.y - fire.y) > 1.5).sort((a, b) => Math.hypot(a.x - want.x, a.y - want.y) - Math.hypot(b.x - want.x, b.y - want.y))[0] ?? want);
  }
  const yard = tiles.filter((p) => p.t === "grass" && can(p.x, p.y)).map(mid).filter((p) => Math.hypot(p.x - fire.x, p.y - fire.y) > 4 && wear(p.x, p.y) < 0.3 && plants.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > 0.6) && slots.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > 1.4)).sort((a, b) => Math.hypot(a.x - fire.x, a.y - fire.y) - Math.hypot(b.x - fire.x, b.y - fire.y));
  const heart = yard.find((p) => yard.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) < 2.6).length >= 9) ?? yard[0] ?? fire, graves = yard.toSorted((a, b) => Math.hypot(a.x - heart.x, a.y - heart.y) - Math.hypot(b.x - heart.x, b.y - heart.y)).slice(0, 12);
  const bedside = beds.map((b) => [[0.55, 0.25], [-0.55, 0.25], [0, 0.6], [0, -0.6]].map(([x, y]) => ({ x: b.x + x, y: b.y + y })).find(dry) ?? b);
  const off = (list, x, y, r) => list.every((q) => Math.hypot(q.x - x, q.y - y) >= r);
  const add = (kind, p, x = p.x + 0.5, y = p.y + 0.5) => {
    slots.push({ kind, x, y, tile: id(p.x, p.y), stands: [[0, 1], [1, 0], [-1, 0], [0, -1]].map(([a, b]) => ({ x: p.x + a + 0.5, y: p.y + b + 0.5 })).filter((q) => can(q.x, q.y) && at2(q.x, q.y) !== "stream") });
  };
  const wade = shore.filter((p) => at2(p.x, p.y + 1) === "shallow" && can(p.x, p.y) && off(slots, p.x + 0.5, p.y + 0.5, 2) && off(landing, p.x + 0.5, p.y + 0.5, 1)).sort((a, b) => slipTo(a) - slipTo(b))[0];
  if (wade) add("pier", wade, wade.x + 0.5, wade.y + 0.9);
  const trunks = plants.filter((p) => p.source !== null || ["palm", "tree", "fig", "boulder"].includes(p.kind));
  const mark = tiles.filter((p) => p.t === "grass" && can(p.x, p.y) && away(p) >= 2 && away(p) < 9 && [[0.5, 0.5, 1.2], [0.5, 0.5, 0.8]].some(([x, y, r]) => off(slots, p.x + x, p.y + y, r)) && off(beds, p.x + 0.5, p.y + 0.5, 0.8) && off(graves, p.x + 0.5, p.y + 0.5, 0.9) && off(trunks, p.x + 0.5, p.y + 0.5, 0.7)).sort((a, b) => wear(a.x + 0.5, a.y + 0.5) - wear(b.x + 0.5, b.y + 0.5) > 0.4 ? 1 : wear(b.x + 0.5, b.y + 0.5) - wear(a.x + 0.5, a.y + 0.5) > 0.4 ? -1 : close(a, b))[0];
  if (mark) add("totem", mark);
  const yards = tiles.filter((p) => (p.t === "grass" || p.t === "sand") && can(p.x, p.y) && away(p) >= 2.5 && away(p) <= 12 && [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].every(([a, b]) => can(p.x + a, p.y + b) && at2(p.x + a, p.y + b) !== "stream") && off(slots, p.x + 0.5, p.y + 0.5, 1.9) && off([...beds, ...landing], p.x + 0.5, p.y + 0.5, 1.1) && off(graves, p.x + 0.5, p.y + 0.5, 1.2) && off(sources.map((s) => s.stand), p.x + 0.5, p.y + 0.5, 0.9) && off(trunks, p.x + 0.5, p.y + 0.5, 0.95)).sort(close);
  let lots = 0;
  for (const gap of ROOMY) for (const p of yards) if (lots < LOTS && slots.every((s) => s.kind !== "lot" && !HOUSES.includes(s.kind) || Math.max(Math.abs(s.x - 0.5 - p.x), Math.abs(s.y - 0.5 - p.y)) >= gap)) {
    add("lot", p);
    lots++;
  }
  return {
    beds,
    bedside,
    graves,
    island,
    slots,
    plants,
    sources,
    blocked,
    wear,
    fire,
    drop,
    landing,
    wreck: { x: (beach.x + wet.x) / 2 + 0.5, y: (beach.y + wet.y) / 2 + 0.5 },
    seats: [...Array.from({ length: 8 }, (_, i) => around(1.12, i / 8 * Math.PI * 2 + 0.2)), ...Array.from({ length: 16 }, (_, i) => around(1.75, i / 16 * Math.PI * 2 + 0.6)).filter(dry)].slice(0, 12),
    watch: around(1.25, -0.5),
    lookout,
    lookFace: Math.atan2(seaward.x + 0.5 - lookout.x, seaward.y + 0.5 - lookout.y)
  };
};
var lanes = (island, reach, fire, ends) => {
  const n = island.size, fine2 = 4, m = n * fine2, worn = new Float32Array(m * m), steps = /* @__PURE__ */ new Map();
  const start = Math.floor(fire.y) * n + Math.floor(fire.x), queue = [start];
  steps.set(start, start);
  for (let i = 0; i < queue.length; i++) {
    const k = queue[i], x = k % n, y = Math.floor(k / n);
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const q = (y + dy) * n + x + dx;
      if (steps.has(q) || !reach.has(q) || dx && dy && (!reach.has(y * n + x + dx) || !reach.has((y + dy) * n + x))) continue;
      steps.set(q, k);
      queue.push(q);
    }
  }
  for (const end of ends) {
    let k = Math.floor(end.y) * n + Math.floor(end.x);
    while (steps.has(k) && steps.get(k) !== k) {
      const b = steps.get(k), ax = k % n, ay = Math.floor(k / n), bx = b % n, by = Math.floor(b / n);
      for (let j = 0; j <= 6; j++) {
        const x = (ax + (bx - ax) * j / 6 + 0.5) * fine2, y = (ay + (by - ay) * j / 6 + 0.5) * fine2;
        for (let v = Math.floor(y - 2); v <= y + 2; v++) for (let u = Math.floor(x - 2); u <= x + 2; u++) {
          if (u < 0 || v < 0 || u >= m || v >= m) continue;
          const d = 1.15 - Math.hypot(u + 0.5 - x, v + 0.5 - y) / 1.9;
          if (d > worn[v * m + u]) worn[v * m + u] = d;
        }
      }
      k = b;
    }
  }
  return (x, y) => {
    const u = Math.min(m - 1.01, Math.max(0, x * fine2 - 0.5)), v = Math.min(m - 1.01, Math.max(0, y * fine2 - 0.5)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * m + i;
    const lane = (worn[k] * (1 - a) + worn[k + 1] * a) * (1 - b) + (worn[k + m] * (1 - a) + (worn[k + m + 1] ?? 0) * a) * b;
    return Math.max(lane, 1.5 - Math.hypot(x - fire.x, y - fire.y) / 1.9);
  };
};

// engine/weather.ts
var WEATHERS = ["clear", "cloudy", "rain", "storm", "fog"];
var SPELL = 6 * 60;
var ODDS = {
  spring: [50, 22, 19, 4, 5],
  summer: [66, 17, 8, 7, 2],
  autumn: [36, 25, 22, 9, 8],
  winter: [40, 26, 18, 7, 9]
};
var weatherAt = (seed, minutes) => {
  let r = hash(seed + 77, Math.floor(minutes / SPELL)) * 100;
  const odds = ODDS[momentAt(minutes).season];
  for (let i = 0; i < odds.length; i++) if ((r -= odds[i]) < 0) return WEATHERS[i];
  return "clear";
};

// viewer/math.ts
var mul = (a, b) => {
  const o = new Float32Array(16);
  for (let c2 = 0; c2 < 16; c2 += 4) for (let r = 0; r < 4; r++) o[c2 + r] = a[r] * b[c2] + a[4 + r] * b[c2 + 1] + a[8 + r] * b[c2 + 2] + a[12 + r] * b[c2 + 3];
  return o;
};
var move = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
var scale = (x, y, z) => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]);
var turnX = (a) => {
  const c2 = Math.cos(a), s = Math.sin(a);
  return new Float32Array([1, 0, 0, 0, 0, c2, s, 0, 0, -s, c2, 0, 0, 0, 0, 1]);
};
var turnY = (a) => {
  const c2 = Math.cos(a), s = Math.sin(a);
  return new Float32Array([c2, 0, -s, 0, 0, 1, 0, 0, s, 0, c2, 0, 0, 0, 0, 1]);
};
var turnZ = (a) => {
  const c2 = Math.cos(a), s = Math.sin(a);
  return new Float32Array([c2, s, 0, 0, -s, c2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
};
var sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
var dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
var cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
var unit = (v) => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
var lerp = (a, b, t) => {
  const k = Math.min(1, Math.max(0, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
};
var lookAt = (eye, target) => {
  const z = unit(sub(eye, target)), x = unit(cross([0, 1, 0], z)), y = cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
};
var perspective = (fov, aspect, near, far) => {
  const k = 1 / Math.tan(fov / 2);
  return new Float32Array([k / aspect, 0, 0, 0, 0, k, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
};
var orthographic = (half, near, far) => new Float32Array([1 / half, 0, 0, 0, 0, 1 / half, 0, 0, 0, 0, -2 / (far - near), 0, 0, 0, -(far + near) / (far - near), 1]);
var onScreen = (cam, p) => {
  const at2 = (r) => cam[r] * p[0] + cam[4 + r] * p[1] + cam[8 + r] * p[2] + cam[12 + r];
  const w = at2(3);
  return w <= 0 ? null : { x: at2(0) / w / 2 + 0.5, y: 0.5 - at2(1) / w / 2 };
};

// viewer/animals.ts
var boar = (b, m, t) => {
  const s = Math.sin(t * 8) * 0.05;
  for (const x of [-0.09, 0.09]) for (const z of [-0.15, 0.15]) b.rod(m, [x, 0.16, z], [x, 0.03, z + (x * z > 0 ? s : -s)], 0.035, "#4a342b");
  b.put("sphere", m, 0, 0.24, 0, 0.16, 0.15, 0.27, "#7a5644");
  b.put("sphere", m, 0, 0.33, -0.02, 0.05, 0.08, 0.22, "#4a342b");
  b.put("sphere", m, 0, 0.24, 0.27, 0.11, 0.11, 0.13, "#8a6450");
  b.put("cyl", m, 0, 0.22, 0.37, 0.05, 0.05, 0.05, "#d99a88", turnX(Math.PI / 2));
  for (const x of [-1, 1]) {
    b.put("sphere", m, x * 0.08, 0.35, 0.24, 0.035, 0.05, 0.02, "#5e4234");
    b.put("blob", m, x * 0.06, 0.28, 0.375, 0.014, 0.018, 0.01, "#1d1518");
    b.rod(m, [x * 0.06, 0.18, 0.36], [x * 0.08, 0.23, 0.4], 0.01, "#fff6df");
  }
  b.rod(m, [0, 0.3, -0.26], [Math.sin(t * 6) * 0.04, 0.24, -0.33], 0.012, "#4a342b");
};
var crab = (b, m, t) => {
  const s = Math.sin(t * 12) * 0.012;
  b.put("sphere", m, 0, 0.065, 0, 0.085, 0.045, 0.06, "#ec6a4a");
  for (const x of [-1, 1]) {
    for (let k = 0; k < 3; k++) b.rod(m, [x * 0.06, 0.06, (k - 1) * 0.035], [x * 0.13, 0.01, (k - 1) * 0.055 + (k % 2 ? s : -s)], 0.01, "#d4502f");
    b.rod(m, [x * 0.07, 0.06, 0.04], [x * 0.11, 0.09 + s, 0.09], 0.014, "#d4502f");
    b.put("sphere", m, x * 0.11, 0.11 + s, 0.1, 0.03, 0.03, 0.022, "#f58564");
    b.rod(m, [x * 0.025, 0.09, 0.04], [x * 0.03, 0.135, 0.045], 7e-3, "#d4502f");
    b.put("blob", m, x * 0.03, 0.14, 0.05, 0.014, 0.014, 0.014, "#1d1518");
  }
};
var gull = (b, m, t) => {
  const flap = Math.sin(t * 6) * (Math.sin(t * 0.7) > 0 ? 0.55 : 0.12);
  b.put("sphere", m, 0, 0, 0, 0.07, 0.06, 0.17, "#ffffff");
  b.put("sphere", m, 0, 0.05, 0.16, 0.05, 0.05, 0.055, "#ffffff");
  b.put("cone", m, 0, 0.045, 0.2, 0.018, 0.07, 0.018, "#f5a83a", turnX(Math.PI / 2));
  b.put("box", m, 0, 0, -0.19, 0.045, 0.01, 0.06, "#e6edf0");
  for (const s of [-1, 1]) {
    b.put("blob", m, s * 0.028, 0.06, 0.2, 9e-3, 0.011, 9e-3, "#1d1518");
    const inner = mul(m, mul(move(s * 0.05, 0.02, 0), turnZ(s * (0.25 + flap))));
    b.put("blob", inner, s * 0.14, 0, 0, 0.15, 0.014, 0.07, "#e3ebef");
    const outer = mul(inner, mul(move(s * 0.27, 0, 0), turnZ(-s * (0.45 - flap * 0.4))));
    b.put("blob", outer, s * 0.11, 0, -0.02, 0.13, 0.011, 0.05, "#cdd8de");
    b.put("blob", outer, s * 0.22, 0, -0.03, 0.05, 0.01, 0.03, "#454f59");
  }
};
var fish = (b, m) => {
  b.put("sphere", m, 0, 0, 0, 0.045, 0.065, 0.14, "#6fb6cc");
  b.put("sphere", m, 0, -0.02, 0.01, 0.043, 0.05, 0.12, "#e4f4f6");
  b.put("cone", m, 0, 0, -0.2, 0.015, 0.1, 0.07, "#4a95ae", turnX(Math.PI / 2));
  for (const s of [-1, 1]) b.put("blob", m, s * 0.036, 0.015, 0.09, 0.012, 0.014, 0.014, "#1d1518");
};
var makeAnimals = (island, relief) => {
  const n = island.size, of = (...kinds) => island.tiles.flatMap((k, i) => kinds.includes(k) ? [{ x: i % n, y: Math.floor(i / n) }] : []);
  const pickAt = (list, k) => list[Math.floor(hash(island.seed + 90, k) * list.length)];
  const sand = of("sand"), water = of("shallow"), open = of("grass").filter((p) => Math.hypot(p.x - island.camp.x, p.y - island.camp.y) > 5);
  const crabs = Array.from({ length: 14 }, (_, k) => pickAt(sand, k)), boars = open.length ? [pickAt(open, 71), pickAt(open, 72)] : [];
  const dry = (x, y) => !["sea", "shallow", "rock"].includes(terrainAt(island, x, y));
  return (b, t, night, storm) => {
    crabs.forEach((c2, k) => {
      const a = t * 0.5 + k * 2, m = Math.sin(a) * 0.35, x = c2.x + 0.5 + m, y = c2.y + 0.5 - m;
      if (dry(x, y)) crab(b, mul(move(x, relief.at(x, y), y), turnY(Math.PI / 4 + k)), Math.cos(a) ** 2 > 0.3 ? t : 0);
    });
    if (!night) boars.forEach((c2, k) => {
      const a = t * 0.12 + k * 3, x = c2.x + 0.5 + Math.cos(a) * 1.4, y = c2.y + 0.5 + Math.sin(a) * 1.4;
      if (dry(x, y)) boar(b, mul(move(x, relief.at(x, y), y), turnY(-a)), t);
    });
    if (!night && !storm) for (let k = 0; k < 8; k++) {
      const a = t * (0.09 + hash(21, k) * 0.05) + k * 1.9, r = 8 + hash(22, k) * 8;
      gull(b, mul(mul(move(n / 2 + Math.cos(a) * r, 3.6 + hash(23, k) * 1.6 + Math.sin(t * 0.4 + k) * 0.4, n / 2 + Math.sin(a) * r), turnY(-a)), mul(turnZ(-0.3), scale(0.8, 0.8, 0.8))), t + k * 2);
    }
    for (let k = 0; k < 6; k++) {
      const c2 = t / 6 + k * 0.37, f = c2 % 1 * 6 / 0.9;
      if (f >= 1) continue;
      const q = pickAt(water, 200 + k * 1e3 + Math.floor(c2)), way = hash(24, k, Math.floor(c2)) * 6;
      fish(b, mul(mul(mul(move(q.x + 0.5, Math.sin(f * Math.PI) * 0.6 - 0.05, q.y + 0.5), turnY(way)), move(0, 0, (f - 0.5) * 0.8)), turnX((f - 0.5) * 2.2)));
    }
  };
};

// viewer/shapes.ts
var ball = (around, down, power) => {
  const vertices = [], indices = [];
  for (let j = 0; j <= down; j++) for (let i = 0; i <= around; i++) {
    const a = i / around * Math.PI * 2, b = j / down * Math.PI;
    const d = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)];
    const k = Math.pow(d.reduce((s, v) => s + Math.abs(v) ** power, 0), -1 / power);
    const p = d.map((v) => v * k);
    vertices.push(...p, ...unit(p.map((v) => Math.sign(v) * Math.abs(v) ** (power - 1))));
    if (j < down && i < around) {
      const s = j * (around + 1) + i;
      indices.push(s, s + 1, s + around + 1, s + 1, s + around + 2, s + around + 1);
    }
  }
  return { vertices, indices };
};
var tube = (around, top) => {
  const vertices = [], indices = [];
  for (let i = 0; i <= around; i++) {
    const a = i / around * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), n = unit([x, 1 - top, z]);
    vertices.push(x, 0, z, ...n, x * top, 1, z * top, ...n);
    if (i < around) {
      const s = i * 2;
      indices.push(s, s + 1, s + 2, s + 1, s + 3, s + 2);
    }
  }
  const c2 = vertices.length / 6;
  vertices.push(0, 1, 0, 0, 1, 0);
  for (let i = 0; i <= around; i++) {
    const a = i / around * Math.PI * 2;
    vertices.push(Math.cos(a) * top, 1, Math.sin(a) * top, 0, 1, 0);
    if (i < around) indices.push(c2, c2 + i + 2, c2 + i + 1);
  }
  return { vertices, indices };
};
var roof = (top) => {
  const vertices = [], indices = [], corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  corners.forEach((p, i) => {
    const q = corners[(i + 1) % 4], a = [p[0], 0, p[1]], b = [q[0], 0, q[1]], c2 = [q[0] * top, 1, q[1] * top], d = [p[0] * top, 1, p[1] * top];
    const n = unit(cross(sub(d, a), sub(b, a))), s = vertices.length / 6;
    for (const v of [a, b, c2, d]) vertices.push(...v, ...n);
    indices.push(s, s + 2, s + 1, s, s + 3, s + 2);
  });
  return { vertices, indices };
};
var SHAPES = {
  sphere: ball(28, 18, 2),
  /** Bola con menos caras, para plantas y piedras. */
  blob: ball(10, 7, 2),
  box: ball(24, 16, 7),
  cyl: tube(18, 1),
  taper: tube(18, 0.72),
  cone: tube(14, 0.02),
  roof: roof(0.55),
  peak: roof(0.01)
};
var SHAPE_NAMES = Object.keys(SHAPES);

// viewer/batch.ts
var FLOATS = 20;
var known = /* @__PURE__ */ new Map();
var hex = (s, sway = 0) => {
  const key = s + sway;
  let c2 = known.get(key);
  if (!c2) known.set(key, c2 = [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255, sway]);
  return c2;
};
var glow = (s) => hex(s, -1);
var blend = (a, b, t) => {
  const p = hex(a), q = hex(b);
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t, 0];
};
var Batch = class {
  data = Object.fromEntries(SHAPE_NAMES.map((k) => [k, []]));
  clear() {
    for (const k of SHAPE_NAMES) this.data[k].length = 0;
  }
  add(shape, m, color) {
    const c2 = typeof color === "string" ? hex(color) : color;
    this.data[shape].push(...m, c2[0], c2[1], c2[2], c2[3]);
  }
  /** Copia otra lista quitando lo de más arriba: `part` es la fracción de piezas que quedan, de abajo arriba. Así se ve crecer una obra. */
  grow(from, part) {
    const high = (k, i) => from.data[k][i + 13] + (k === "blob" ? 0.06 : 0);
    const heights = SHAPE_NAMES.flatMap((k) => {
      const out2 = [];
      for (let i = 0; i < from.data[k].length; i += FLOATS) out2.push(high(k, i));
      return out2;
    }).sort((a, b) => a - b), top = heights[Math.ceil(part * heights.length) - 1] ?? -Infinity;
    for (const k of SHAPE_NAMES) {
      const d = from.data[k];
      for (let i = 0; i < d.length; i += FLOATS) if (part >= 1 || high(k, i) <= top) for (let j = 0; j < FLOATS; j++) this.data[k].push(d[i + j]);
    }
  }
  /** Pone una pieza en (x, y, z) con su medio tamaño, dentro del sistema `m`. */
  put(shape, m, x, y, z, sx, sy, sz, color, turn) {
    const place = mul(m, move(x, y, z)), size = scale(sx, sy, sz);
    this.add(shape, mul(place, turn ? mul(turn, size) : size), color);
  }
  /** Barra redonda de `a` a `b`. */
  rod(m, a, b, radius, color, caps = true, shape = "cyl") {
    const d = sub(b, a), length = Math.hypot(...d), y = unit(d), x = unit(cross(Math.abs(y[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], y)), z = cross(x, y), r = radius;
    this.add(shape, mul(m, new Float32Array([x[0] * r, x[1] * r, x[2] * r, 0, y[0] * length, y[1] * length, y[2] * length, 0, z[0] * r, z[1] * r, z[2] * r, 0, a[0], a[1], a[2], 1])), color);
    if (caps) for (const p of [a, b]) this.put("blob", m, p[0], p[1], p[2], r, r, r, color);
  }
};
var Puffs = class {
  data = [];
  clear() {
    this.data.length = 0;
  }
  add(x, y, z, radius, color, alpha, solid = 0) {
    const c2 = typeof color === "string" ? hex(color) : color;
    this.data.push(x, y, z, radius, c2[0], c2[1], c2[2], alpha, solid);
  }
};

// viewer/buildings.ts
var shownOf = (b) => b.level > 1 && b.kind !== "totem" ? `${b.kind}2` : b.kind;
var POST = "#8a5f3e";
var PLANK = "#b98556";
var PALE = "#cfa06a";
var thatch = (b, m, y, w, d, tall, colors) => {
  const layers = 4;
  for (let k = 0; k < layers; k++) {
    const t = k / layers, last = k === layers - 1;
    b.put(last ? "peak" : "roof", m, 0, y + tall * t * 0.92, 0, w * (1 - t * 0.86), last ? tall * 0.36 : tall * 0.42, d * (1 - t * 0.86), colors[k % 2]);
  }
  for (let k = 0; k < 44; k++) {
    const side = k % 4, s = ((k >> 2) + 0.5) / 11 * 2 - 1, x = side < 2 ? side ? w : -w : s * w, z = side < 2 ? s * d : side === 2 ? d : -d;
    b.put("blob", m, x * 0.99, y + 5e-3 - hash(7, k) * 0.03, z * 0.99, side < 2 ? 0.03 : w * 0.085, 0.045, side < 2 ? d * 0.085 : 0.03, colors[k % 2]);
  }
};
var house = (b, m, { w, high, wall, roof: roof2, tall = 0.85 }) => {
  const d = w * 0.86;
  b.put("box", m, 0, 0.03, 0, w * 1.08, 0.06, d * 1.08, "#a9a59a");
  b.put("box", m, 0, high / 2, 0, w, high / 2 + 0.02, d, wall);
  for (let k = 1; k < 5; k++) {
    const y = high * k / 5;
    for (const s of [-1, 1]) {
      b.rod(m, [-w * 0.94, y, s * d * 0.985], [w * 0.94, y, s * d * 0.985], 0.018, wall, false);
      b.rod(m, [s * w * 0.985, y, -d * 0.94], [s * w * 0.985, y, d * 0.94], 0.018, wall, false);
    }
  }
  for (const s of [-1, 1]) for (const t of [-1, 1]) b.rod(m, [s * w * 0.97, 0, t * d * 0.97], [s * w * 0.97, high, t * d * 0.97], 0.055, POST);
  thatch(b, m, high - 0.04, w * 1.3, d * 1.34, tall, roof2);
  b.put("box", m, 0, 0.31, d, 0.2, 0.33, 0.025, POST);
  b.put("box", m, 0, 0.3, d + 0.015, 0.16, 0.3, 0.03, "#7a4b2c");
  b.put("sphere", m, 0.1, 0.3, d + 0.05, 0.024, 0.024, 0.024, "#ffd65c");
  b.put("blob", m, 0, 0.03, d + 0.2, 0.24, 0.035, 0.12, "#c2beb2");
};
var pane = (b, m, w, lit) => {
  const glass = lit ? glow("#ffdf86") : hex("#a7dbe6");
  b.put("box", m, w, 0.42, 0, 0.022, 0.18, 0.2, POST);
  b.put("box", m, w + 0.012, 0.42, 0, 0.022, 0.145, 0.165, glass);
  b.put("box", m, w + 0.02, 0.42, 0, 0.022, 0.15, 0.014, POST);
  b.put("box", m, w + 0.02, 0.42, 0, 0.022, 0.014, 0.17, POST);
};
var barrel = (b, m, x, z, r, h) => {
  b.put("cyl", m, x, 0, z, r, h, r, PLANK);
  for (const y of [0.2, 0.72]) b.put("cyl", m, x, h * y, z, r * 1.05, h * 0.08, r * 1.05, "#6f665c");
  b.put("cyl", m, x, h, z, r * 0.88, 0.012, r * 0.88, "#dcb27a");
};
var drawBuilding = (b, kind, m, night) => {
  if (kind === "shelter2") {
    b.put("box", m, 0, 0.03, 0, 0.86, 0.06, 0.8, "#a9a59a");
    b.put("box", m, 0, 0.3, 0, 0.74, 0.28, 0.7, "#c99a63");
    for (let k = 0; k < 7; k++) for (const s of [-1, 1]) b.rod(m, [s * 0.75, 0.04, -0.66 + k * 0.22], [s * 0.75, 0.58, -0.66 + k * 0.22], 0.045, k % 2 ? PLANK : POST);
    const leaf = ["#4b9e4f", "#5fb055", "#7cc460", "#3f9150"];
    for (const s of [-1, 1]) for (let r = 0; r < 6; r++) for (let q = 0; q < 8; q++) b.put("blob", m, s * (0.08 + r * 0.155), 1.12 - r * 0.125, -0.8 + q * 0.23 + r % 2 * 0.06, 0.16, 0.045, 0.16, hex(leaf[(r * 3 + q) % 4]), turnZ(-s * 0.68));
    b.rod(m, [0, 1.18, -0.95], [0, 1.18, 0.98], 0.04, PLANK);
    b.put("box", m, 0, 0.27, 0.71, 0.15, 0.24, 0.02, "#6b4630");
    for (const s of [-1, 1]) {
      b.rod(m, [s * 0.2, 1.36, 0.9], [-s * 0.12, 1.1, 0.9], 0.03, PLANK);
      b.put("box", m, s * 0.42, 0.36, 0.71, 0.1, 0.09, 0.02, night ? glow("#ffdf86") : "#7fb6c4");
    }
  } else if (kind === "store2") {
    house(b, m, { w: 0.8, high: 0.8, wall: "#b8a283", roof: ["#c9573f", "#b34a35"], tall: 0.8 });
    for (const x of [-0.62, 0.62]) b.put("cyl", m, x, 0.06, 0.74, 0.07, 0.75, 0.07, "#8f8d86");
    b.put("cyl", m, -0.98, 0, 0.35, 0.26, 0.85, 0.26, "#e2c48d");
    for (const y of [0.2, 0.55]) b.put("cyl", m, -0.98, y, 0.35, 0.27, 0.05, 0.27, "#6f665c");
    b.put("cone", m, -0.98, 0.85, 0.35, 0.33, 0.3, 0.33, "#c9573f");
    for (const [x, z] of [[0.3, 0.98], [0.52, 1.02], [0.41, 0.86]]) b.put("sphere", m, x, 0.1, z, 0.12, 0.13, 0.1, "#e9d3a2");
  } else if (kind === "well2") {
    drawBuilding(b, "well", m, night);
    b.put("box", m, 0.68, 0.14, 0.3, 0.24, 0.14, 0.34, "#a9ada9");
    b.put("box", m, 0.68, 0.285, 0.3, 0.19, 8e-3, 0.29, "#4bb9d6");
    for (const z of [-0.62, 0.66]) b.rod(m, [-0.62, 0, z], [-0.62, 0.86, z], 0.028, POST);
    b.rod(m, [-0.62, 0.8, -0.62], [-0.62, 0.8, 0.66], 8e-3, "#efe0c0", false);
    ["#fff6df", "#e8604f", "#6cc2b3", "#ffd65c"].forEach((c2, k) => b.put("box", m, -0.62, 0.64, -0.42 + k * 0.28, 0.012, 0.15, 0.1, c2));
  } else if (kind === "garden2") {
    drawBuilding(b, "garden", m, night);
    for (const [x, z, sx, sz] of [[0.84, 0, 0.09, 0.93], [0, 0.84, 0.93, 0.09]]) {
      b.put("box", m, x, 0.04, z, sx, 0.05, sz, "#a9ada9");
      b.put("box", m, x, 0.092, z, sx * 0.6, 6e-3, sz * 0.97, "#4bb9d6");
    }
    b.rod(m, [-0.4, 0, -0.45], [-0.4, 0.75, -0.45], 0.025, POST);
    b.rod(m, [-0.62, 0.55, -0.45], [-0.18, 0.55, -0.45], 0.022, POST);
    b.put("sphere", m, -0.4, 0.8, -0.45, 0.09, 0.09, 0.09, "#e9d3a2");
    b.put("cone", m, -0.4, 0.85, -0.45, 0.16, 0.12, 0.16, "#d9a845");
    b.put("box", m, -0.4, 0.5, -0.45, 0.11, 0.12, 0.05, "#e8604f");
  } else if (kind === "cabin2") {
    house(b, m, { w: 0.82, high: 0.78, wall: "#b4b8b4", roof: ["#5f7f93", "#527084"], tall: 0.85 });
    pane(b, m, 0.82, night);
    const wall = 0.82 * 0.86;
    for (let r = 0; r < 5; r++) for (let k = 0; k < 7; k++) {
      const x = -0.7 + k * 0.23 + r % 2 * 0.06, y = 0.14 + r * 0.14;
      if (Math.abs(x) > 0.24 || y > 0.62) b.put("blob", m, x, y, wall, 0.09, 0.055, 0.025, ["#c6cac5", "#a3a8a5", "#d3d5cf"][(k + r) % 3]);
      if (Math.abs(x) > 0.25) b.put("blob", m, 0.82, y, x * 0.9, 0.025, 0.055, 0.085, ["#c6cac5", "#a3a8a5", "#d3d5cf"][(k * 2 + r) % 3]);
    }
    b.put("box", m, -0.45, 1.25, -0.2, 0.12, 0.36, 0.12, "#9ba09a");
    b.put("box", m, -0.45, 1.6, -0.2, 0.145, 0.04, 0.145, "#7d837f");
  } else if (kind === "workshop2") {
    house(b, m, { w: 0.78, high: 0.7, wall: "#8f8d8a", roof: ["#5b5f66", "#4c5057"], tall: 0.75 });
    pane(b, m, 0.78, night);
    b.put("box", m, 0.42, 1.12, -0.2, 0.17, 0.42, 0.17, "#a85c45");
    b.put("box", m, 0.42, 1.52, -0.2, 0.2, 0.045, 0.2, "#6f3b2c");
    b.put("box", m, -0.5, 0.16, 0.98, 0.2, 0.16, 0.15, "#a85c45");
    b.put("box", m, -0.5, 0.33, 0.98, 0.15, 0.02, 0.1, glow("#ff8f2b"));
    b.put("taper", m, 0.45, 0, 0.98, 0.13, 0.22, 0.12, POST);
    b.put("box", m, 0.45, 0.28, 0.98, 0.2, 0.06, 0.08, "#3f454d");
  } else if (kind === "infirmary2") {
    house(b, m, { w: 0.78, high: 0.7, wall: "#fbf4e2", roof: ["#4f8fd0", "#417cb8"], tall: 0.85 });
    b.put("box", m, 0.785, 0.42, 0, 0.022, 0.19, 0.06, "#e0493f");
    b.put("box", m, 0.785, 0.42, 0, 0.022, 0.06, 0.19, "#e0493f");
    b.put("box", m, -0.45, 0.1, 0.98, 0.3, 0.1, 0.13, "#96613d");
    for (let k = 0; k < 6; k++) {
      b.put("blob", m, -0.68 + k * 0.09, 0.25, 0.98, 0.055, 0.08, 0.08, hex(k % 2 ? "#8fd268" : "#58ac52", 0.2));
      b.put("blob", m, -0.68 + k * 0.09, 0.34, 1, 0.025, 0.025, 0.025, k % 2 ? "#c78be0" : "#fff6df");
    }
    ["#7fd0c0", "#f0a83c", "#e8604f"].forEach((c2, k) => {
      b.put("cyl", m, 0.36 + k * 0.13, 0, 0.96, 0.05, 0.15, 0.05, c2);
      b.put("cyl", m, 0.36 + k * 0.13, 0.15, 0.96, 0.025, 0.05, 0.025, "#fff6df");
    });
  } else if (kind === "pier") {
    for (let k = 0; k < 9; k++) b.put("box", m, 0, 0.27, -0.75 + k * 0.29, 0.34, 0.03, 0.125, k % 2 ? PLANK : PALE);
    for (const s of [-1, 1]) {
      for (let k = 0; k < 4; k++) b.rod(m, [s * 0.33, -0.5, -0.6 + k * 0.75], [s * 0.33, 0.46, -0.6 + k * 0.75], 0.045, POST);
      b.rod(m, [s * 0.33, 0.42, 0.15], [s * 0.33, 0.42, 1.65], 0.014, "#efe0c0", false);
    }
    barrel(b, mul(m, move(0, 0.3, 0)), 0.15, 1.35, 0.1, 0.2);
    b.rod(m, [-0.2, 0.3, 1.45], [-0.45, 0.95, 1.95], 0.014, PLANK);
  } else if (kind === "pen") {
    b.put("box", m, 0, 0.015, 0, 0.74, 0.03, 0.74, "#c9ab74");
    const c2 = [[-0.78, -0.78], [0.78, -0.78], [0.78, 0.78], [-0.78, 0.78]];
    c2.forEach((p, k) => {
      const q = c2[(k + 1) % 4];
      for (const y of [0.16, 0.32]) b.rod(m, [p[0], y, p[1]], [q[0], y, q[1]], 0.02, PALE);
      for (let t = 0; t < 1; t += 0.25) {
        const x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t;
        b.rod(m, [x, 0, z], [x, 0.4, z], 0.03, PLANK);
      }
    });
    b.put("box", m, -0.36, 0.34, -0.38, 0.28, 0.17, 0.25, "#d9a566");
    for (const x of [-0.58, -0.14]) for (const z of [-0.58, -0.18]) b.rod(m, [x, 0, z], [x, 0.2, z], 0.025, POST);
    b.put("box", m, -0.36, 0.33, -0.12, 0.08, 0.1, 0.012, "#5b3b28");
    b.rod(m, [-0.36, 0.2, -0.12], [-0.3, 0.03, 0.2], 0.04, PALE);
    thatch(b, m, 0.5, 0.36, 0.33, 0.28, ["#e88b5a", "#d3764a"]);
    b.put("box", m, 0.45, 0.06, -0.5, 0.2, 0.05, 0.08, PLANK);
    b.put("box", m, 0.45, 0.112, -0.5, 0.17, 8e-3, 0.055, "#f0c95a");
  } else if (kind === "school") {
    house(b, m, { w: 0.76, high: 0.66, wall: "#f6d98b", roof: ["#e8604f", "#d14f40"], tall: 0.7 });
    pane(b, m, 0.76, night);
    for (const s of [-1, 1]) b.rod(m, [s * 0.12, 1.2, 0], [s * 0.12, 1.62, 0], 0.03, PALE);
    b.put("peak", m, 0, 1.6, 0, 0.2, 0.18, 0.2, "#e8604f");
    b.put("cone", m, 0, 1.38, 0, 0.08, 0.14, 0.08, "#ffd65c");
    b.put("box", m, -0.5, 0.33, 0.95, 0.24, 0.17, 0.02, "#2f5a4a");
    b.put("box", m, -0.5, 0.38, 0.975, 0.13, 0.01, 6e-3, "#fffaf0");
    b.put("box", m, -0.54, 0.3, 0.975, 0.09, 0.01, 6e-3, "#fffaf0");
    for (const s of [-0.7, -0.3]) b.rod(m, [s, 0, 0.99], [s, 0.52, 0.93], 0.018, PLANK);
  } else if (kind === "house") {
    house(b, m, { w: 0.62, high: 0.6, wall: "#e9b8a0", roof: ["#d9a845", "#c79638"], tall: 0.75 });
    pane(b, m, 0.62, night);
    b.put("box", m, 0.68, 0.24, 0, 0.07, 0.05, 0.22, POST);
    for (let k = 0; k < 5; k++) b.put("blob", m, 0.7, 0.32, -0.17 + k * 0.085, 0.045, 0.05, 0.045, ["#ff8fa8", "#ffffff", "#ffd65c"][k % 3]);
    b.rod(m, [-0.62, 0, 0.72], [-0.62, 0.3, 0.72], 0.025, POST);
    b.rod(m, [-0.2, 0, 0.72], [-0.2, 0.3, 0.72], 0.025, POST);
    b.put("box", m, -0.41, 0.18, 0.72, 0.24, 0.025, 0.09, PALE);
  } else if (kind === "totem") drawTotem(b, m, ["birth"]);
  else if (kind === "cabin") {
    house(b, m, { w: 0.78, high: 0.72, wall: "#d9a566", roof: ["#e9bd58", "#d9a845"] });
    pane(b, m, 0.78, night);
  } else if (kind === "store") {
    house(b, m, { w: 0.72, high: 0.6, wall: "#b8a283", roof: ["#b5805e", "#a06e50"], tall: 0.7 });
    barrel(b, m, -0.42, 0.98, 0.15, 0.34);
    barrel(b, m, -0.12, 1.06, 0.12, 0.26);
    b.put("box", m, 0.42, 0.12, 0.95, 0.15, 0.12, 0.13, PALE);
    b.put("blob", m, 0.42, 0.26, 0.95, 0.11, 0.05, 0.1, "#f0803c");
  } else if (kind === "workshop") {
    house(b, m, { w: 0.74, high: 0.66, wall: "#c3c6bd", roof: ["#e08843", "#c97234"], tall: 0.8 });
    pane(b, m, 0.74, night);
    b.put("box", m, 0.42, 1.15, -0.2, 0.1, 0.32, 0.1, "#9ba09a");
    b.put("box", m, 0.42, 1.46, -0.2, 0.125, 0.04, 0.125, "#7d837f");
    b.put("taper", m, 0.5, 0, 0.95, 0.12, 0.22, 0.12, POST);
    b.put("box", m, 0.5, 0.27, 0.95, 0.15, 0.05, 0.07, "#5d646d");
  } else if (kind === "infirmary") {
    house(b, m, { w: 0.72, high: 0.64, wall: "#fbf4e2", roof: ["#6cc2b3", "#54ac9d"], tall: 0.75 });
    b.put("box", m, 0.725, 0.4, 0, 0.022, 0.17, 0.055, "#e0493f");
    b.put("box", m, 0.725, 0.4, 0, 0.022, 0.055, 0.17, "#e0493f");
  } else if (kind === "shelter") {
    const colors = ["#4b9e4f", "#5fb055", "#7cc460", "#3f9150"];
    for (const s of [-1, 1]) for (let r = 0; r < 6; r++) for (let q = 0; q < 7; q++) b.put("blob", m, s * (0.09 + r * 0.115), 0.9 - r * 0.155, -0.66 + q * 0.22 + r % 2 * 0.06, 0.13, 0.04, 0.15, hex(colors[(r * 3 + q) % 4]), turnZ(-s * 0.93));
    b.rod(m, [0, 0.97, -0.82], [0, 0.97, 0.84], 0.035, PLANK);
    for (const s of [-1, 1]) for (const z of [-0.78, 0.8]) b.rod(m, [-s * 0.07, 1.06, z], [s * 0.74, 0, z], 0.032, POST);
    b.put("box", m, 0, 0.05, 0.05, 0.36, 0.05, 0.62, "#e8d3a0");
    b.put("box", m, 0, 0.12, -0.4, 0.2, 0.05, 0.11, "#fff6df");
  } else if (kind === "fire") {
    b.put("sphere", m, 0, 0, 0, 0.33, 0.035, 0.33, "#5b4a42");
    for (let k = 0; k < 10; k++) {
      const a = k * Math.PI / 5;
      b.put("blob", m, Math.cos(a) * 0.36, 0.05, Math.sin(a) * 0.36, 0.1 + hash(3, k) * 0.03, 0.08, 0.09, k % 2 ? "#b0b2ae" : "#969b9b");
    }
    for (let k = 0; k < 4; k++) b.rod(mul(m, turnY(k * 0.8)), [-0.25, 0.05, 0], [0.25, 0.13, 0], 0.048, k % 2 ? POST : "#6e4a32");
    for (let k = 0; k < 3; k++) b.rod(mul(m, turnY(k * 2.1 + 0.4)), [0.42, 0, 0], [-0.03, 1.02, 0], 0.024, POST);
    b.rod(m, [0, 0.98, 0], [0, 0.74, 0], 0.01, "#4a5058");
    b.put("sphere", m, 0, 0.64, 0, 0.15, 0.12, 0.15, "#4a5058");
    b.put("cyl", m, 0, 0.7, 0, 0.16, 0.025, 0.16, "#6a727b");
    b.put("cyl", m, 0, 0.722, 0, 0.135, 8e-3, 0.135, "#e0954a");
  } else if (kind === "well") {
    b.put("cyl", m, 0, 0, 0, 0.35, 0.34, 0.35, "#a9ada9");
    b.put("cyl", m, 0, 0.345, 0, 0.28, 8e-3, 0.28, "#4bb9d6");
    for (let r = 0; r < 3; r++) for (let k = 0; k < 12; k++) {
      const a = (k + r % 2 / 2) * Math.PI / 6;
      b.put("blob", m, Math.cos(a) * 0.345, 0.07 + r * 0.13, Math.sin(a) * 0.345, 0.09, 0.07, 0.07, ["#bcc0bb", "#a7aca9", "#cdd0ca"][(k + r) % 3]);
    }
    for (const s of [-1, 1]) b.rod(m, [s * 0.33, 0.1, 0], [s * 0.33, 1.02, 0], 0.035, POST);
    thatch(b, m, 0.96, 0.5, 0.42, 0.34, ["#e9bd58", "#d9a845"]);
    b.rod(m, [-0.33, 0.86, 0], [0.33, 0.86, 0], 0.025, PLANK);
    b.rod(m, [0, 0.86, 0], [0, 0.62, 0], 0.01, "#d8bd8c");
    b.put("taper", m, 0, 0.5, 0, 0.07, 0.12, 0.07, PLANK);
  } else if (kind === "garden") {
    b.put("box", m, 0, 0.02, 0, 0.62, 0.07, 0.62, "#96613d");
    for (let i = -2; i < 3; i++) {
      b.rod(m, [i * 0.24, 0.075, -0.5], [i * 0.24, 0.075, 0.5], 0.055, "#875434");
      for (let j = -2; j < 3; j++) {
        const x = i * 0.24, z = j * 0.24;
        if (i % 2) {
          b.rod(m, [x, 0.08, z], [x, 0.36, z], 0.012, "#5a9a4a", false);
          for (let k = 0; k < 3; k++) b.put("blob", m, x, 0.18 + k * 0.08, z, 0.07, 0.035, 0.07, hex(["#58ac52", "#74c25c", "#8fd268"][k], 0.3));
          b.put("sphere", m, x + 0.05, 0.24, z + 0.04, 0.034, 0.034, 0.034, "#f0503f");
        } else {
          b.put("blob", m, x, 0.14, z, 0.095, 0.075, 0.095, hex(i ? "#6abb58" : "#8fd268", 0.1));
          if (!i) b.put("sphere", m, x + 0.05, 0.13, z + 0.07, 0.05, 0.042, 0.05, "#ff9a3c");
        }
      }
    }
    const corners = [[-0.68, -0.68], [0.68, -0.68], [0.68, 0.68], [-0.68, 0.68]];
    corners.forEach((p, k) => {
      const q = corners[(k + 1) % 4];
      for (const y of [0.14, 0.25]) b.rod(m, [p[0], y, p[1]], [q[0], y, q[1]], 0.018, PALE);
      for (let t = 0; t < 1; t += 0.25) {
        const x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t;
        b.rod(m, [x, 0, z], [x, 0.32, z], 0.028, PLANK);
      }
    });
  } else if (kind === "boat") {
    const h = mul(m, turnY(0.5));
    b.put("sphere", h, 0, 0.17, 0, 0.86, 0.24, 0.32, "#b9804c");
    b.put("sphere", h, 0, 0.225, 0, 0.87, 0.05, 0.335, "#f4e6c8");
    b.put("sphere", h, 0, 0.3, 0, 0.75, 0.13, 0.25, "#6b4630");
    for (const x of [-0.35, 0.3]) b.put("box", h, x, 0.4, 0, 0.06, 0.02, 0.25, PALE);
    b.rod(h, [0, 0.2, 0], [0, 1.6, 0], 0.03, PLANK);
    b.rod(h, [0, 0.55, 0], [0.62, 0.55, 0], 0.02, PLANK);
    for (let k = 0; k < 14; k++) {
      const w = (14 - k) * 0.0205;
      b.put("box", h, 0.035 + w, 0.6 + k * 0.066, 0.03 * Math.sin(k / 14 * Math.PI), w, 0.036, 0.012, k === 5 || k === 6 ? "#e8604f" : "#fff6df");
    }
  } else if (kind === "lighthouse") {
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      b.put("blob", m, Math.cos(a) * 0.42, 0.05, Math.sin(a) * 0.42, 0.16, 0.12, 0.15, k % 2 ? "#b0b2ae" : "#969b9b");
    }
    for (let k = 0; k < 5; k++) b.put("taper", m, 0, k * 0.42, 0, 0.4 - k * 0.032, 0.43, 0.4 - k * 0.032, k % 2 ? "#e8604f" : "#fff6df");
    b.put("box", m, 0, 0.27, 0.36, 0.11, 0.24, 0.03, "#7a4b2c");
    for (const y of [0.95, 1.55]) b.put("box", m, 0, y, 0.29, 0.05, 0.08, 0.03, night ? glow("#ffdf86") : "#7fb6c4");
    b.put("cyl", m, 0, 2.07, 0, 0.35, 0.06, 0.35, "#7a5a44");
    for (let k = 0; k < 10; k++) {
      const a = k * Math.PI / 5;
      b.rod(m, [Math.cos(a) * 0.32, 2.1, Math.sin(a) * 0.32], [Math.cos(a) * 0.32, 2.27, Math.sin(a) * 0.32], 0.012, "#5d646d");
    }
    b.put("cyl", m, 0, 2.12, 0, 0.19, 0.3, 0.19, night ? glow("#fff0a8") : "#bfe6ec");
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3;
      b.rod(m, [Math.cos(a) * 0.19, 2.12, Math.sin(a) * 0.19], [Math.cos(a) * 0.19, 2.42, Math.sin(a) * 0.19], 0.014, "#5d646d");
    }
    b.put("cone", m, 0, 2.41, 0, 0.29, 0.28, 0.29, "#e8604f");
    b.put("sphere", m, 0, 2.7, 0, 0.04, 0.04, 0.04, "#ffd65c");
  } else if (kind === "rack") {
    for (const s of [-1, 1]) for (const t of [-1, 1]) b.rod(m, [s * 0.45, 0, t * 0.12], [s * 0.42, 0.68, -t * 0.02], 0.024, POST);
    b.rod(m, [-0.5, 0.65, 0], [0.5, 0.65, 0], 0.022, PLANK);
    for (let k = -2; k < 3; k++) {
      b.rod(m, [k * 0.16, 0.65, 0], [k * 0.16, 0.58, 0], 5e-3, "#efe0c0", false);
      b.put("sphere", m, k * 0.16, 0.47, 0, 0.045, 0.11, 0.022, "#9fc6d2");
      b.put("cone", m, k * 0.16, 0.33, 0, 0.05, 0.07, 0.014, "#7fa9b8");
    }
  } else if (kind === "site") {
    for (const s of [-1, 1]) for (const t of [-1, 1]) b.rod(m, [s * 0.92, 0, t * 0.84], [s * 0.92, 1.05, t * 0.84], 0.03, PLANK);
    for (const s of [-1, 1]) {
      b.rod(m, [s * 0.92, 0.95, -0.92], [s * 0.92, 0.95, 0.92], 0.025, PALE);
      b.rod(m, [-1, 0.55, s * 0.84], [1, 0.55, s * 0.84], 0.025, PALE);
      b.rod(m, [s * 0.92, 0.05, -0.84], [s * 0.92, 0.95, 0.84], 0.02, PALE, false);
    }
    b.put("box", m, 0, 0.58, -0.88, 0.8, 0.02, 0.1, PALE);
  } else if (kind === "wreck") {
    const h = mul(mul(m, turnY(0.7)), turnZ(0.35));
    b.rod(h, [-0.95, 0.05, 0], [0.75, 0.05, 0], 0.06, "#7a4b2c");
    for (let k = 0; k < 7; k++) {
      const x = -0.8 + k * 0.24, r = 0.24 + Math.sin(k / 6 * Math.PI) * 0.22, broken = k > 4 ? 0.55 : 1;
      for (const s of [-1, 1]) {
        b.rod(h, [x, 0.05, 0], [x, 0.16, s * r], 0.03, PLANK);
        b.rod(h, [x, 0.16, s * r], [x, 0.16 + 0.36 * broken, s * r * 1.12], 0.03, PLANK);
      }
    }
    for (const s of [-1, 1]) for (let j = 0; j < 3; j++) b.rod(h, [-0.85, 0.2 + j * 0.11, s * 0.36], [0.25 - j * 0.2, 0.2 + j * 0.11, s * 0.46], 0.045, j % 2 ? "#a87446" : "#8a5f3e");
    b.rod(m, [0.5, 0.05, 0.5], [1.35, 0.3, 0.1], 0.035, PLANK);
    b.put("box", m, 1, 0.1, 0.55, 0.13, 0.1, 0.12, PALE, turnY(0.4));
    barrel(b, m, -0.9, 0.75, 0.12, 0.24);
  } else if (kind === "grave") {
    b.put("sphere", m, 0, 0, 0.12, 0.22, 0.09, 0.32, "#a88a5c");
    b.rod(m, [0, 0, -0.17], [0, 0.52, -0.17], 0.035, PLANK);
    b.rod(m, [-0.16, 0.37, -0.17], [0.16, 0.37, -0.17], 0.035, PLANK);
    for (let k = 0; k < 5; k++) b.put("blob", m, -0.12 + k * 0.06, 0.1, 0.1 + k % 2 * 0.1, 0.03, 0.03, 0.03, ["#ff8fa8", "#ffffff", "#ffd65c"][k % 3]);
  } else if (kind === "torch") {
    b.rod(m, [0, 0, 0], [0, 0.62, 0], 0.028, PLANK);
    b.put("cone", m, 0, 0.68, 0, 0.055, 0.14, 0.055, "#5d646d", turnX(Math.PI));
  } else {
    ["###.###.###", "#...#.#.#..", "###.#.#.###", "..#.#.#...#", "###.###.###"].forEach((row, i) => [...row].forEach((ch, j) => {
      if (ch === "#") b.put("blob", mul(m, turnY(Math.PI / 4)), (j - 5) * 0.155, 0.03, (i - 2) * 0.155, 0.07 + hash(8, i, j) * 0.012, 0.045, 0.07, "#fffaf0");
    }));
  }
};
var FACE = { birth: { skin: "#ffd65c", top: "#ff8fa8" }, death: { skin: "#cfd6da", top: "#6b7f8e" }, couple: { skin: "#f08a7a", top: "#e0493f" }, chief: { skin: "#e8904a", top: "#ffd65c" }, arrival: { skin: "#6cc2b3", top: "#4f8fd0" }, gift: { skin: "#b58be0", top: "#ffd65c" } };
var drawTotem = (b, m, kinds) => {
  const t = mul(m, turnY(Math.PI / 4)), step = 0.27, top = kinds.length * step + 0.1;
  for (let k = 0; k < 7; k++) {
    const a = k * Math.PI * 2 / 7;
    b.put("blob", t, Math.cos(a) * 0.26, 0.04, Math.sin(a) * 0.26, 0.09, 0.07, 0.08, k % 2 ? "#b0b2ae" : "#969b9b");
  }
  b.put("cyl", t, 0, 0, 0, 0.17, top, 0.17, POST);
  kinds.forEach((kind, k) => {
    const { skin, top: hat } = FACE[kind] ?? { skin: "#d9a566", top: "#e8604f" }, y = 0.22 + k * step;
    b.put("cyl", t, 0, y - 0.1, 0, 0.19, 0.21, 0.19, skin);
    b.put("cyl", t, 0, y + 0.105, 0, 0.205, 0.035, 0.205, hat);
    for (const s of [-1, 1]) {
      b.put("sphere", t, s * 0.075, y + 0.035, 0.17, 0.042, 0.042, 0.03, "#fffaf0");
      b.put("blob", t, s * 0.075, y + 0.035, 0.195, 0.018, 0.022, 0.014, "#26303c");
      if (k % 3 === 1) b.put("box", t, s * 0.25, y + 0.02, 0, 0.09, 0.05, 0.025, hat);
    }
    b.put("box", t, 0, y - 0.045, 0.185, 0.06, k % 2 ? 0.022 : 0.012, 0.014, "#7a2f28");
    b.put("cone", t, 0, y - 0.02, 0.19, 0.022, 0.05, 0.022, hat, turnX(Math.PI / 2));
  });
  b.put("cone", t, 0, top, 0, 0.19, 0.2, 0.19, "#e8604f");
};
var drawHens = (b, m, t) => {
  for (let k = 0; k < 4; k++) {
    const a = t * (0.16 + k * 0.03) + k * 1.7, peck = Math.max(0, Math.sin(t * 2.2 + k * 2)) * 0.05, h = mul(m, mul(move(0.22 + Math.cos(a) * 0.32, 0.03, 0.26 + Math.sin(a * 1.3) * 0.3), turnY(-a + k))), body = k % 2 ? "#fff6df" : "#c9764a";
    b.put("sphere", h, 0, 0.1, 0, 0.065, 0.06, 0.085, body);
    b.put("sphere", h, 0, 0.18 - peck, 0.075, 0.036, 0.042, 0.036, body);
    b.put("cone", h, 0, 0.175 - peck, 0.105, 0.013, 0.035, 0.013, "#f5a83a", turnX(Math.PI / 2));
    b.put("blob", h, 0, 0.225 - peck, 0.075, 0.01, 0.022, 0.025, "#e0493f");
    b.put("blob", h, 0, 0.14, -0.09, 0.02, 0.05, 0.035, body);
    for (const s of [-1, 1]) b.rod(h, [s * 0.025, 0, 0], [s * 0.025, 0.06, 0], 7e-3, "#f5a83a", false);
  }
};
var drawPile = (b, m, stock) => {
  const logs = Math.min(10, Math.ceil(stock.wood / 8)), stones = Math.min(9, Math.ceil(stock.stone / 6)), rolls = Math.min(4, Math.ceil(stock.fibre / 8)), baskets = Math.min(4, Math.ceil(stock.food / 14));
  let k = 0;
  for (let row = 0; k < logs; row++) for (let j = 0; j < 4 - row && k < logs; j++, k++) b.rod(m, [-0.25, 0.06 + row * 0.1, -0.2 + j * 0.12 + row * 0.06], [0.3, 0.06 + row * 0.1, -0.2 + j * 0.12 + row * 0.06], 0.055, k % 2 ? PALE : PLANK);
  for (let i = 0; i < stones; i++) b.put("blob", m, 0.5 + i % 3 * 0.13, 0.05 + Math.floor(i / 6) * 0.09, -0.2 + Math.floor(i / 3) % 2 * 0.14, 0.075, 0.06, 0.07, i % 2 ? "#aeb0ac" : "#969b9b");
  for (let i = 0; i < rolls; i++) {
    b.put("cyl", m, -0.45, 0.02 + i * 0.08, 0.12, 0.1, 0.07, 0.1, i % 2 ? "#d8bd8c" : "#c9b06f");
  }
  for (let i = 0; i < baskets; i++) {
    const x = -0.5 - i % 2 * 0.24, z = -0.2 - (i >> 1) * 0.22;
    b.put("taper", m, x, 0, z, 0.1, 0.13, 0.1, "#d2a469");
    for (const [dx, dz] of [[-0.03, 0], [0.04, 0.02], [0, -0.04]]) b.put("blob", m, x + dx, 0.14, z + dz, 0.04, 0.04, 0.04, i % 2 ? "#8fd268" : "#f0803c");
  }
};
var drawCrates = (b, m, cargo) => {
  const n = Math.min(14, Math.ceil(cargo / 6)), at2 = [[-0.5, 0, 0.1], [-0.15, 0, 0.3], [0.22, 0, 0.12], [-0.34, 1, 0.2], [0.58, 0, 0.34], [0.04, 1, 0.22], [-0.8, 0, 0.36], [0.4, 1, 0.24], [-0.14, 2, 0.21], [0.9, 0, 0.1], [-0.66, 1, 0.24], [-0.4, 0, 0.62], [0.3, 0, 0.62], [0.74, 1, 0.22]];
  at2.slice(0, n).forEach(([x, high, z], k) => {
    const c2 = mul(m, mul(move(x, 0.13 + high * 0.27, z), turnY(hash(12, k) * 0.7 - 0.35))), wood = k % 3 ? PALE : "#c99a63";
    b.put("box", c2, 0, 0, 0, 0.15, 0.13, 0.13, wood);
    for (const s of [-1, 1]) {
      b.put("box", c2, 0, s * 0.105, 0, 0.158, 0.022, 0.138, PLANK);
      b.put("box", c2, s * 0.13, 0, 0, 0.022, 0.13, 0.138, PLANK);
    }
  });
};
var drawFire = (b, at2, size, t) => {
  const m = move(...at2), count = size > 0.5 ? 16 : 7;
  for (let k = 0; k < count; k++) {
    const f = (t * 1.5 + k / count) % 1, spin = k * 2.4 + t * 0.7, wide = (1 - f) * 0.14 * size, r = Math.sin(Math.min(1, f * 3.2) * Math.PI / 2) * (1 - f) * 0.17 * size + 6e-3;
    b.put("blob", m, Math.cos(spin) * wide + Math.sin(t * 5 + f * 6) * f * 0.03 * size, f * 0.62 * size, Math.sin(spin) * wide, r, r * 1.35, r, glow(f < 0.22 ? "#ffe98a" : f < 0.45 ? "#ffc23f" : f < 0.7 ? "#ff8f2b" : "#f4592a"));
  }
};

// viewer/camera.ts
var IDLE = 60;
var STAY = 24;
var FOV = 0.42;
var ease = (a, b, k) => a + (b - a) * k;
var LIMITS = { near: 5, far: 60, low: 0.3, high: 1.3 };
var makeCamera = (target, distance, height, yaw, island) => {
  let idle = 0, stay = 0, seen = 0, over = 0, shot = null, side = null, drift = 0;
  const hand = () => {
    cam.auto = false;
    idle = 0;
  };
  const cam = {
    target,
    yaw,
    height,
    distance,
    auto: true,
    hold: null,
    turn(dx, dy) {
      hand();
      cam.yaw -= dx;
      cam.height = Math.min(LIMITS.high, Math.max(LIMITS.low, cam.height + dy));
    },
    pan(dx, dy) {
      hand();
      const c2 = Math.cos(cam.yaw), s = Math.sin(cam.yaw), keep = (v) => Math.min(island, Math.max(0, v));
      cam.target = [keep(cam.target[0] - c2 * dx - s * dy), cam.target[1], keep(cam.target[2] + s * dx - c2 * dy)];
    },
    zoom(by) {
      hand();
      cam.distance = Math.min(LIMITS.far, Math.max(LIMITS.near, cam.distance * by));
    },
    release() {
      cam.auto = true;
      shot = null;
    },
    update(dt, next, clear) {
      if (!cam.auto) {
        if ((idle += dt) >= IDLE) cam.release();
        return;
      }
      if (cam.hold ? shot !== cam.hold : !shot || (stay += dt) >= STAY) {
        stay = 0;
        shot = cam.hold ?? next();
        side = null;
      }
      const { yaw: yaw2, height: height2, distance: distance2, at: where } = shot, at2 = where();
      const search = () => {
        side ??= yaw2;
        for (const up of [height2, 0.75, 1.05]) for (const d of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI]) if (clear(at2, yaw2 + d, Math.max(up, height2))) {
          side = yaw2 + d;
          over = Math.max(up, height2);
          drift = 0;
          return;
        }
        over = 1.05;
      };
      if (side === null) {
        over = height2;
        seen = 0;
        search();
      } else if ((seen += dt) > 2.5) {
        seen = 0;
        if (over > height2 || !clear(at2, side + drift, over)) search();
      }
      drift += dt * 0.012;
      const k = 1 - Math.exp(-dt * 0.8), around = Math.atan2(Math.sin(side + drift - cam.yaw), Math.cos(side + drift - cam.yaw));
      cam.target = [ease(cam.target[0], at2[0], k), ease(cam.target[1], at2[1], k), ease(cam.target[2], at2[2], k)];
      cam.yaw += around * k;
      cam.distance = ease(cam.distance, distance2, k);
      cam.height = ease(cam.height, over, k);
    },
    eye() {
      const c2 = Math.cos(cam.height) * cam.distance, [x, y, z] = cam.target;
      return [x + Math.sin(cam.yaw) * c2, y + Math.sin(cam.height) * cam.distance, z + Math.cos(cam.yaw) * c2];
    }
  };
  return cam;
};

// viewer/effects.ts
var addEffects = (p, { buildings, relief, time, dark, wind, calm, camp, busy }) => {
  const grey = 0.92 - dark * 0.62;
  for (const b of buildings) {
    const y = relief.at(b.x, b.y), chimney = b.kind === "workshop";
    if (b.kind === "fire" || chimney) {
      const x = b.x + (chimney ? 0.42 : 0), z = b.y - (chimney ? 0.2 : 0), base = y + (chimney ? 1.55 : 0.95);
      const puffs = chimney && busy ? 20 : 9;
      for (let k = 0; k < puffs; k++) {
        const f = (time * 0.13 + k / puffs) % 1;
        p.add(x + f * f * (0.5 + wind * 2.2) + Math.sin(f * 7 + k) * 0.05, base + f * (1.7 - wind * 0.6), z + Math.cos(f * 5 + k * 2) * 0.06, 0.07 + f * 0.26, [grey, grey, grey * 1.02, 0], Math.min(1, f * 6) * (1 - f) * 0.42, 1);
      }
    }
    if (b.kind === "fire") {
      p.add(b.x, y + 0.4, b.y, 1.5, "#ff9a3c", 0.1 + dark * 0.3);
      for (let k = 0; k < 8; k++) {
        const f = (time * 0.4 + k * 0.37) % 1, n = Math.floor(time * 0.4 + k * 0.37);
        p.add(b.x + (hash(3, k, n) - 0.5) * 0.7 * f, y + 0.4 + f * 1.5, b.y + (hash(4, k, n) - 0.5) * 0.7 * f, 0.028, "#ffc35c", (1 - f) * 0.95);
      }
    }
    if (dark > 0.4 && b.kind === "torch") p.add(b.x, y + 0.85, b.y, 0.6, "#ff9a3c", dark * 0.34);
    if (dark > 0.4 && b.kind === "lighthouse") {
      p.add(b.x, y + 2.27, b.y, 0.9, "#fff0a8", dark * 0.7);
      for (const turn of [0, Math.PI]) for (let k = 1; k < 34; k++) {
        const a = time * 0.5 + turn, d = k * 0.3;
        p.add(b.x + Math.cos(a) * d, y + 2.27 - k * 0.012, b.y + Math.sin(a) * d, 0.2 + k * 0.035, "#ffeeb0", dark * 0.13 * (1 - k / 34));
      }
    }
  }
  if (dark > 0.6 && calm) for (let k = 0; k < 46; k++) {
    const x = camp[0] + (hash(31, k) - 0.5) * 18 + Math.sin(time * 0.5 + k) * 0.5, z = camp[2] + (hash(32, k) - 0.5) * 18 + Math.cos(time * 0.4 + k * 2) * 0.5, blink = Math.sin(time * 1.7 + k * 2.4);
    if (blink < 0.1 || relief.raw(x, z) < 5 || relief.mountain(x, z) > 0.1) continue;
    const y = relief.at(x, z) + 0.45 + Math.sin(time * 0.8 + k) * 0.2;
    p.add(x, y, z, 0.16, "#c8ff70", blink * 0.45 * dark);
    p.add(x, y, z, 0.035, "#f4ffc0", blink * dark);
  }
};

// viewer/feed.ts
var listen = (onReady, clock = () => performance.now()) => {
  let feed = null, before = /* @__PURE__ */ new Map(), came = 0, every = 250, last = 0;
  const part = () => Math.min(1, Math.max(0, (clock() - came) / every));
  const where = (i) => {
    const p = feed.world.people[i] ?? { id: "", x: 0, y: 0 }, q = before.get(p.id) ?? p, f = part();
    return Math.hypot(p.x - q.x, p.y - q.y) > 3 ? { x: p.x, y: p.y } : { x: q.x + (p.x - q.x) * f, y: q.y + (p.y - q.y) * f };
  };
  const source = new EventSource("/pasos");
  source.onmessage = (e) => {
    const { every: next, world, desk } = JSON.parse(e.data);
    if (!feed) {
      if (!world.people) return;
      last = world.minute - 1;
      came = clock();
      every = next;
      feed = { world, desk: desk ?? { busy: 0, waiting: 0, finished: 0, news: "" }, online: true, minute: () => last + (feed.world.minute - last) * part(), at: where };
      onReady(feed);
      return;
    }
    if (world.seed !== void 0 && (world.seed !== feed.world.seed || world.mode !== feed.world.mode)) return location.reload();
    before = new Map(feed.world.people.map((p, i) => [p.id, where(i)]));
    last = Math.max(feed.minute(), world.minute - 3);
    if (last > world.minute) last = world.minute;
    Object.assign(feed.world, world);
    if (desk) feed.desk = desk;
    feed.online = true;
    came = clock();
    every = next;
  };
  source.onerror = () => {
    if (feed) feed.online = false;
  };
};

// engine/works.ts
var work = (id, kind, level, name, hours, cost, words) => ({ id, kind, level, name, hours, cost, words });
var BASE = ["fire", "shelter", "store", "well", "garden", "cabin"];
var WORKS = [
  work("fire", "fire", 1, "la hoguera", 4, { wood: 6, stone: 6 }, /hoguera/),
  work("shelter", "shelter", 1, "el refugio de hojas", 20, { wood: 16, fibre: 16 }, /refugio/),
  work("store", "store", 1, "el almac\xE9n", 60, { wood: 45, stone: 12 }, /almacen/),
  work("well", "well", 1, "el pozo", 70, { wood: 12, stone: 50 }, /pozo/),
  work("garden", "garden", 1, "el huerto", 45, { wood: 24, fibre: 10 }, /huerto/),
  work("cabin", "cabin", 1, "la caba\xF1a", 170, { wood: 80, stone: 30, fibre: 20 }, /cabana/),
  work("rack", "rack", 1, "el secadero", 25, { wood: 20, fibre: 12 }, /secadero|secar/),
  work("torch", "torch", 1, "las antorchas", 8, { wood: 8, fibre: 6 }, /antorcha/),
  work("workshop", "workshop", 1, "el taller", 210, { wood: 100, stone: 60 }, /taller/),
  work("infirmary", "infirmary", 1, "la enfermer\xEDa", 200, { wood: 80, stone: 30, fibre: 30 }, /enfermeria|hospital/),
  work("boat", "boat", 1, "la barca", 200, { wood: 90, fibre: 30 }, /barca|bote/),
  work("signal", "signal", 1, "la se\xF1al de socorro", 30, { stone: 40 }, /senal|socorro/),
  work("lighthouse", "lighthouse", 1, "el faro", 420, { wood: 80, stone: 140 }, /faro/),
  work("pier", "pier", 1, "el muelle", 200, { wood: 70, fibre: 10 }, /muelle|embarcadero/),
  work("pen", "pen", 1, "el corral", 240, { wood: 60, fibre: 25 }, /corral|gallin/),
  work("school", "school", 1, "la escuela", 300, { wood: 80, stone: 20, fibre: 20 }, /escuela|colegio/),
  work("house", "house", 1, "una casa", 270, { wood: 60, stone: 20, fibre: 15 }, /\bcasas?\b/),
  work("shelter2", "shelter", 2, "la casa larga", 260, { wood: 60, fibre: 40 }, /casa larga|refugio/),
  work("store2", "store", 2, "el granero", 270, { wood: 70, stone: 50 }, /granero|almacen/),
  work("well2", "well", 2, "el lavadero", 200, { wood: 20, stone: 60 }, /lavadero|pozo/),
  work("garden2", "garden", 2, "la acequia del huerto", 190, { wood: 30, stone: 40 }, /acequia|huerto/),
  work("cabin2", "cabin", 2, "la caba\xF1a de piedra", 400, { wood: 50, stone: 110 }, /cabana/),
  work("workshop2", "workshop", 2, "la herrer\xEDa", 370, { wood: 60, stone: 90 }, /herreria|taller/),
  work("infirmary2", "infirmary", 2, "la botica", 300, { wood: 50, stone: 30, fibre: 30 }, /botica|enfermeria|farmacia/),
  work("totem", "totem", 1, "el t\xF3tem", 90, { wood: 14 }, /totem|figura/)
];
var BY_ID = new Map(WORKS.map((o) => [o.id, o]));
var workIn = (b) => {
  const level = b.kind === "totem" ? 1 : b.done < 1 && !b.damaged ? b.level + 1 : Math.max(1, b.level);
  return WORKS.find((o) => o.kind === b.kind && o.level === level) ?? WORKS.find((o) => o.kind === b.kind);
};
var bySea = (w, b) => w.mode === "work" && !b.damaged && !(BASE.includes(b.kind) && b.level === 0);

// engine/camp.ts
var planOf = workIn;
var missing = (b) => Object.values(b.needs).reduce((a, n) => a + n, 0);

// engine/talk.ts
var at = (job) => (s) => s.job === job && s.there;
var site = (kind) => (s) => s.job === "build" && s.there && s.works === kind;
var out = (s) => !["sleep", "rest", "eat", "shelter", "guard"].includes(s.job ?? "sleep");
var season = (k) => (s) => s.now.season === k && out(s) && s.weather === "clear";
var evening = (s) => (s.job === "rest" || s.job === "eat") && s.there && s.now.hour >= 19 && s.w.burning;
var fine = (s) => s.p.needs.spirit > 65 && !s.p.sick && s.p.needs.hunger > 40;
var GROUPS = [
  { when: (s) => s.p.sick && s.job === "sleep", weight: 5, lines: [["*", "Me duele todo."], ["*", "Agua, por favor."], ["*", "Solo necesito dormir un poco."], ["leo", "Si me muero, el mango es m\xEDo."], ["marta", "Ma\xF1ana me levanto. Os lo prometo."], ["bruno", "De peores he salido."], ["iris", "S\xE9 lo que tengo. Se me pasar\xE1."], ["noa", "Tengo fr\xEDo y calor a la vez."], ["teo", "No es nada. Bueno, algo es."]] },
  { when: (s) => at("nurse")(s) && !!s.sick, weight: 6, lines: [["*", "Descansa, {enfermo}. Yo me ocupo."], ["*", "Bebe despacio, {enfermo}."], ["iris", "La fiebre est\xE1 bajando, {enfermo}."], ["iris", "Esta hierba amarga, pero cura."], ["leo", "Te he hecho caldo, {enfermo}. Sin pescado."], ["marta", "Te necesito en pie, {enfermo}."], ["noa", "\xBFTe cuento un cuento, {enfermo}?"], ["bruno", "Aguanta, marinero."], ["teo", "Aqu\xED estoy, {enfermo}."]] },
  { when: (s) => !!s.sick && s.sick !== s.p && out(s), weight: 1.5, lines: [["*", "\xBFC\xF3mo sigue {enfermo}?"], ["iris", "Que nadie moleste a {enfermo}."], ["marta", "Sin {enfermo} vamos m\xE1s justos."], ["noa", "Le llevar\xE9 flores a {enfermo}."]] },
  { when: (s) => s.p.needs.thirst < 32, weight: 4, lines: [["*", "Tengo la boca seca."], ["*", "Necesito agua ya."], ["bruno", "Rodeados de agua y muertos de sed."], ["leo", "Hasta un charco me vale."], ["noa", "Sue\xF1o con una limonada."]] },
  { when: (s) => s.p.needs.hunger < 32, weight: 4, lines: [["*", "Me suenan las tripas."], ["*", "\xBFQueda algo de comer?"], ["leo", "Con hambre no hay quien piense."], ["noa", "Me comer\xEDa un caballo. Peque\xF1o."], ["marta", "Primero acabo esto. Luego como."], ["teo", "Hambre."]] },
  { when: (s) => s.w.stock.food < 8 && s.w.minute > DAY && out(s), weight: 2.5, lines: [["*", "Queda poca comida."], ["marta", "Hoy, comida. Lo dem\xE1s espera."], ["leo", "La despensa da eco."], ["bruno", "Voy a tener que hablar con los peces."], ["iris", "Raciones cortas hasta ma\xF1ana."]] },
  { when: (s) => s.w.stock.wood < 4 && built(s.w, "fire") && out(s), weight: 2.5, lines: [["marta", "Quiero le\xF1a para tres d\xEDas."], ["*", "Sin le\xF1a no hay fuego."], ["teo", "Hace falta madera. Voy yo."], ["iris", "Si se apaga el fuego, enfermaremos."]] },
  { when: (s) => s.w.minute < 1.2 * DAY && out(s), weight: 3, lines: [["marta", "Primero, fuego. Luego, techo."], ["leo", "Yo no me subo a un barco nunca m\xE1s."], ["iris", "\xBFEst\xE1is todos bien? \xBFTodos?"], ["bruno", "He visto islas peores. Pocas."], ["noa", "\xA1Una isla entera para nosotros!"], ["teo", "Buenos \xE1rboles. Saldremos de esta."], ["*", "Alguien nos estar\xE1 buscando."]] },
  { when: (s) => s.weather === "storm" && s.job !== "sleep", weight: 3.5, lines: [["*", "\xA1Todos a cubierto!"], ["noa", "\xA1Ese ha ca\xEDdo cerca!"], ["bruno", "El mar est\xE1 de mal humor."], ["marta", "Que nadie se aleje."], ["leo", "Odio los truenos. Los odio."], ["iris", "Contad si estamos todos."], ["teo", "Los nudos aguantar\xE1n."]] },
  { when: (s) => s.weather === "rain" && s.now.season !== "winter" && out(s), weight: 1.8, lines: [["bruno", "Con lluvia pican m\xE1s."], ["leo", "Se me aguan los rizos."], ["noa", "\xA1Me encanta saltar charcos!"], ["marta", "Llueve. \xBFY qu\xE9? A trabajar."], ["iris", "Secaos bien luego."], ["teo", "La madera mojada pesa m\xE1s."], ["*", "Otra vez calados."]] },
  { when: (s) => isWet(s.weather) && s.now.season === "winter" && out(s), weight: 2.5, lines: [["noa", "\xA1Nieva! \xA1Est\xE1 nevando!"], ["leo", "No siento los pies."], ["bruno", "Nieve en una isla. Lo que hay que ver."], ["iris", "Abrigaos, por favor."], ["teo", "Hay que quitar la nieve del tejado."], ["marta", "Nadie sale sin abrigo."]] },
  { when: (s) => s.weather === "fog" && out(s), weight: 2, lines: [["*", "No se ve ni el mar."], ["noa", "\xBFY si hay un barco y no lo vemos?"], ["bruno", "Con niebla, o\xEDdo fino."], ["leo", "\xBFQui\xE9n anda ah\xED? Ah, eres t\xFA."], ["marta", "No os separ\xE9is mucho."]] },
  { when: at("chop"), weight: 2, lines: [["*", "\xA1\xC1rbol va!"], ["teo", "Buena madera."], ["teo", "Este ya estaba enfermo. Mejor as\xED."], ["marta", "Un tronco m\xE1s y descanso."], ["leo", "Tengo ampollas en las ampollas."], ["noa", "Perdona, arbolito."], ["iris", "Cuidado con los dedos."], ["bruno", "Con esto se har\xEDa un buen m\xE1stil."]] },
  { when: at("fish"), weight: 2, lines: [["bruno", "Shhh. Los asustas."], ["bruno", "Ma\xF1ana cambia el viento."], ["*", "\xA1Ha picado!"], ["leo", "Yo al mar no entro. Desde aqu\xED."], ["noa", "Ese pez me est\xE1 mirando."], ["marta", "Uno grande. Solo pido uno grande."], ["teo", "Paciencia."], ["iris", "El pescado fresco cura casi todo."]] },
  { when: at("berries"), weight: 2, lines: [["noa", "Una para la cesta, una para m\xED."], ["leo", "Con esto hago una salsa."], ["iris", "Las blancas no. Las blancas nunca."], ["*", "Estas ya est\xE1n maduras."], ["bruno", "Comida de p\xE1jaros. Bueno."], ["marta", "Deja alguna para que vuelvan a salir."]] },
  { when: at("mine"), weight: 2, lines: [["*", "Esta piedra no quiere salir."], ["bruno", "Mis ri\xF1ones ya no est\xE1n para esto."], ["teo", "Buena veta."], ["marta", "Piedra a piedra se hace una casa."], ["noa", "\xA1He encontrado una que brilla!"], ["leo", "Cocinar era m\xE1s f\xE1cil."]] },
  { when: at("fibre"), weight: 1.6, lines: [["*", "Con esto salen buenas cuerdas."], ["noa", "\xBFHacemos una hamaca?"], ["bruno", "Yo os ense\xF1o los nudos."], ["iris", "Tambi\xE9n sirve para vendas."]] },
  { when: at("herbs"), weight: 3, lines: [["iris", "Esta hierba baja la fiebre."], ["iris", "Huele a menta. Es menta."], ["*", "Esto, para la enfermer\xEDa."], ["noa", "\xBFEsta se come o mata?"]] },
  { when: at("farm"), weight: 2, lines: [["noa", "\xA1Ya asoma un tomate!"], ["*", "La tierra es buena."], ["leo", "Creced, que tengo una receta."], ["teo", "Hay que arreglar esa valla."], ["iris", "Menos agua, que se pudren."], ["marta", "Esto es el futuro. No lo pis\xE9is."], ["bruno", "Qui\xE9n me ha visto. De capit\xE1n a hortelano."]] },
  { when: (s) => at("water")(s), weight: 1.5, lines: [["*", "Agua fresca."], ["iris", "Hay que hervirla antes."], ["leo", "\xBFQui\xE9n bebe tanto?"], ["noa", "\xA1Hay un renacuajo!"]] },
  { when: at("cook"), weight: 2.5, lines: [["leo", "Hoy hay sopa de\u2026 algo."], ["leo", "\xA1Cinco minutos y a comer!"], ["leo", "Le falta sal. Con tanto mar."], ["*", "No prometo que est\xE9 bueno."], ["marta", "Que alguien ponga orden en esta cocina."], ["bruno", "En mi barco se com\xEDa peor."], ["iris", "Bien cocido, por favor."], ["noa", "\xA1He puesto flores en la sopa!"], ["teo", "Est\xE1 caliente. Basta."]] },
  { when: (s) => at("eat")(s) && s.w.stock.food > 0, weight: 1.6, lines: [["leo", "\xBFA que est\xE1 bueno?"], ["*", "Me sabe a gloria."], ["noa", "\xBFPuedo repetir?"], ["bruno", "Esto s\xED es comer."], ["marta", "Comed bien. Queda d\xEDa."], ["iris", "Mastica, que no se escapa."], ["teo", "Rico."], ["leo", "\xBFQui\xE9n se ha comido mi mango?"]] },
  { when: (s) => s.job === "build" && s.there, weight: 1.6, lines: [["marta", "Hoy avanzamos {obra}."], ["teo", "Eso aguanta."], ["teo", "Mide dos veces. Corta una."], ["*", "\xA1P\xE1same ese tabl\xF3n!"], ["leo", "\xBFEsto va hacia arriba o hacia abajo?"], ["noa", "\xA1Est\xE1 quedando precioso!"], ["bruno", "Ese nudo lo hago yo."], ["iris", "Nadie se suba sin mirar."], ["*", "Cada d\xEDa parece m\xE1s un pueblo."]] },
  { when: site("fire"), weight: 5, lines: [["*", "Esta noche tendremos fuego."], ["leo", "Y encima, una olla."]] },
  { when: site("shelter"), weight: 4, lines: [["*", "Hoy dormimos bajo techo."], ["noa", "\xA1Una casa de hojas!"]] },
  { when: site("well"), weight: 3, lines: [["*", "\xA1Sale agua! \xA1Sale agua!"], ["bruno", "Hondo. M\xE1s hondo."], ["teo", "Las paredes, bien firmes."]] },
  { when: site("cabin"), weight: 3, lines: [["marta", "Una cama de verdad. Imaginaos."], ["leo", "Me pido la ventana."], ["noa", "La pintar\xE9 de amarillo."]] },
  { when: site("boat"), weight: 3, lines: [["bruno", "Volver al mar. Qui\xE9n lo dir\xEDa."], ["leo", "Yo la construyo. Subirme, ya veremos."], ["noa", "La llamaremos Esperanza."]] },
  { when: site("lighthouse"), weight: 3, lines: [["noa", "Desde arriba se ver\xE1 todo."], ["bruno", "Con esta luz nos ver\xE1n."], ["marta", "Piedra a piedra hasta el cielo."], ["leo", "\xBFHay que subir tantas escaleras?"]] },
  { when: site("infirmary"), weight: 3, lines: [["iris", "\xA1Por fin un sitio limpio!"], ["iris", "Aqu\xED las camas, aqu\xED las hierbas."]] },
  { when: site("workshop"), weight: 3, lines: [["teo", "Un taller. Mi taller."], ["marta", "Con esto iremos el doble de r\xE1pido."]] },
  { when: (s) => s.job === "build" && s.there && s.w.buildings.some((b) => b.damaged), weight: 2.5, lines: [["teo", "Se rompe, se arregla."], ["marta", "Mejor hoy que con goteras."], ["*", "Queda como nuevo."]] },
  { when: at("look"), weight: 2, lines: [["noa", "\xA1He visto un barco! Creo."], ["*", "Nada. Solo mar."], ["bruno", "El horizonte no miente."], ["marta", "Vendr\xE1n. Hay que estar listos."], ["leo", "\xBFEso es una isla o una nube?"], ["teo", "Mucho mar."], ["iris", "Qu\xE9 bonito, y qu\xE9 lejos de todo."]] },
  { when: at("explore"), weight: 1.8, lines: [["noa", "\xBFY si hay un tesoro?"], ["*", "Por aqu\xED no hab\xEDa pasado nunca."], ["noa", "\xA1Huellas! Ah, son m\xEDas."], ["bruno", "Una isla se aprende andando."], ["iris", "Aqu\xED crecen plantas que no conozco."], ["teo", "Buen sitio para otra casa."], ["leo", "He o\xEDdo algo. V\xE1monos."], ["marta", "Hay que dibujar un mapa."]] },
  { when: (s) => at("mend")(s), weight: 1.5, lines: [["teo", "El hacha, como una navaja."], ["*", "Esta herramienta pide descanso."], ["marta", "Quien cuida la herramienta, cuida la mano."], ["bruno", "Remendar redes. Como de ni\xF1o."]] },
  { when: (s) => at("chat")(s) && !!s.mate, weight: 3, lines: [["*", "\xBFQu\xE9 echas m\xE1s de menos, {otro}?"], ["leo", "{otro}, \xBFdulce o salado?"], ["noa", "\xBFJugamos a algo, {otro}?"], ["bruno", "\xBFTe he contado lo de la ballena, {otro}?"], ["marta", "Buen trabajo hoy, {otro}."], ["iris", "Tienes mejor cara, {otro}."], ["teo", "{otro}. Hola."], ["noa", "{otro}, t\xFA eres mi persona favorita. Hoy."], ["bruno", "Esa cicatriz no me la hizo un tibur\xF3n, {otro}."], ["leo", "Si volvemos, {otro}, te invito a cenar."], ["iris", "\xBFHas dormido bien, {otro}?"], ["marta", "\xBFT\xFA crees que vamos bien, {otro}?"]] },
  { when: (s) => s.there && s.p.act === "argue" && !!s.mate, weight: 9, lines: [["*", "\xA1Siempre igual, {otro}!"], ["*", "\xA1Pues hazlo t\xFA!"], ["*", "No me hables as\xED."], ["marta", "\xA1Aqu\xED trabajamos todos, {otro}!"], ["leo", "\xA1Yo no he tocado tu comida!"], ["bruno", "En mi barco te quedabas sin postre."]] },
  { when: evening, weight: 2.5, lines: [["bruno", "Una vez vi una ola como esa monta\xF1a."], ["bruno", "Esta canci\xF3n es de mi puerto."], ["noa", "\xBFCu\xE1ntas estrellas hay? Llevo doscientas."], ["leo", "Ma\xF1ana, tortilla. Si aparece una gallina."], ["iris", "Mi madre estar\xEDa orgullosa de este fuego."], ["marta", "Ma\xF1ana, a las siete, en pie."], ["teo", "Se est\xE1 bien aqu\xED."], ["*", "Qu\xE9 bien huele el humo."], ["noa", "\xA1Una estrella fugaz! Pedid algo."], ["iris", "Hoy no se ha hecho da\xF1o nadie. Milagro."], ["leo", "Cantad m\xE1s bajo, que asust\xE1is la cena."], ["marta", "Hoy ha sido un buen d\xEDa."], ["bruno", "Bah. Ya he visto noches peores."], ["teo", "Mi abuelo hac\xEDa sillas. Buenas sillas."], ["*", "D\xEDa {dia}. Y aqu\xED seguimos."]] },
  { when: (s) => at("guard")(s), weight: 2, lines: [["*", "Todo tranquilo."], ["*", "Solo se oye el mar."], ["noa", "\xBFQu\xE9 ha sido eso? Un cangrejo."], ["leo", "No tengo miedo. No tengo miedo."], ["bruno", "La guardia de noche es la mejor."], ["marta", "Dormid. Yo vigilo."], ["iris", "Respiran todos. Bien."], ["teo", "Otro tronco al fuego."]] },
  { when: (s) => at("shelter")(s) && s.weather === "storm", weight: 2, lines: [["*", "Ya pasar\xE1."], ["leo", "\xBFY si jugamos a las cartas? No hay cartas."]] },
  { when: season("spring"), weight: 0.7, lines: [["noa", "\xA1Mirad cu\xE1ntas flores!"], ["iris", "La primavera trae buenas hierbas."], ["leo", "Huele a verde."]] },
  { when: season("summer"), weight: 0.7, lines: [["*", "Qu\xE9 calor."], ["iris", "Bebed agua, por favor."], ["leo", "Hoy se fr\xEDe un huevo en una piedra."], ["noa", "\xA1Al agua! \xBFNadie? \xBFNi un poco?"]] },
  { when: season("autumn"), weight: 0.9, lines: [["marta", "Hay que llenar la despensa."], ["bruno", "Los d\xEDas se acortan."], ["noa", "Las hojas parecen de fuego."], ["teo", "M\xE1s le\xF1a. Viene el fr\xEDo."]] },
  { when: season("winter"), weight: 0.9, lines: [["*", "Hace un fr\xEDo que pela."], ["iris", "Todos cerca del fuego esta noche."], ["marta", "Aguantar hasta la primavera. Eso es todo."], ["leo", "Sopa. Sopa para siempre."]] },
  { when: (s) => s.p.needs.spirit < 38 && s.job !== "sleep", weight: 2.5, lines: [["*", "No puedo m\xE1s."], ["*", "Quiero volver a casa."], ["noa", "Echo de menos a mi hermana."], ["bruno", "El mar me debe un barco."], ["leo", "Hoy no me apetece ni cocinar."], ["marta", "Si yo me rindo, nos rendimos todos."], ["iris", "A m\xED tambi\xE9n me cuida alguien, \xBFno?"], ["teo", "Mmm."]] },
  { when: (s) => fine(s) && out(s), weight: 0.6, lines: [["*", "Qu\xE9 buen d\xEDa hace."], ["noa", "La la la."], ["leo", "Podr\xEDa acostumbrarme a esto."], ["bruno", "No est\xE1 mal esta isla."], ["teo", "Bien."], ["marta", "Vamos bien. Muy bien."], ["iris", "Hoy todos tienen buena cara."]] },
  // Quienes llegan después hablan según su carácter; los niños, a su manera.
  { when: (s) => out(s) && !s.p.sick, weight: 1.2, lines: [
    ["prudent", "Mejor hacerlo dos veces que mal."],
    ["prudent", "Guardad algo. Siempre."],
    ["prudent", "No me gusta ese cielo."],
    ["impulsive", "\xA1Venga, que se hace tarde!"],
    ["impulsive", "\xA1Ya voy yo!"],
    ["impulsive", "Pensar es de lentos."],
    ["generous", "Coge de lo m\xEDo, {otro}."],
    ["generous", "\xBFAlguien necesita algo?"],
    ["generous", "Hay para todos."],
    ["selfish", "\xBFY a m\xED qui\xE9n me ayuda?"],
    ["selfish", "Eso era m\xEDo."],
    ["selfish", "Yo ya he hecho mi parte."],
    ["bossy", "T\xFA aqu\xED. T\xFA all\xED."],
    ["bossy", "As\xED no. Trae."],
    ["bossy", "{otro}, menos hablar."],
    ["joker", "Me pagan poco para esto."],
    ["joker", "\xBFSab\xE9is qu\xE9 le dijo una ola a otra?"],
    ["joker", "Hoy ceno fuera. Como siempre."],
    ["fearful", "\xBFHab\xE9is o\xEDdo eso?"],
    ["fearful", "Seguro que no es nada. \xBFNo?"],
    ["fearful", "No me dej\xE9is aqu\xED."],
    ["curious", "\xBFY esto para qu\xE9 sirve?"],
    ["curious", "\xBFQui\xE9n viv\xEDa aqu\xED antes?"],
    ["curious", "Mirad qu\xE9 bicho m\xE1s raro."],
    ["stubborn", "Lo har\xE9 a mi manera."],
    ["stubborn", "Ya dije yo que no."],
    ["stubborn", "No pienso cambiar de idea."],
    ["calm", "Todo llega."],
    ["calm", "Sin prisa."],
    ["calm", "Escuchad. Nada. Qu\xE9 bien."],
    ["proud", "Nadie lo hace como yo."],
    ["proud", "Mirad y aprended."],
    ["proud", "Lo he hecho sin ayuda."],
    ["caring", "\xBFHas comido, {otro}?"],
    ["caring", "Abr\xEDgate, que refresca."],
    ["caring", "Ven, que te miro esa mano."],
    ["kid", "\xA1Mira lo que he encontrado!"],
    ["kid", "\xBFPor qu\xE9 el mar no se acaba?"],
    ["kid", "\xA1A que no me pillas!"],
    ["kid", "De mayor ser\xE9 pirata."],
    ["kid", "\xBFCu\xE1nto falta para comer?"],
    ["kid", "Este cangrejo se llama Pepe."],
    ["kid", "\xA1Otra vez! \xA1Otra vez!"],
    ["kid", "He contado veinte gaviotas."],
    ["kid", "\xBFT\xFA tambi\xE9n fuiste {pequeno}?"],
    ["kid", "No tengo sue\xF1o."]
  ] },
  { when: (s) => out(s) && (s.w.graves.at(-1)?.minute ?? -Infinity) > Math.max(s.w.era.since, s.w.minute - 4 * DAY), weight: 2, lines: [["*", "Sigo guard\xE1ndole un sitio a {ausente}."], ["*", "{ausente} sabr\xEDa qu\xE9 hacer."], ["*", "Hoy he so\xF1ado con {ausente}."]] },
  { when: (s) => s.w.era.number > 1 && s.w.minute < s.w.era.since + 12 * DAY && out(s), weight: 2, lines: [["*", "Aqu\xED vivi\xF3 alguien."], ["*", "\xBFQu\xE9 les pasar\xEDa?"], ["*", "Estas ruinas a\xFAn sirven."], ["*", "El diario habla de esta playa."]] },
  { when: (s) => s.w.people.some((p) => ageOf(s.w, p) < 1) && out(s), weight: 1.2, lines: [["*", "Shhh, que se ha dormido."], ["*", "Esta noche no ha dormido nadie."], ["*", "Tiene tus orejas, {otro}."]] }
];
var LINES = GROUPS.reduce((n, g) => n + g.lines.length, 0);
var DOING = {
  chop: "Tala un \xE1rbol",
  fish: "Pesca",
  berries: "Coge bayas",
  mine: "Pica piedra",
  fibre: "Corta fibra",
  herbs: "Busca hierbas",
  farm: "Cuida el huerto",
  water: "Trae agua",
  cook: "Cocina",
  haul: "Va a por material",
  build: "Construye",
  nurse: "Cuida",
  look: "Vigila el mar",
  mend: "Arregla herramientas",
  explore: "Explora la isla",
  chat: "Charla un rato",
  council: "Tiene algo que decidir",
  bring: "Lleva lo recogido",
  deliver: "Lleva material",
  eat: "Come",
  drink: "Bebe",
  sleep: "Duerme",
  rest: "Descansa junto al fuego",
  guard: "Hace la guardia",
  shelter: "Se resguarda"
};
var explain = (w, p) => {
  const t = p.task;
  if (!t) return { doing: "Piensa qu\xE9 hacer", why: "" };
  const b = t.job === "build" || t.job === "haul" || t.job === "deliver" ? w.buildings[t.target ?? -1] : void 0, name = b ? planOf(b).name : "";
  const doing = p.sick && t.job === "sleep" ? "Guarda cama" : b ? t.job === "build" ? `${b.damaged ? "Arregla" : "Construye"} ${name}` : `${DOING[t.job]} para ${name}` : t.job === "nurse" ? `Cuida a ${w.people[t.target ?? -1]?.name ?? "alguien"}` : DOING[t.job];
  const food = `queda comida para ${daysOfFood(w)}`, WHY = {
    chop: `quedan ${Math.floor(w.stock.wood)} de madera`,
    fish: food,
    berries: food,
    farm: food,
    mine: `quedan ${Math.floor(w.stock.stone)} de piedra`,
    fibre: `quedan ${Math.floor(w.stock.fibre)} de fibra`,
    herbs: `quedan ${Math.floor(w.stock.medicine)} medicinas`,
    water: `quedan ${Math.floor(w.stock.water)} de agua`,
    cook: "la comida caliente cunde m\xE1s",
    eat: "tiene hambre",
    drink: "tiene sed",
    sleep: p.sick ? "se est\xE1 recuperando" : "necesita descansar",
    guard: "esta noche le toca",
    nurse: "est\xE1 en cama",
    look: "por si pasa un barco",
    mend: "no hay nada m\xE1s urgente",
    explore: "no hay nada m\xE1s urgente",
    chat: "no hay nada m\xE1s urgente",
    council: "no puede esperar",
    rest: "ha acabado el d\xEDa",
    shelter: "espera a que mejore el tiempo"
  };
  return { doing, why: b && missing(b) > 0 && t.job !== "build" ? bySea(w, b) && w.cargo < 1 ? "faltan cajas para la obra" : "falta material en la obra" : b ? b.damaged ? "est\xE1 roto" : "es lo que m\xE1s falta hace" : WHY[t.job] ?? "" };
};
var daysOfFood = (w) => {
  const d = Math.floor((w.stock.food + w.pot) / Math.max(1, w.people.length) / 2);
  return d === 0 ? "menos de un d\xEDa" : d === 1 ? "1 d\xEDa" : `${d} d\xEDas`;
};

// engine/bonds.ts
var FRIEND = 50;
var FOE = -30;
var bond = (w, a, b) => a === b ? 0 : w.bonds[pairKey(a.id, b.id)] ?? 0;
var worth = (m, minute) => m.weight - (minute - m.minute) / DAY / 10;
var strongest = (p, minute, n = 3) => p.memories.toSorted((a, b) => worth(b, minute) - worth(a, minute)).slice(0, n);

// engine/village.ts
var PLAN = { open: 2 * 60, close: 6 * 60 };
var byId = (w, id) => w.people.find((p) => p.id === id) ?? null;
var chiefOf = (w) => byId(w, w.village.chief?.id);
var support = (w) => {
  const c2 = chiefOf(w), rest = grown(w).filter((p) => p !== c2);
  return c2 && rest.length ? rest.reduce((a, p) => a + bond(w, c2, p), 0) / rest.length : 0;
};
var LETTER = 300;

// viewer/panel.ts
var SEASON = { spring: "Primavera", summer: "Verano", autumn: "Oto\xF1o", winter: "Invierno" };
var SKY = { clear: "Despejado", cloudy: "Nubes", rain: "Lluvia", storm: "Tormenta", fog: "Niebla" };
var NEED = { hunger: "Comida", thirst: "Bebida", sleep: "Sue\xF1o", health: "Salud", spirit: "\xC1nimo" };
var SKILL = { chop: "talar", fish: "pescar", gather: "recoger", mine: "picar", build: "construir", cook: "cocinar", heal: "curar", farm: "el huerto" };
var FOCUS = { food: "Comida", build: "Obras", gather: "Material", care: "Cuidados", explore: "Explorar", rest: "Descanso" };
var ROLE = { food: "la comida", build: "las obras", care: "los cuidados" };
var names = (list) => list.join(", ").replace(/, ([^,]*)$/, (_, n) => `${/^I[^aeou]/.test(n) ? " e " : " y "}${n}`);
var el = (tag, cls, text = "") => {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
};
var set = (e, text) => {
  if (e.textContent !== text) e.textContent = text;
};
var makePanel = (root, on) => {
  const now = el("div", "now"), day = el("strong", ""), rest = el("span", ""), stock = el("span", "stock"), tools = el("div", "tools"), talk = el("div", "talk"), news = el("div", "news"), lost = el("div", "lost", "Sin conexi\xF3n con la isla. Reintentando\u2026");
  now.append(day, rest, stock);
  lost.hidden = true;
  news.setAttribute("role", "status");
  const button = (label2, title2, act) => {
    const b = el("button", "", label2);
    b.title = title2;
    b.setAttribute("aria-label", title2);
    b.onclick = act;
    return b;
  };
  const hide = button("Aa", "", () => toggle()), toggle = () => {
    const bare = document.body.classList.toggle("bare"), title2 = `${bare ? "Mostrar" : "Esconder"} los textos (tecla H)`;
    hide.title = title2;
    hide.setAttribute("aria-label", title2);
    hide.classList.toggle("on", bare);
  };
  hide.title = "Esconder los textos (tecla H)";
  hide.setAttribute("aria-label", hide.title);
  hide.className = "keep";
  const bell = el("div", "bell"), work2 = el("div", "work"), report = el("section", "report"), gist = el("p", ""), title = document.title, since = Date.now();
  bell.hidden = work2.hidden = report.hidden = true;
  bell.setAttribute("role", "alert");
  work2.setAttribute("role", "status");
  report.setAttribute("role", "status");
  report.append(gist, button("\xD7", "Cerrar el resumen", () => {
    report.hidden = true;
    closed = gist.textContent;
  }));
  let loud = localStorage.getItem("campana") === "s\xED", ringing = false, closed = null, audio = null;
  const ring = () => {
    audio ??= new AudioContext();
    void audio.resume();
    for (const [at2, high] of [[0, 1], [0.35, 1]]) for (const [k, loudness] of [[1, 0.16], [2.76, 0.07], [5.4, 0.03]]) {
      const o = audio.createOscillator(), g = audio.createGain(), from = audio.currentTime + at2;
      o.frequency.value = 660 * k * high;
      g.gain.setValueAtTime(loudness, from);
      g.gain.exponentialRampToValueAtTime(1e-4, from + 1.6 / Math.sqrt(k));
      o.connect(g).connect(audio.destination);
      o.start(from);
      o.stop(from + 1.7);
    }
  };
  const sound = button("", "", () => {
    loud = !loud;
    localStorage.setItem("campana", loud ? "s\xED" : "no");
    label();
    if (loud) ring();
  }), label = () => {
    const t = loud ? "Quitar el sonido de la campana" : "Que suene la campana cuando Claude espera";
    sound.textContent = loud ? "\u{1F514}" : "\u{1F515}";
    sound.title = t;
    sound.setAttribute("aria-label", t);
  };
  label();
  tools.append(
    sound,
    button("\u2212", "Alejar", () => on.zoom(-1)),
    button("+", "Acercar", () => on.zoom(1)),
    button("\u25CE", "C\xE1mara autom\xE1tica", () => on.follow()),
    button("Aldea", "Qui\xE9n manda en la aldea", () => {
      hall.hidden = !hall.hidden;
      diary.hidden = true;
      ruled = "";
    }),
    button("Diario", "Diario de la isla", () => {
      diary.hidden = !diary.hidden;
      hall.hidden = true;
      written = "";
    }),
    hide,
    button("\u26F6", "Pantalla completa", () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen();
    })
  );
  addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLTextAreaElement) {
      if (e.key === "Escape") e.target.blur();
      return;
    }
    if (e.key === "h" || e.key === "H") toggle();
    if (e.key === "Escape") {
      diary.hidden = hall.hidden = true;
      on.close();
    }
  });
  const card = el("section", "card"), name = el("h2", ""), doing = el("p", "doing"), why = el("p", "why"), home = el("p", "home"), good = el("p", "good"), traits = el("p", "traits"), ties = el("p", "ties"), past = el("ul", "past"), bars = el("div", "bars"), fills = /* @__PURE__ */ new Map();
  for (const k of NEEDS) {
    const bar = el("div", "bar"), fill = el("i", "");
    bar.append(fill);
    bars.append(el("span", "", NEED[k]), bar);
    fills.set(k, fill);
  }
  card.append(name, button("\xD7", "Cerrar la ficha", () => on.close()), traits, home, doing, why, bars, good, ties, past);
  card.hidden = true;
  const tale = el("section", "tale"), what = el("p", "what"), choices = el("ol", "choices"), decides = el("p", "decides");
  tale.append(what, choices, decides);
  tale.hidden = true;
  tale.setAttribute("role", "status");
  const diary = el("section", "diary"), pages = el("div", "pages");
  diary.append(el("h2", "", "Diario de la isla"), button("\xD7", "Cerrar el diario", () => {
    diary.hidden = true;
  }), pages);
  diary.hidden = true;
  const hall = el("section", "diary hall"), rules = el("div", "pages");
  const letter = el("form", "letter"), field = el("textarea", ""), post = el("button", "", "Enviar"), drop = el("button", "", "Quitar"), answer = el("p", "answer");
  field.maxLength = LETTER;
  field.rows = 2;
  field.placeholder = "Escribe al jefe lo que quieres que haga\u2026";
  field.setAttribute("aria-label", "Mensaje para el jefe");
  drop.type = "button";
  answer.setAttribute("role", "status");
  let trouble2 = "";
  const send = async (text) => {
    post.disabled = drop.disabled = true;
    try {
      const r = await fetch("/mensaje", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
      if (!r.ok) throw new Error(String(r.status));
      trouble2 = text && (await r.json()).mind === "code" ? "Ahora la IA no puede contestar. El jefe lo leer\xE1 cuando pueda." : "";
      field.value = "";
    } catch {
      trouble2 = "No se ha podido enviar. Prueba otra vez.";
    }
    post.disabled = drop.disabled = false;
  };
  letter.onsubmit = (e) => {
    e.preventDefault();
    if (field.value.trim() && !post.disabled) void send(field.value);
  };
  field.onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      letter.requestSubmit();
    }
  };
  drop.onclick = () => void send("");
  const row = el("div", "row");
  row.append(answer, drop, post);
  letter.append(field, row);
  hall.append(el("h2", "", "La aldea"), button("\xD7", "Cerrar la aldea", () => {
    hall.hidden = true;
  }), letter, rules);
  hall.hidden = true;
  let told = -1, written = "", ruled = "";
  const govern = (w) => {
    const a = w.village.advice;
    drop.hidden = !a;
    set(answer, a?.reply ? `\xAB${a.text}\xBB \u2014 ${a.by}: \xAB${a.reply}\xBB` : !a ? trouble2 : `\xAB${a.text}\xBB \u2014 ${trouble2 || (chiefOf(w) ? `${chiefOf(w).name} ${chiefOf(w).sick ? "no se encuentra bien. Lo leer\xE1 al curarse." : "a\xFAn no lo ha le\xEDdo."}` : "Lo leer\xE1 quien salga elegido.")}`);
    const v = w.village, chief = chiefOf(w), today = momentAt(w.minute).day, key = [today, chief?.id, v.order?.day, v.rules.length, v.rules.at(-1)?.minute, v.council?.day, v.council?.turn, v.council?.open, v.project?.minute, v.project?.started, w.buildings.filter(inWork).map((b) => `${b.slot}${Math.floor(b.done * 20)}${missing(b) > 0}`).join("/"), ...w.people.map((p2) => `${p2.id}${p2.plan?.focus}${p2.plan?.obeys}`)].join();
    if (hall.hidden || ruled === key) return;
    ruled = key;
    const out2 = [], list = (rows) => {
      const ol = el("ol", "");
      ol.append(...rows.map(([cls, a2, b]) => {
        const li = el("li", cls);
        li.append(el("b", "", a2), el("span", "", b));
        return li;
      }));
      out2.push(ol);
    };
    if (!chief) out2.push(el("p", "", w.people.length ? "Nadie manda todav\xEDa. Se vota a mediod\xEDa, si hay al menos tres adultos." : "No hay nadie."));
    else {
      const s = support(w), days = Math.max(0, today - momentAt(v.chief.since).day);
      out2.push(el("h3", "", `${chief.woman ? "Jefa" : "Jefe"}: ${chief.name}`), el("p", "", `Manda desde hace ${days === 1 ? "1 d\xEDa" : `${days} d\xEDas`}, con ${v.chief.votes} de ${v.chief.of} votos. ${s > 35 ? "Le quieren mucho." : s > 12 ? "Tiene buen apoyo." : s > 0 ? "Tiene un apoyo justo." : "Le queda poco apoyo."}`));
      if (v.order) {
        out2.push(el("h3", "", `\xD3rdenes del d\xEDa ${v.order.day}`), el("p", "quote", `\xAB${v.order.text}\xBB`));
        list(grown(w).flatMap((p2) => {
          const t = v.order.tasks.find((x) => x.who === p2.id), own = p2.plan;
          return !t ? [] : [[own?.obeys === false ? "no" : "", p2.name, own?.obeys === false && own.focus !== t.focus ? `${FOCUS[t.focus]}. No hace caso: ${FOCUS[own.focus].toLowerCase()}` : FOCUS[t.focus]]];
        }));
      }
    }
    const works = w.buildings.filter(inWork), p = v.project;
    if (works.length || p) {
      out2.push(el("h3", "", "Obras"));
      if (p) out2.push(el("p", "", `${p.who ? `${p.who} eligi\xF3` : "Se eligi\xF3"} ${p.name}${p.text ? `: \xAB${p.text}\xBB` : "."}`));
      list(works.map((b) => ["", `${Math.floor(b.done * 100)} %`, `${planOf(b).name.replace(/^./, (c2) => c2.toUpperCase())}${b.damaged ? ", por un destrozo" : ""}${missing(b) > 0 ? bySea(w, b) && w.cargo < 1 ? ". Esperando cajas: llegan cuando trabajas con Claude Code" : ". Falta material" : ""}`]));
      if (p && !p.started) out2.push(el("p", "", "Empieza cuando acabe lo que hay entre manos."));
    }
    const heard = v.council?.voices.filter((x) => x.by && (!v.council.open || v.council.voices.indexOf(x) < v.council.turn)) ?? [];
    if (heard.length) {
      out2.push(el("h3", "", `Consejo del d\xEDa ${v.council.day}`));
      list(heard.map((x) => ["", w.people.find((p2) => p2.id === x.who)?.name ?? "\u2014", `Por ${ROLE[x.role]}, ${x.hands ? `quiere ${x.hands === 1 ? "una persona" : `${x.hands} personas`}` : "no pide a nadie"}: \xAB${x.text}\xBB`]));
    }
    out2.push(el("h3", "", "Cuaderno de los jefes"));
    if (v.rules.length) list(v.rules.toReversed().map((r) => ["", `D\xEDa ${momentAt(r.minute).day}`, `${r.text} \u2014 ${r.by}`]));
    else out2.push(el("p", "", "Todav\xEDa no hay nada escrito."));
    rules.replaceChildren(...out2);
  };
  const read = (w) => {
    const key = `${w.chronicle.length} ${w.chronicle.at(-1)?.minute ?? 0} ${w.chronicle.at(-1)?.text ?? ""}`;
    if (diary.hidden || written === key) return;
    written = key;
    const eras = [];
    for (const e of w.chronicle) {
      if (!eras.length || e.kind === "era" && !e.text.startsWith("No queda")) eras.push([]);
      eras.at(-1).push(e);
    }
    const first2 = w.era.number - eras.length;
    pages.replaceChildren(...eras.flatMap((list, i) => {
      const lines = el("ol", "");
      lines.append(...list.toReversed().map((e) => {
        const li = el("li", e.kind);
        li.append(el("b", "", `D\xEDa ${momentAt(e.minute).day}`), el("span", "", e.text));
        return li;
      }));
      return [[el("h3", "", `Grupo ${Math.max(1, first2 + i + 1)}`), lines]];
    }).reverse().flat());
  };
  root.append(bell, work2, report, now, tools, talk, news, tale, card, diary, hall, lost);
  const alive = /* @__PURE__ */ new Map();
  return {
    desk(d, online) {
      const asks = online ? d.waiting : 0, n = online ? asks || d.finished : 0, text = asks > 1 ? `${asks} sesiones de Claude te esperan` : asks ? "Claude te espera" : "Claude ha terminado";
      if (n && !ringing && loud) ring();
      ringing = n > 0;
      bell.hidden = !n;
      if (n) set(bell, `\u{1F514} ${text}`);
      const busy = online && !n ? d.busy : 0;
      work2.hidden = !busy;
      if (busy) set(work2, busy > 1 ? `\u{1F528} ${busy} sesiones de Claude trabajando` : "\u{1F528} Claude est\xE1 trabajando");
      const head2 = n ? `\u{1F514} ${text}` : title;
      if (document.title !== head2) document.title = head2;
      if (d.news) set(gist, d.news);
      report.hidden = !gist.textContent || closed === gist.textContent || Date.now() - since > 6e4;
    },
    show(m, w, world, online) {
      read(world);
      govern(world);
      const n = world.people.length;
      const h = Math.floor(m.hour), min = Math.floor((m.hour - h) * 6) * 10;
      set(day, `D\xEDa ${m.day}`);
      set(rest, `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")} \xB7 ${SEASON[m.season]} \xB7 ${w === "rain" && m.season === "winter" ? "Nieve" : SKY[w]}`);
      set(stock, n ? `${n === 1 ? "1 persona" : `${n} personas`} \xB7 Comida para ${daysOfFood(world)} \xB7 Agua ${Math.floor(world.stock.water)}${world.mode === "work" ? ` \xB7 Cajas ${Math.floor(world.cargo)}` : ""}` : "La isla est\xE1 vac\xEDa");
      const last = world.news.at(-1);
      set(news, !n ? "No queda nadie. La selva vuelve a cubrir el campamento." : last && world.minute - last.minute < 720 && tale.hidden ? `D\xEDa ${momentAt(last.minute).day}. ${last.text}` : "");
      lost.hidden = online;
    },
    tale(world, d, chosen) {
      tale.hidden = !d;
      if (!d) return;
      if (told !== d.id) {
        told = d.id;
        set(what, d.text);
        choices.replaceChildren(...d.options.map((o) => el("li", "", o.text)));
      }
      [...choices.children].forEach((li, i) => {
        li.className = chosen === null ? "" : d.options[i].id === chosen ? "chosen" : "passed";
      });
      const name2 = world.people.find((p) => p.id === d.people[0])?.name ?? "";
      set(decides, chosen === null ? `${name2} lo est\xE1 pensando\u2026` : world.story.last?.news ?? "");
    },
    card(world, p) {
      card.hidden = !p;
      if (!p) return;
      const say = explain(world, p);
      const age = ageOf(world, p), named = (ids) => names(world.people.filter((q) => ids.includes(q.id)).map((q) => q.name)), kids = names(world.people.filter((q) => q.parents.includes(p.id)).map((q) => q.name)), folks = named(p.parents);
      set(name, `${p.name}, ${age ? `${age} ${age === 1 ? "a\xF1o" : "a\xF1os"}` : "reci\xE9n nacid" + (p.woman ? "a" : "o")}`);
      const boss = chiefOf(world), role = world.village.council?.voices.find((x) => x.who === p.id)?.role;
      set(home, [p === boss ? `Es ${p.woman ? "la jefa" : "el jefe"} de la aldea.` : role ? `En el consejo lleva ${ROLE[role]}.` : "", boss && p.plan?.obeys === false ? `Hoy no hace caso a ${boss.name}.` : "", p.partner ? `Pareja de ${named([p.partner])}.` : "", folks ? `${p.woman ? "Hija" : "Hijo"} de ${folks}.` : "", kids ? `Con hijos: ${kids}.` : ""].filter(Boolean).join(" "));
      home.hidden = !home.textContent;
      set(doing, `${say.doing}.`);
      set(why, say.why ? `Porque ${say.why}.` : "");
      for (const [k, e] of fills) {
        const v = Math.round(p.needs[k]);
        e.style.width = `${v}%`;
        e.className = v < 25 ? "low" : v < 50 ? "mid" : "";
        e.parentElement.title = `${v} de 100`;
      }
      set(traits, `${natureOf(p).words}.`.replace(/^./, (c2) => c2.toUpperCase()));
      const near = world.people.filter((q) => q !== p).map((q) => ({ name: q.name, v: bond(world, p, q) })).sort((a, b) => b.v - a.v), list = (from) => names(from.map((q) => q.name));
      const friends = near.filter((q) => q.v >= FRIEND), fine2 = near.filter((q) => q.v >= 20 && q.v < FRIEND), cold = near.filter((q) => q.v < -5 && q.v > FOE), foes = near.filter((q) => q.v <= FOE);
      set(ties, [friends.length ? `Es amigo de ${list(friends)}.`.replace("amigo", p.woman ? "amiga" : "amigo") : "", fine2.length ? `Se lleva bien con ${list(fine2)}.` : "", cold.length ? `Se lleva mal con ${list(cold)}.` : "", foes.length ? `No se habla con ${list(foes)}.` : ""].filter(Boolean).join(" "));
      const kept = strongest(p, world.minute).map((x) => `D\xEDa ${momentAt(x.minute).day}: ${x.text}`), key = kept.join("\n");
      if (past.dataset.key !== key) {
        past.dataset.key = key;
        past.replaceChildren(...kept.map((t) => el("li", "", t)));
      }
      good.hidden = age < GROWN;
      set(good, `Se le da bien ${Object.entries(p.skill).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => SKILL[k]).join(" y ")}.`);
    },
    bubbles(list) {
      const seen = new Set(list.map((b) => b.key));
      for (const [k, e] of alive) if (!seen.has(k)) {
        e.remove();
        alive.delete(k);
      }
      for (const b of list) {
        let e = alive.get(b.key);
        if (!e) {
          e = el("div", b.place ? "place" : b.name ? "bubble" : b.text === "z" ? "dream" : "mood");
          if (b.name) e.append(el("b", "", b.name));
          e.append(el("span", "", b.text));
          talk.append(e);
          alive.set(b.key, e);
        }
        e.style.transform = `translate(${Math.round(b.x)}px, ${Math.round(b.y)}px) translate(-50%, -100%)`;
      }
    }
  };
};

// viewer/people.ts
var CAST = [
  { id: "marta", name: "Marta", look: { skin: "#f6c5a0", hair: "#b5502d", cut: "tail", top: "#3b82c4", legs: "#7a6350", hat: "cap", size: 1.08 } },
  { id: "leo", name: "Leo", look: { skin: "#e8b084", hair: "#5a3a2c", cut: "curly", top: "#f6a63c", legs: "#4c7494", size: 1.1 } },
  { id: "iris", name: "Iris", look: { skin: "#b67d56", hair: "#3a2a32", cut: "bun", top: "#f8f8f0", legs: "#3f9a92", skirt: true, size: 1.06 } },
  { id: "bruno", name: "Bruno", look: { skin: "#f0bd96", hair: "#e6e6de", cut: "bald", beard: true, top: "#d2503f", legs: "#565e6c", hat: "straw", size: 1.08 } },
  { id: "noa", name: "Noa", look: { skin: "#fbd3ae", hair: "#f2cb62", cut: "long", top: "#a56cd2", legs: "#c56a92", hat: "band", size: 0.94 } },
  { id: "teo", name: "Teo", look: { skin: "#9a6545", hair: "#33231f", cut: "short", beard: true, top: "#5fae4e", legs: "#8a7046", size: 1.14 } }
];
var HAIR = ["#33231f", "#5a3a2c", "#b5502d", "#f2cb62", "#8a5a3a", "#1f1b22"];
var TOP = ["#3b82c4", "#f6a63c", "#f8f8f0", "#d2503f", "#a56cd2", "#5fae4e", "#2f9e94", "#e87fa0", "#e8d05a", "#7d8fd0", "#c97234", "#8fc7dd"];
var LEGS = ["#7a6350", "#4c7494", "#3f9a92", "#565e6c", "#8a7046", "#6b5a7d"];
var HERS = ["long", "bun", "curly", "tail", "long", "short"];
var HIS = ["short", "curly", "curly", "tail", "bald", "short"];
var mixed = (a, b, t) => {
  const n = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(n(a, i) + (n(b, i) - n(a, i)) * t).toString(16).padStart(2, "0")).join("")}`;
};
var lookOf = (p, age) => {
  const { skin, hair, cut, top } = p.genes, own = CAST.find((c2) => c2.id === p.id)?.look, child = age < 14;
  const base = own ?? {
    skin: skin < 0.5 ? mixed("#fbd3ae", "#d29a70", skin * 2) : mixed("#d29a70", "#7d4f36", skin * 2 - 1),
    hair: HAIR[hair % HAIR.length],
    cut: child && !p.woman ? cut % 2 ? "curly" : "short" : (p.woman ? HERS : HIS)[cut % 6],
    beard: !p.woman && !child && age > 24 && p.mark % 2 === 0,
    top: TOP[top % TOP.length],
    legs: LEGS[(p.mark >> 1) % LEGS.length],
    skirt: p.woman && p.mark % 3 === 0,
    size: (p.woman ? 1.03 : 1.09) + (p.mark % 5 - 2) * 0.02,
    ...child ? {} : [{}, {}, { hat: "straw" }, { hat: "band" }, {}][p.mark % 5]
  };
  return { ...base, hair: age > 48 ? mixed(base.hair, "#e6e6de", Math.min(1, (age - 48) / 16)) : base.hair, size: base.size * (age >= 16 ? 1 : 0.46 + age / 16 * 0.54) };
};
var WOOD = "#b07c4c";
var BOOT = "#7a4b30";
var EYE = "#2c1c1a";
var head = (b, m, l, pose) => {
  const { act, t, mood } = pose, asleep = act === "sleep", angry = act === "argue" || mood === "angry", sad = mood === "sad", { skin, hair, cut } = l;
  const [cr, cg, cb] = blend(skin, "#f0705f", 0.42), cheek = [cr, cg, cb, 0];
  b.put("sphere", m, 0, 0, 0, 0.225, 0.21, 0.212, skin);
  for (const s of [-1, 1]) {
    b.put("sphere", m, s * 0.222, -0.02, 0, 0.04, 0.052, 0.035, skin);
    if (asleep || Math.sin(t * 0.9) > 0.988) b.rod(m, [s * 0.05, -8e-3, 0.208], [s * 0.11, -8e-3, 0.194], 8e-3, EYE);
    else {
      b.put("sphere", m, s * 0.08, 0, 0.193, 0.026, 0.036, 0.016, EYE);
      b.put("blob", m, s * 0.08 + 0.01, 0.013, 0.207, 9e-3, 0.01, 5e-3, glow("#ffffff"));
    }
    b.put("sphere", m, s * 0.135, -0.062, 0.166, 0.034, 0.022, 0.012, cheek);
    const inner = angry ? -0.022 : sad ? 0.018 : 0, brow = blend(hair, "#2c1c1a", 0.25);
    b.rod(m, [s * 0.045, 0.062 + inner, 0.205], [s * 0.112, 0.062 - inner * 0.6, 0.188], 9e-3, brow);
  }
  if (l.beard) {
    b.put("sphere", m, 0, -0.09, 0.05, 0.2, 0.135, 0.165, hair);
    b.put("sphere", m, 0, -0.03, 0.218, 0.028, 0.022, 0.02, skin);
  } else b.put("sphere", m, 0, -0.035, 0.212, 0.02, 0.016, 0.016, skin);
  const lip = l.beard ? "#ffe9dc" : "#a84a44", front = l.beard ? 0.212 : 0.196;
  if ((pose.speaking || act === "argue") && !asleep) b.put("sphere", m, 0, -0.088, front, 0.03, 0.01 + Math.abs(Math.sin(t * 11)) * 0.02, 0.012, l.beard ? "#c9605a" : "#8a2f2c");
  else for (let i = -3; i <= 3; i++) b.put("blob", m, i * 0.0155, -0.083 + (angry || sad ? -1 : 1) * i * i * 22e-4, front - Math.abs(i) * 25e-4, 0.011, 9e-3, 9e-3, lip);
  if (cut === "bald") b.put("sphere", m, 0, -0.03, -0.05, 0.232, 0.15, 0.19, hair);
  else {
    b.put("sphere", m, 0, 0.04, -0.035, 0.236, 0.215, 0.215, hair);
    b.put("sphere", m, 0.07, 0.135, 0.085, 0.13, 0.075, 0.1, hair);
    b.put("sphere", m, -0.09, 0.125, 0.08, 0.11, 0.07, 0.1, hair);
  }
  if (cut === "curly") for (const [x, y, z] of [[-0.15, 0.14, 0.08], [0, 0.2, 0.08], [0.15, 0.14, 0.08], [-0.19, 0.1, -0.08], [0.19, 0.1, -0.08], [0, 0.21, -0.09], [-0.1, 0.21, 0], [0.1, 0.21, 0], [0, 0.05, -0.23]]) b.put("sphere", m, x, y, z, 0.085, 0.08, 0.085, hair);
  if (cut === "bun") {
    b.put("sphere", m, 0, 0.26, -0.07, 0.1, 0.09, 0.1, hair);
    b.put("cyl", m, 0, 0.2, -0.065, 0.075, 0.03, 0.075, "#3f9a92");
  }
  if (cut === "tail") {
    b.put("sphere", m, 0, 0.03, -0.26, 0.05, 0.05, 0.05, "#ffd65c");
    b.put("sphere", m, 0, -0.07, -0.31, 0.07, 0.15, 0.065, hair);
  }
  if (cut === "long") {
    b.put("sphere", m, 0, -0.13, -0.11, 0.215, 0.22, 0.12, hair);
    for (const s of [-1, 1]) b.put("sphere", m, s * 0.19, -0.08, 0.02, 0.05, 0.15, 0.07, hair);
  }
  if (l.hat === "cap" && !asleep) {
    b.put("sphere", m, 0, 0.17, -0.01, 0.215, 0.1, 0.21, "#ffffff");
    b.put("cyl", m, 0, 0.105, -5e-3, 0.222, 0.055, 0.215, "#23466e");
    b.put("sphere", m, 0, 0.115, 0.2, 0.15, 0.014, 0.09, "#1c3858");
    b.put("sphere", m, 0, 0.16, 0.2, 0.026, 0.026, 0.02, "#ffd65c");
  }
  if (l.hat === "straw" && !asleep) {
    b.put("sphere", m, 0, 0.11, 0, 0.4, 0.028, 0.39, "#f0c25c");
    b.put("sphere", m, 0, 0.14, 0, 0.215, 0.17, 0.21, "#f6d078");
    b.put("cyl", m, 0, 0.125, 0, 0.219, 0.04, 0.214, "#d2503f");
  }
  if (l.hat === "band") {
    b.put("cyl", m, 0, 0.075, -0.012, 0.241, 0.045, 0.226, "#ee5a50");
    b.put("sphere", m, 0.03, 0.08, -0.25, 0.05, 0.03, 0.03, "#ee5a50");
  }
  if (l.chief && !asleep) {
    b.put("cyl", m, 0, 0.1, -0.012, 0.246, 0.03, 0.234, "#b0592e");
    for (const [x, tall, color] of [[-0.1, 0.27, "#f2b84a"], [0, 0.35, "#ee5a50"], [0.1, 0.27, "#4bb9d6"]]) {
      b.rod(m, [x * 0.8, 0.12, -0.2], [x * 1.7, 0.12 + tall, -0.27], 0.012, "#fff6df");
      b.put("sphere", m, x * 1.5, 0.12 + tall * 0.72, -0.25, 0.052, tall * 0.42, 0.02, color);
    }
  }
};
var drawPerson = (b, l, place, heading, pose) => {
  const { act, t } = pose, { top, legs, skin } = l;
  let m = mul(mul(move(...place), turnY(heading)), scale(l.size, l.size, l.size));
  if (act === "sleep") {
    const breath = Math.sin(t * 1.6) * 0.012;
    b.put("box", m, 0, 0.025, 0, 0.27, 0.025, 0.58, "#e3c88d");
    b.put("box", m, 0, 0.08, 0.42, 0.2, 0.05, 0.12, "#fff6df");
    b.put("box", m, 0, 0.12, -0.12, 0.23, 0.09 + breath, 0.36, top);
    b.put("box", m, 0, 0.135, 0.2, 0.235, 0.085 + breath, 0.05, blend(top, "#ffffff", 0.55));
    head(b, mul(mul(m, move(0, 0.24, 0.42)), turnX(-1.25)), l, pose);
    return;
  }
  const walk = act === "walk" || act === "carry", sit = act === "sit" || act === "eat", hit = act === "chop" || act === "build" || act === "dig", bent = act === "gather" || act === "heal";
  const stride = walk ? Math.sin(t * 14) : 0, swing = ((1 + Math.sin(t * 5)) / 2) ** 3, hip = sit ? 0.1 : 0.27;
  for (const s of [-1, 1]) {
    if (sit) {
      b.rod(m, [s * 0.08, 0.09, 0], [s * 0.1, 0.13, 0.2], 0.062, legs);
      b.rod(m, [s * 0.1, 0.13, 0.2], [s * 0.1, 0.06, 0.32], 0.055, legs);
      b.put("sphere", m, s * 0.1, 0.045, 0.36, 0.06, 0.045, 0.085, BOOT);
      continue;
    }
    const lift = Math.max(0, s * stride) * 0.06, z = s * stride * 0.13;
    b.rod(m, [s * 0.08, hip, 0], [s * 0.085, 0.08 + lift, z], 0.064, legs);
    b.put("sphere", m, s * 0.085, 0.045 + lift, z + 0.025, 0.068, 0.05, 0.095, BOOT);
  }
  const sway = sit && pose.mood === "music" ? Math.sin(t * 3) * 0.02 : 0;
  m = mul(mul(m, move(sway, hip - 0.27 + (walk ? Math.abs(stride) * 0.03 : Math.sin(t * 2) * 6e-3), bent ? -0.05 : 0)), turnX(hit ? swing * 0.25 : bent ? 0.32 : 0));
  b.put("sphere", m, 0, 0.4, 0, 0.165, 0.2, 0.135, top);
  b.put("sphere", m, 0, 0.31, 0, 0.17, 0.1, 0.142, l.skirt ? legs : top);
  if (l.skirt) b.put("taper", m, 0, sit ? 0.23 : 0.17, 0, 0.205, sit ? 0.1 : 0.17, 0.175, legs);
  else b.put("cyl", m, 0, 0.275, 0, 0.158, 0.035, 0.133, BOOT);
  const arm = (s, elbow, hand) => {
    b.rod(m, [s * 0.15, 0.5, 0], elbow, 0.046, top);
    b.rod(m, elbow, hand, 0.043, top);
    b.put("sphere", m, ...hand, 0.056, 0.056, 0.056, skin);
  };
  if (pose.wave) {
    const w = Math.sin(t * 9) * 0.14;
    arm(-1, [-0.24, 0.38, -0.02], [-0.22, 0.28, 0.06]);
    arm(1, [0.3, 0.66, 0.04], [0.3 + w, 0.94, 0.06]);
  } else if (act === "carry") {
    arm(-1, [-0.27, 0.62, 0.05], [-0.22, 1, 0.05]);
    arm(1, [0.27, 0.62, 0.05], [0.22, 1, 0.05]);
    const load = pose.load ?? "wood", goods = { food: "#f0803c", stone: "#a9ada9", fibre: "#8fd268", medicine: "#7cc45f", water: "#4bb9d6" };
    if (load !== "wood") {
      b.put("taper", m, 0, 1.03, 0.03, 0.2, 0.17, 0.2, load === "water" ? "#b98556" : "#d2a469");
      if (load === "water") b.put("cyl", m, 0, 1.19, 0.03, 0.17, 0.01, 0.17, goods.water);
      else for (const [x, z] of [[-0.08, 0], [0.08, 0.03], [0, 0.1], [0, -0.06], [0.02, 0.03]]) b.put("blob", m, x, 1.22, z + 0.02, 0.075, 0.065, 0.075, goods[load]);
    } else for (const [y, z] of [[0, -0.09], [0, 0.09], [0.13, 0]]) {
      b.rod(m, [-0.42, 1.09 + y, z], [0.42, 1.09 + y, z], 0.07, WOOD, false);
      for (const s of [-1, 1]) b.put("sphere", m, s * 0.42, 1.09 + y, z, 0.012, 0.07, 0.07, "#edcb95");
    }
  } else if (hit) {
    const a = act === "dig" ? 1.9 + swing * 0.4 : -0.5 + swing * 1.6, grip = [0, 0.5 - swing * 0.08, 0.24], tip = [0, grip[1] + Math.cos(a) * 0.4, grip[2] + Math.sin(a) * 0.4];
    arm(-1, [-0.18, 0.42, 0.16], [-0.03, grip[1], grip[2]]);
    arm(1, [0.18, 0.44, 0.14], [0.03, grip[1] + (act === "dig" ? 0.12 : 0.06), grip[2] - (act === "dig" ? 0.05 : 0)]);
    b.rod(m, act === "dig" ? [0, 0.72, 0.12] : sub(grip, [0, 0.08, 0]), tip, 0.02, WOOD);
    b.put("box", m, ...tip, act === "build" ? 0.045 : act === "dig" ? 0.07 : 0.02, act === "dig" ? 0.09 : 0.055, act === "dig" ? 0.02 : 0.1, act === "build" ? "#7d858c" : "#d3dcdf", turnX(a));
  } else if (act === "fish") {
    const pull = Math.max(0, Math.sin(t * 0.8) - 0.9) * 2.5, tip = [0, 1.05 + pull, 0.95 - pull * 0.4], float = [0, 0.02 + pull * 0.4 + Math.sin(t * 2.2) * 0.015, 1.25];
    arm(-1, [-0.16, 0.4, 0.12], [0, 0.42, 0.22]);
    arm(1, [0.17, 0.42, 0.12], [0.03, 0.47, 0.26]);
    b.rod(m, [0, 0.4, 0.2], tip, 0.014, WOOD);
    b.rod(m, tip, float, 4e-3, "#ffffff", false);
    b.put("blob", m, ...float, 0.035, 0.035, 0.035, "#f0503f");
  } else if (act === "talk") {
    const w = Math.sin(t * 4) * 0.05;
    arm(-1, [-0.24, 0.4, 0.02], [-0.21, 0.29, 0.08]);
    arm(1, [0.26, 0.42, 0.08], [0.24, 0.5 + w, 0.22]);
  } else if (act === "argue") {
    const w = Math.sin(t * 9) * 0.07;
    arm(-1, [-0.28, 0.5, 0.05], [-0.28, 0.68 + w, 0.14]);
    arm(1, [0.26, 0.48, 0.1], [0.16, 0.56 - w, 0.32]);
  } else if (act === "look") {
    arm(-1, [-0.24, 0.38, -0.04], [-0.16, 0.3, 0.07]);
    arm(1, [0.32, 0.58, 0.08], [0.17, 0.83, 0.17]);
  } else if (act === "think") {
    arm(-1, [-0.2, 0.36, 0.1], [0.05, 0.4, 0.17]);
    arm(1, [0.2, 0.42, 0.14], [0.07, 0.6, 0.2]);
  } else if (act === "eat") {
    const up = Math.max(0, Math.sin(t * 2.6)) * 0.18;
    arm(-1, [-0.2, 0.4, 0.1], [-0.07, 0.4, 0.22]);
    arm(1, [0.2, 0.42, 0.12], [0.05, 0.46 + up, 0.24]);
    b.put("sphere", m, -0.02, 0.4, 0.27, 0.1, 0.055, 0.09, "#c98f57");
    b.put("sphere", m, -0.02, 0.435, 0.27, 0.085, 0.02, 0.075, "#f0b35a");
  } else if (act === "cook") {
    const a = t * 3;
    arm(-1, [-0.24, 0.4, 0.02], [-0.2, 0.3, 0.08]);
    arm(1, [0.22, 0.46, 0.12], [0.1 + Math.cos(a) * 0.04, 0.58, 0.26 + Math.sin(a) * 0.04]);
    b.rod(m, [0.1 + Math.cos(a) * 0.04, 0.56, 0.26 + Math.sin(a) * 0.04], [Math.cos(a) * 0.07, 0.5, 0.52 + Math.sin(a) * 0.07], 0.014, WOOD);
  } else if (bent) {
    const w = Math.sin(t * 3) * 0.05;
    arm(-1, [-0.2, 0.38, 0.12], [-0.1, 0.3 + w, 0.26]);
    arm(1, [0.2, 0.38, 0.12], [0.1, 0.3 - w, 0.26]);
    b.put("sphere", m, 0.1, 0.28 - w, 0.31, 0.035, 0.035, 0.035, act === "heal" ? "#7cc45f" : "#f0503f");
    b.put("taper", m, -0.3, 0.02, 0.2, 0.12, 0.13, 0.12, "#d2a469");
    for (const [x, z] of [[-0.33, 0.18], [-0.26, 0.2], [-0.3, 0.26]]) b.put("blob", m, x, 0.16, z, 0.045, 0.045, 0.045, "#f0503f");
  } else {
    arm(-1, [-0.22, 0.4, -stride * 0.05], [-0.21, 0.28, 0.04 - stride * 0.12]);
    arm(1, [0.22, 0.4, stride * 0.05], [0.21, 0.28, 0.04 + stride * 0.12]);
  }
  const nod = act === "argue" ? Math.sin(t * 9) * 0.06 : act === "talk" ? Math.sin(t * 3) * 0.05 : act === "think" ? -0.12 : sit ? Math.sin(t * 0.7) * 0.05 : 0, tilt = act === "idle" || act === "look" ? Math.sin(t * 0.8) * 0.45 : 0;
  head(b, mul(mul(m, move(0, 0.76, 0)), mul(turnY(tilt), turnX(nod))), l, pose);
};

// viewer/plants.ts
var LEAVES = {
  spring: { crown: ["#3f9150", "#58ac52", "#83cc60", "#4c9e4f"], palm: ["#3f9a4c", "#58b050", "#7ac45a"], flower: ["#ff8fa8", "#ffd65c", "#ffffff"] },
  summer: { crown: ["#37864a", "#4f9f49", "#79bd55", "#448f47"], palm: ["#3a9247", "#52a84a", "#78bd52"], flower: ["#ff6f5e", "#ffd65c", "#ffb0d0"] },
  autumn: { crown: ["#c9622d", "#e08a35", "#f2b84a", "#b04f2c"], palm: ["#5f9444", "#7ba548", "#a3b552"], flower: ["#f0a03c", "#d9552f", "#ffd65c"] },
  winter: { crown: ["#5d8268", "#6f9474", "#86a883", "#64896d"], palm: ["#4a8a5a", "#5f9a62", "#78a870"], flower: ["#f0503f", "#f0503f", "#ffffff"] }
};
var BARK = "#9a6842";
var drawPlant = (b, plant, height, season2, grown2 = 1) => {
  const r = (k) => hash(plant.variant * 97 + 13, Math.round(plant.x * 1e3), Math.round(plant.y * 1e3), k);
  const look = LEAVES[season2], tree = plant.kind === "tree" || plant.kind === "fig", size = 0.82 + r(2) * 0.4;
  let m = mul(move(plant.x, height, plant.y), turnY(r(1) * 6.3));
  const leaf = (list, k, sway) => {
    const [x, y, z] = blend(list[k % list.length], list[(k + 1) % list.length], r(k + 40) * 0.5);
    return [x, y, z, sway];
  };
  if (tree && grown2 < 1) {
    b.put("taper", m, 0, 0, 0, 0.14, 0.15, 0.14, BARK);
    b.put("cyl", m, 0, 0.145, 0, 0.1, 0.012, 0.1, "#edcb95");
    b.put("cyl", m, 0, 0.15, 0, 0.055, 0.01, 0.055, "#d9ad72");
    b.put("blob", m, 0.14, 0.02, 0, 0.1, 0.04, 0.05, BARK);
    if (grown2 < 0.15) return;
    m = mul(mul(m, move(0.2, 0, 0.12)), scale(grown2 * 0.8, grown2 * 0.8, grown2 * 0.8));
  }
  if (plant.kind === "palm") {
    const lean = 0.2 + r(3) * 0.55, tall = 1.45 * size;
    let top = [0, 0, 0];
    for (let k = 1; k <= 6; k++) {
      const t = k / 6, next = [lean * t * t, tall * t, 0];
      b.rod(m, top, next, 0.092 - 0.04 * t, k % 2 ? "#b98556" : "#a87446");
      top = next;
    }
    for (let k = 0; k < 9; k++) {
      const arm = mul(mul(m, move(...top)), turnY(k * Math.PI * 2 / 9 + r(4)));
      b.put("blob", arm, 0.24, 0.08, 0, 0.28, 0.035, 0.1, leaf(look.palm, k, 0.8), turnZ(0.28));
      b.put("blob", arm, 0.62, 0.05, 0, 0.24, 0.03, 0.105, leaf(look.palm, k + 1, 1.1), turnZ(-0.3));
      b.put("blob", arm, 0.88, -0.12, 0, 0.17, 0.025, 0.07, leaf(look.palm, k + 1, 1.4), turnZ(-0.85));
    }
    for (const [x, z] of [[0.08, 0.05], [-0.05, 0.08], [0, -0.08]]) b.put("blob", m, top[0] + x, top[1] - 0.07, z, 0.065, 0.07, 0.065, "#7a4b2c");
  } else if (tree) {
    const wide = plant.kind === "fig" ? 1.22 : 1;
    b.put("taper", m, 0, 0, 0, 0.115 * wide, 0.8 * size, 0.115 * wide, BARK);
    for (let k = 0; k < 3; k++) b.put("blob", mul(m, turnY(k * 2.1)), 0.1 * wide, 0.03, 0, 0.12, 0.05, 0.05, BARK);
    const balls = [[0, 1.15, 0, 0.45, 1], [0.32, 0.92, 0.1, 0.33, 0], [-0.3, 0.95, 0.16, 0.34, 3], [0.02, 0.9, -0.3, 0.33, 0], [0.1, 0.98, 0.32, 0.27, 1], [-0.08, 1.42, 0.05, 0.3, 2]];
    for (const [x, y, z, q, tone] of balls) b.put("blob", m, x * size * wide, y * size, z * size * wide, q * size * wide, q * size * 0.88, q * size * wide, leaf(look.crown, tone, 0.45));
  } else if (plant.kind === "bush") {
    for (const [x, z, q, k] of [[0, 0, 0.21, 1], [0.17, 0.05, 0.15, 0], [-0.15, 0.08, 0.16, 3]]) b.put("blob", m, x, q * 0.6, z, q, q * 0.85, q, leaf(look.crown, k, 0.2));
    const flower = plant.source === null ? look.flower[plant.variant % look.flower.length] : "#e8443c";
    if (grown2 >= 1) for (let k = 0; k < (plant.source === null ? 6 : 9); k++) b.put("blob", m, (r(k + 9) - 0.5) * 0.42, 0.2 + r(k + 20) * 0.09, (r(k + 30) - 0.3) * 0.34, 0.032, 0.032, 0.032, flower);
  } else if (plant.kind === "fern" || plant.kind === "reeds") {
    const reeds = plant.kind === "reeds", count = reeds ? 9 : 7;
    for (let k = 0; k < count; k++) {
      const arm = mul(m, turnY(k * Math.PI * 2 / count + r(k)));
      if (reeds) {
        const x = 0.05 + r(k + 5) * 0.1, h = 0.22 + r(k + 8) * 0.18;
        b.put("blob", arm, x, h / 2, 0, 0.014, h / 2, 0.014, leaf(look.palm, k, 0.4));
        if (k % 3 === 0) b.put("blob", arm, x, h, 0, 0.026, 0.055, 0.026, "#8a5a35");
      } else {
        b.put("blob", arm, 0.1, 0.1, 0, 0.13, 0.02, 0.045, leaf(look.palm, k, 0.3), turnZ(0.8));
        b.put("blob", arm, 0.25, 0.16, 0, 0.1, 0.018, 0.035, leaf(look.palm, k + 1, 0.4), turnZ(-0.3));
      }
    }
  } else if (plant.kind === "boulder") {
    if (grown2 < 1) m = mul(m, scale(0.45 + grown2 * 0.55, 0.3 + grown2 * 0.7, 0.45 + grown2 * 0.55));
    b.put("blob", m, 0, 0.1 * size, 0, 0.27 * size, 0.2 * size, 0.23 * size, "#aeb0ac");
    b.put("blob", m, 0.22 * size, 0.05, 0.1, 0.13 * size, 0.1 * size, 0.12 * size, "#9a9ea0");
  } else if (plant.kind === "log") {
    b.rod(m, [-0.36, 0.075, 0], [0.36, 0.075, 0], 0.08, "#b89a76", false);
    b.rod(m, [0.1, 0.1, 0], [0.24, 0.2, 0.14], 0.03, "#a88a68");
    for (const s of [-1, 1]) b.put("sphere", m, s * 0.36, 0.075, 0, 0.012, 0.08, 0.08, "#e6cfa4");
  }
};

// viewer/shaders.ts
var NOISE = `
float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 4375.5); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }`;
var LIGHT = `${NOISE}
uniform vec3 sun, sunColor, skyColor, groundColor, eye, focus, fogColor;
uniform vec4 lamps[8];
uniform float time, cloud, fog;
uniform highp sampler2DShadow shadowMap;
uniform mat4 shadow;
float sunlight(vec3 w, vec3 n){
  vec3 q = (shadow * vec4(w + n*.035, 1.)).xyz * .5 + .5;
  float clear = 1. - cloud * smoothstep(.42, .62, noise(w.xz*.13 + time*vec2(.05,.03)) * .7 + noise(w.xz*.41 + time*.06) * .3);
  if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) return clear;
  float a = 0.;
  for (int i = -1; i <= 2; i++) for (int j = -1; j <= 2; j++) a += texture(shadowMap, vec3(q.xy + (vec2(i,j)-.5)*.00055, q.z - .0012));
  return a / 16. * clear;
}
vec3 light(vec3 base, vec3 w, vec3 n){
  vec3 c = pow(base, vec3(2.2)), l = mix(groundColor, skyColor, n.y*.5+.5) + sunColor * smoothstep(-.12, 1., dot(n, sun)) * sunlight(w, n);
  for (int i = 0; i < 8; i++) { if (lamps[i].w <= 0.) continue; vec3 d = lamps[i].xyz - w; float r = length(d); l += vec3(1.,.5,.18) * lamps[i].w * max(.25, dot(n, d/r)*.6+.4) / (1. + r*r*.55); }
  float rim = pow(1. - max(0., dot(n, normalize(eye - w))), 3.);
  return c * (l + rim * skyColor * .45);
}
vec3 finish(vec3 c, vec3 w){
  float r = length(w.xz - focus.xz), f = fog * (.42 + .58*smoothstep(3., 20., r)) * (.55 + .6*noise(w.xz*.28 + time*vec2(.16,.07)));
  c = mix(c, fogColor, clamp(f, 0., .93));
  c = c * (1. + c*.12) / (1. + c*.42);
  return pow(c, vec3(1./2.2));
}`;
var PIECE = `layout(location=0) in vec3 pos; layout(location=1) in vec3 normal;
layout(location=2) in vec4 m0; layout(location=3) in vec4 m1; layout(location=4) in vec4 m2; layout(location=5) in vec4 m3; layout(location=6) in vec4 color;
uniform mat4 camera; uniform float time, wind; out vec3 w, n; out vec4 c;
void main(){
  w = (mat4(m0,m1,m2,m3) * vec4(pos,1.)).xyz;
  if (color.a > 0.) w.xz += vec2(sin(time*(1.3+wind)+m3.x*.6+m3.z*.4) + wind*.8, cos(time*(1.1+wind)+m3.z*.7)) * color.a * (.04 + wind*.07);
  n = normalize(m0.xyz*normal.x/dot(m0.xyz,m0.xyz) + m1.xyz*normal.y/dot(m1.xyz,m1.xyz) + m2.xyz*normal.z/dot(m2.xyz,m2.xyz));
  c = color; gl_Position = camera * vec4(w,1.);
}`;
var GROUND = `layout(location=0) in vec3 pos; layout(location=1) in vec3 normal; layout(location=2) in vec4 color; uniform mat4 camera; out vec3 w, n; out vec4 c;
void main(){ w = pos; n = normal; c = color; gl_Position = camera * vec4(pos,1.); }`;
var SHADOW = `out vec4 o; in vec4 c; void main(){ if (c.a < 0.) discard; o = vec4(1.); }`;
var PROGRAMS = {
  piece: [PIECE, `${LIGHT} uniform float snow; in vec3 w, n; in vec4 c; out vec4 o;
void main(){
  if (c.a < 0.) { o = vec4(finish(pow(c.rgb, vec3(2.2))*1.5, w), 1.); return; }
  vec3 m = normalize(n), base = c.rgb * (.95 + .1*noise(w.xz*7. + w.y*5.));
  base = mix(base, vec3(.95,.98,1.), snow * smoothstep(.4, .72, m.y + (noise(w.xz*5.)-.5)*.3));
  o = vec4(finish(light(base, w, m), w), 1.);
}`],
  pieceShadow: [PIECE, SHADOW],
  ground: [GROUND, `${LIGHT} in vec3 w, n; in vec4 c; out vec4 o;
void main(){
  vec3 m = normalize(n), base = c.rgb * (.93 + .1*noise(w.xz*3.) + .05*noise(w.xz*13.));
  float flow = smoothstep(.62, .8, noise(vec2(w.x+w.z, w.x-w.z)*vec2(3.,3.) + time*vec2(1.1,-.5))) * c.a;
  o = vec4(finish(light(mix(base, vec3(.92,1.,1.), flow*.6), w, m), w), 1.);
}`],
  groundShadow: [GROUND, SHADOW],
  sea: [`layout(location=0) in vec3 pos; uniform mat4 camera; uniform float time, rough; out vec3 w; out float d;
void main(){
  d = pos.y; float far = min(1., d);
  w = vec3(pos.x, .03 + (sin(time*(1.1+rough)+pos.x*1.3+pos.z*.8) + sin(time*(.8+rough)-pos.x*.7+pos.z*1.6)*rough) * (.018 + rough*.05) * far, pos.z);
  gl_Position = camera * vec4(w,1.);
}`, `${LIGHT} uniform float rough; in vec3 w; in float d; out vec4 o;
void main(){
  float t = time*(1.+rough*1.6), a = noise(w.xz*1.7 + t*.25), b = noise(w.xz*3.1 - t*.3), big = noise(w.xz*.35 + t*.08);
  vec3 base = mix(vec3(.42,.86,.82), vec3(.12,.62,.75), smoothstep(.0,.5,d));
  base = mix(base, mix(vec3(.05,.33,.56), vec3(.07,.40,.62), big), smoothstep(.45,2.,d));
  vec3 m = normalize(vec3((a-.5)*(.35+rough*.5), 1., (b-.5)*(.35+rough*.5))), s = light(base, w, m), h = normalize(sun + normalize(eye - w));
  s += sunColor * pow(max(0., dot(m, h)), 150.) * .3;
  float wave = fract(d*3.2 + t*.16 + a*.22), edge = 1. - smoothstep(0., .05, d + a*.03);
  float foam = max(edge, (1.-smoothstep(0.,.1,abs(wave-.5))) * (1.-smoothstep(.1,.5,d)) * step(.42,b));
  foam = max(foam, rough * smoothstep(.62,.74, a*.6+b*.4) * smoothstep(.3,1.,d) * .75);
  foam = max(foam, .22 * smoothstep(.80,.92, a*.6+b*.4) * smoothstep(.8,1.6,d));
  s = mix(s, (skyColor + sunColor) * .8, foam*.9);
  o = vec4(finish(s, w), mix(.66, 1., smoothstep(0.,.5,d)));
}`],
  puff: [
    `layout(location=0) in vec2 pos; layout(location=1) in vec4 place; layout(location=2) in vec4 color; layout(location=3) in float solid;
uniform mat4 camera; uniform vec3 right, up; out vec2 q; out vec4 c; out float s;
void main(){ q = pos; c = color; s = solid; gl_Position = camera * vec4(place.xyz + (right*pos.x + up*pos.y)*place.w, 1.); }`,
    `in vec2 q; in vec4 c; in float s; out vec4 o; void main(){ float r = length(q); if (r > 1.) discard; float a = c.a * mix((1.-r)*(1.-r), smoothstep(1.,.55,r), s); o = vec4(c.rgb*a, a*s); }`
  ],
  /** Lluvia (rayas) y nieve (copos) que caen dentro de una caja alrededor del centro de la cámara. */
  fall: [`${NOISE} uniform mat4 camera; uniform vec3 focus; uniform float time, flakes, wind, span; out float a;
void main(){
  int k = gl_VertexID / (flakes > .5 ? 1 : 2); float f = float(k), tip = flakes > .5 ? 0. : float(gl_VertexID & 1);
  vec3 r = vec3(hash(vec2(f,1.)), hash(vec2(f,2.)), hash(vec2(f,3.))); float tall = span*.7, speed = flakes > .5 ? .8 + r.y*.7 : 13. + r.y*5.;
  float y = mod(r.y*tall - time*speed, tall); vec2 g = (r.xz-.5)*span*2.;
  g = mod(g - focus.xz + span, span*2.) - span + focus.xz;
  vec3 p = vec3(g.x, focus.y - .5 + y, g.y);
  if (flakes > .5) p.xz += vec2(sin(time*1.1+f), cos(time*.9+f*1.7))*.25; else { p.y += tip*(.34+wind*.2); p.xz -= vec2(tip - y*.6)*wind*.16; }
  a = flakes > .5 ? .95 : tip*.5+.12; gl_Position = camera * vec4(p,1.); gl_PointSize = clamp((40.+r.x*50.)/gl_Position.w*1.6, 2., 14.);
}`, `uniform float flakes; uniform vec3 tint; in float a; out vec4 o; void main(){ float k = a; if (flakes > .5) { float r = length(gl_PointCoord-.5); if (r > .5) discard; k *= smoothstep(.5,.25,r); } o = vec4(tint*k, k); }`]
};

// viewer/renderer.ts
var SHADOW_SIZE = 2048;
var makeRenderer = (canvas2) => {
  const context = canvas2.getContext("webgl2", { antialias: true, powerPreference: "low-power" });
  if (!context) throw new Error("Este navegador no puede dibujar en 3D (WebGL 2).");
  const gl = context;
  const buffer = () => gl.createBuffer();
  const programs = Object.fromEntries(Object.entries(PROGRAMS).map(([name, sources]) => {
    const program = gl.createProgram();
    sources.forEach((source, i) => {
      const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
      gl.shaderSource(shader, `#version 300 es
precision highp float;
${source}`);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`${name}: ${gl.getShaderInfoLog(shader)}`);
      gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`${name}: ${gl.getProgramInfoLog(program)}`);
    const at2 = {};
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
      const u = gl.getActiveUniform(program, i).name;
      at2[u] = gl.getUniformLocation(program, u);
    }
    return [name, { program, at: at2 }];
  }));
  const attribute = (at2, size, stride, offset, each = 0) => {
    gl.enableVertexAttribArray(at2);
    gl.vertexAttribPointer(at2, size, gl.FLOAT, false, stride * 4, offset * 4);
    gl.vertexAttribDivisor(at2, each);
  };
  const shapes = Object.fromEntries(SHAPE_NAMES.map((k) => {
    const vertices = buffer(), indices = buffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(SHAPES[k].vertices), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(SHAPES[k].indices), gl.STATIC_DRAW);
    return [k, { vertices, indices, count: SHAPES[k].indices.length }];
  }));
  const pieces = () => {
    const parts = SHAPE_NAMES.map((name) => {
      const vao = gl.createVertexArray(), items = buffer(), s = shapes[name];
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, s.vertices);
      attribute(0, 3, 6, 0);
      attribute(1, 3, 6, 3);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s.indices);
      gl.bindBuffer(gl.ARRAY_BUFFER, items);
      for (let k = 0; k < 5; k++) attribute(2 + k, 4, FLOATS, k * 4, 1);
      return { name, vao, items, count: s.count, times: 0 };
    });
    gl.bindVertexArray(null);
    return {
      send(b, usage) {
        for (const p of parts) {
          p.times = b.data[p.name].length / FLOATS;
          gl.bindBuffer(gl.ARRAY_BUFFER, p.items);
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(b.data[p.name]), usage);
        }
      },
      draw() {
        for (const p of parts) if (p.times) {
          gl.bindVertexArray(p.vao);
          gl.drawElementsInstanced(gl.TRIANGLES, p.count, gl.UNSIGNED_SHORT, 0, p.times);
        }
      }
    };
  };
  const still = pieces(), live = pieces();
  const surface = (s, old) => {
    if (old) gl.deleteVertexArray(old.vao);
    const vao = gl.createVertexArray(), stride = s.sizes.reduce((a, b) => a + b, 0);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer());
    gl.bufferData(gl.ARRAY_BUFFER, s.vertices, gl.STATIC_DRAW);
    let offset = 0;
    s.sizes.forEach((size, i) => {
      attribute(i, size, stride, offset);
      offset += size;
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, s.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const count = s.indices.length;
    return { vao, draw() {
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
    } };
  };
  let ground = null, sea = null;
  const puffArray = gl.createVertexArray(), puffItems = buffer(), nothing = gl.createVertexArray();
  gl.bindVertexArray(puffArray);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  attribute(0, 2, 2, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, puffItems);
  attribute(1, 4, 9, 0, 1);
  attribute(2, 4, 9, 4, 1);
  attribute(3, 1, 9, 8, 1);
  gl.bindVertexArray(null);
  const map = gl.createTexture(), target = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, map);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, map, 0);
  return {
    still: (b) => still.send(b, gl.STATIC_DRAW),
    ground: (s) => {
      ground = surface(s, ground);
    },
    sea: (s) => {
      sea = surface(s, sea);
    },
    draw(view, air, moving, puffs, time) {
      live.send(moving, gl.DYNAMIC_DRAW);
      const { camera, eye, focus, reach } = view;
      const step = reach * 2 / SHADOW_SIZE * 8, middle = focus.map((v) => Math.round(v / step) * step);
      const shadow = mul(orthographic(reach, 1, 90), lookAt([middle[0] + air.sun[0] * 45, middle[1] + air.sun[1] * 45, middle[2] + air.sun[2] * 45], middle));
      const lamps = new Float32Array(32);
      air.lamps.slice(0, 8).forEach((l, i) => lamps.set(l, i * 4));
      const use = (name, m, snow = 0) => {
        const { program, at: at2 } = programs[name];
        gl.useProgram(program);
        gl.uniformMatrix4fv(at2.camera, false, m);
        if (at2.shadow) gl.uniformMatrix4fv(at2.shadow, false, shadow);
        for (const [k, v] of Object.entries({ sun: air.sun, sunColor: air.sunColor, skyColor: air.skyColor, groundColor: air.groundColor, fogColor: air.fogColor, eye, focus })) if (at2[k]) gl.uniform3fv(at2[k], v);
        for (const [k, v] of Object.entries({ time, cloud: air.cloud, fog: air.fog, wind: air.wind, rough: air.rough, snow })) if (at2[k]) gl.uniform1f(at2[k], v);
        if (at2["lamps[0]"]) gl.uniform4fv(at2["lamps[0]"], lamps);
        return at2;
      };
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.enable(gl.CULL_FACE);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(2, 3);
      use("pieceShadow", shadow);
      still.draw();
      live.draw();
      use("groundShadow", shadow);
      ground?.draw();
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, map);
      gl.viewport(0, 0, canvas2.width, canvas2.height);
      gl.clearColor(0.05, 0.25, 0.42, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      use("piece", camera, air.snow);
      still.draw();
      use("piece", camera);
      live.draw();
      use("ground", camera);
      ground?.draw();
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      use("sea", camera);
      sea?.draw();
      gl.depthMask(false);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (puffs.data.length) {
        const at2 = use("puff", camera), back = unit(sub(eye, focus)), right = unit(cross([0, 1, 0], back));
        gl.uniform3fv(at2.right, right);
        gl.uniform3fv(at2.up, cross(back, right));
        gl.bindBuffer(gl.ARRAY_BUFFER, puffItems);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(puffs.data), gl.DYNAMIC_DRAW);
        gl.bindVertexArray(puffArray);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, puffs.data.length / 9);
      }
      if (air.fall > 0.01) {
        const at2 = use("fall", camera), light = Math.min(1, 0.35 + air.skyColor[1] * 1.2);
        gl.uniform1f(at2.flakes, air.flakes ? 1 : 0);
        gl.uniform1f(at2.span, Math.max(8, reach));
        gl.uniform3f(at2.tint, light * 0.9, light * 0.96, light);
        gl.bindVertexArray(nothing);
        if (air.flakes) gl.drawArrays(gl.POINTS, 0, Math.round(1800 * air.fall));
        else gl.drawArrays(gl.LINES, 0, Math.round(2600 * air.fall) * 2);
      }
      gl.depthMask(true);
      gl.bindVertexArray(null);
    }
  };
};

// viewer/sky.ts
var NIGHT = { sun: [0.15, 0.21, 0.41], sky: [0.07, 0.105, 0.23], ground: [0.025, 0.032, 0.075] };
var KEYS = [
  { hour: 0, ...NIGHT },
  { hour: 4.6, ...NIGHT },
  { hour: 5.4, sun: [0, 0, 0], sky: [0.19, 0.2, 0.34], ground: [0.09, 0.08, 0.13] },
  { hour: 6.8, sun: [1.15, 0.64, 0.38], sky: [0.42, 0.4, 0.52], ground: [0.25, 0.2, 0.2] },
  { hour: 9, sun: [1.3, 1.05, 0.75], sky: [0.46, 0.54, 0.66], ground: [0.34, 0.29, 0.23] },
  { hour: 12.5, sun: [1.3, 1.12, 0.86], sky: [0.46, 0.56, 0.7], ground: [0.34, 0.3, 0.24] },
  { hour: 16, sun: [1.32, 1.05, 0.72], sky: [0.45, 0.53, 0.66], ground: [0.33, 0.28, 0.22] },
  { hour: 18.4, sun: [1.35, 0.78, 0.4], sky: [0.43, 0.42, 0.54], ground: [0.3, 0.23, 0.2] },
  { hour: 19.8, sun: [0.85, 0.36, 0.22], sky: [0.34, 0.29, 0.44], ground: [0.18, 0.13, 0.17] },
  { hour: 20.6, sun: [0, 0, 0], sky: [0.2, 0.19, 0.35], ground: [0.08, 0.07, 0.13] },
  { hour: 21.6, ...NIGHT },
  { hour: 24, ...NIGHT }
];
var WEATHER = {
  clear: { sun: 1, sky: 1, cloud: 0.12, fog: 0, wind: 0.05, rough: 0, fall: 0 },
  cloudy: { sun: 0.72, sky: 0.98, cloud: 0.6, fog: 0, wind: 0.2, rough: 0.15, fall: 0 },
  rain: { sun: 0.34, sky: 0.86, cloud: 0.6, fog: 0.14, wind: 0.35, rough: 0.4, fall: 0.55 },
  storm: { sun: 0.14, sky: 0.5, cloud: 0.6, fog: 0.13, wind: 1, rough: 1, fall: 1 },
  fog: { sun: 0.42, sky: 1, cloud: 0.2, fog: 0.95, wind: 0, rough: 0, fall: 0 }
};
var skyAt = (hour) => {
  const i = KEYS.findIndex((k) => k.hour > hour), b = KEYS[i], a = KEYS[i - 1], t = (hour - a.hour) / (b.hour - a.hour);
  const day = hour > 5.4 && hour < 20.6, f = (hour - 5.4) / 15.2 * Math.PI;
  return { sun: lerp(a.sun, b.sun, t), sky: lerp(a.sky, b.sky, t), ground: lerp(a.ground, b.ground, t), direction: day ? unit([-Math.cos(f) * 0.9 - 0.15, Math.sin(f) * 0.85 + 0.3, 0.5]) : unit([-0.5, 0.8, -0.15]) };
};
var makeSky = (first2) => {
  const now = { ...WEATHER[first2] };
  return (dt, time, hour, weather, season2) => {
    const to = WEATHER[weather], k = 1 - Math.exp(-dt * 0.5);
    for (const key of Object.keys(now)) now[key] += (to[key] - now[key]) * k;
    const { sun, sky, ground, direction } = skyAt(hour), grey = (v, by) => {
      const m = (v[0] + v[1] + v[2]) / 3;
      return lerp(v, [m * 0.94, m, m * 1.06], by);
    };
    const dull = Math.min(1, (1 - now.sun) * 0.8), snow = season2 === "winter" ? 1 : 0;
    let flash = 0;
    if (now.fall > 0.8) {
      const n = Math.floor(time / 7), d = time - n * 7 - hash(12, n) * 6;
      if (d > 0 && d < 0.45 && !(d > 0.1 && d < 0.17)) flash = (1 - d / 0.45) * 1.3;
    }
    const skyColor = grey(sky, dull).map((v, i) => v * now.sky + flash * [0.85, 0.92, 1.1][i]);
    return {
      sun: direction,
      sunColor: grey(sun, dull * 0.5).map((v) => v * now.sun),
      skyColor,
      groundColor: ground.map((v) => v * now.sky + flash * 0.3),
      fogColor: skyColor.map((v, i) => v * 1.25 + sun[i] * 0.22),
      cloud: now.cloud,
      fog: now.fog,
      wind: now.wind,
      rough: now.rough,
      snow,
      fall: now.fall,
      flakes: season2 === "winter" && weather !== "storm"
    };
  };
};

// viewer/terrain.ts
var STEP = 8;
var UNIT = 0.0255;
var SHORE = 0.06;
var grid = (size, f) => {
  const n = size * STEP + 1, data = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) data[j * n + i] = f(i / STEP, j / STEP);
  return (x, y) => {
    const u = Math.min(n - 1.001, Math.max(0, x * STEP)), v = Math.min(n - 1.001, Math.max(0, y * STEP));
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * n + i;
    return (data[k] * (1 - a) + data[k + 1] * a) * (1 - b) + (data[k + n] * (1 - a) + data[k + n + 1] * a) * b;
  };
};
var makeRelief = (island) => {
  const n = island.size, raw = grid(n, (x, y) => heightAt(island, x, y));
  const stream = grid(n, (x, y) => Math.min(9, streamDistance(island, x, y))), mountain = grid(n, (x, y) => mountainAt(island, x, y));
  const jungle = grid(n, (x, y) => {
    let sum = 0;
    for (const [dx, dy] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0, 0]]) {
      const i = Math.floor(x + dx), j = Math.floor(y + dy);
      sum += i >= 0 && j >= 0 && i < n && j < n && island.tiles[j * n + i] === "jungle" ? 0.2 : 0;
    }
    return sum;
  });
  const at2 = (x, y) => {
    const z = raw(x, y);
    if (z <= 0) return Math.max(-1.2, z * 0.03);
    const s = stream(x, y);
    return SHORE + z * UNIT - (s < 0.42 && mountain(x, y) < 0.3 ? 0.07 * (1 - s / 0.42) : 0);
  };
  return { size: n, raw, stream, mountain, jungle, at: at2 };
};
var c = (s) => {
  const [r, g, b] = hex(s);
  return [r, g, b];
};
var SAND = c("#f0d596");
var WET = c("#d3b077");
var BED = c("#8fd0c4");
var ROCK = c("#b3b2aa");
var DARK = c("#878d93");
var SNOW = c("#fafdff");
var PATH = c("#dfb978");
var RIVER = c("#4bb9d6");
var GRASS = {
  spring: [c("#86c956"), c("#a6da68"), c("#5da54e")],
  summer: [c("#9cc653"), c("#bdd566"), c("#579a48")],
  autumn: [c("#c3b455"), c("#d9c768"), c("#a08a44")],
  winter: [c("#a9b98a"), c("#c3cda4"), c("#7f9a78")]
};
var paintTerrain = (island, relief, season2, wear) => {
  const n = relief.size * STEP + 1, vertices = new Float32Array(n * n * 10), indices = new Uint32Array((n - 1) * (n - 1) * 6);
  const [grass, bright, jungle] = GRASS[season2], winter = season2 === "winter", line = winter ? 60 : 165;
  let v = 0, k = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / STEP, y = j / STEP, z = relief.raw(x, y), e = 0.12, m = relief.mountain(x, y), s = relief.stream(x, y), patch = fbm(island.seed + 21, x * 0.7, y * 0.7, 3) - 0.5;
    const normal = unit([relief.at(x - e, y) - relief.at(x + e, y), 2 * e, relief.at(x, y - e) - relief.at(x, y + e)]);
    let color = lerp(lerp(grass, bright, patch * 2.2 + 0.5), jungle, (relief.jungle(x, y) - 0.3) * 2.2), river = 0;
    if (winter) color = lerp(color, SNOW, patch * 5 + 0.75);
    color = lerp(z < 1.4 ? lerp(WET, SAND, z / 1.4) : SAND, color, (z - 3 - patch * 3) / 2);
    if (z > 0) color = lerp(color, PATH, (wear(x, y) - 0.4 + patch * 0.5) * 3);
    color = lerp(color, lerp(DARK, ROCK, normal[1] * 1.4 - 0.3 + patch * 0.6), (m - 0.05) * 9);
    if (m > 0.1) color = lerp(color, SNOW, (z - line - patch * 60) / 20 + (normal[1] - 0.6) * 1.2);
    if (z <= 0) color = lerp(WET, BED, -z / 12);
    else if (s < 0.5 && m < 0.3) {
      river = Math.min(1, Math.max(0, (0.42 - s) * 7));
      color = lerp(lerp(color, WET, 0.6), RIVER, river);
    }
    vertices.set([x, relief.at(x, y), y, ...normal, ...color, river], v);
    v += 10;
    if (i < n - 1 && j < n - 1) {
      const a = j * n + i;
      indices.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], k);
      k += 6;
    }
  }
  return { vertices, indices, sizes: [3, 3, 4] };
};
var paintSea = (relief) => {
  const n = 260, half = relief.size / 2, vertices = new Float32Array((n + 1) * (n + 1) * 3), indices = new Uint32Array(n * n * 6);
  const at2 = (i) => {
    const s = i / n * 2 - 1, a = Math.abs(s);
    return half + Math.sign(s) * (a < 0.6 ? a * 30 : 18 + (a - 0.6) ** 2 * 900);
  };
  let k = 0;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = at2(i), y = at2(j), out2 = x < 0 || y < 0 || x > relief.size || y > relief.size;
    vertices.set([x, out2 ? 3 : Math.min(3, Math.max(0, -relief.raw(x, y) * 0.03)), y], (j * (n + 1) + i) * 3);
    if (i < n && j < n) {
      const a = j * (n + 1) + i;
      indices.set([a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2], k);
      k += 6;
    }
  }
  return { vertices, indices, sizes: [3] };
};

// viewer/main.ts
var query = new URLSearchParams(location.search);
var choose2 = (key, names2) => names2[query.get(key) ?? ""] ?? null;
var number = (key) => {
  const v = query.get(key);
  return v === null || !Number.isFinite(Number(v)) ? null : Number(v);
};
var fixedSeason = choose2("estacion", { primavera: "spring", verano: "summer", oto\u00F1o: "autumn", otono: "autumn", invierno: "winter" });
var fixedWeather = choose2("clima", { despejado: "clear", nubes: "cloudy", lluvia: "rain", tormenta: "storm", niebla: "fog" });
var ICONS = { heart: "\u2764\uFE0F", angry: "\u{1F620}", idea: "\u{1F4A1}", food: "\u{1F372}", music: "\u{1F3B5}", fish: "\u{1F41F}", wood: "\u{1FAB5}", talk: "\u{1F4AC}", sad: "\u{1F4A7}" };
var HOUSES2 = ["cabin", "store", "workshop", "infirmary", "shelter", "school", "house"];
var canvas = document.querySelector("#view");
var run = (renderer, feed) => {
  const { world } = feed, island = makeIsland(world.seed), relief = makeRelief(island), site2 = makeSite(island);
  const animals = makeAnimals(island, relief), ground = (x, y) => [x, relief.at(x, y), y], camp = ground(site2.fire.x, site2.fire.y);
  const momentNow = () => {
    const m = momentAt(feed.minute()), hour = number("hora");
    return hour === null && !fixedSeason ? m : { ...momentAt((fixedSeason ? SEASONS.indexOf(fixedSeason) * SEASON_DAYS * DAY : (m.day - 1) * DAY) + (hour ?? m.hour) * 60), day: m.day };
  };
  const weatherNow = () => fixedWeather ?? weatherAt(world.seed, world.minute);
  let clock = 0, selected = null;
  const camera = makeCamera([camp[0], camp[1] + 0.4, camp[2] + 0.6], number("lejos") ?? 21, number("alto") ?? 0.56, number("giro") ?? Math.PI / 4, island.size);
  if (["lejos", "alto", "giro", "x", "y"].some((k) => query.has(k))) camera.auto = false;
  if (query.has("x")) camera.target = ground(number("x") ?? camp[0], number("y") ?? camp[2]);
  const near = (id, distance, yaw) => ({
    at: () => {
      const i = world.people.findIndex((p2) => p2.id === id);
      if (i < 0) return camp;
      const q = feed.at(i), p = ground(q.x, q.y);
      return [p[0], p[1] + 0.45, p[2]];
    },
    distance,
    height: 0.42,
    yaw
  });
  let tale = null;
  const scene = { at: () => [camp[0], camp[1] + 0.45, camp[2]], distance: 11, height: 0.46, yaw: Math.PI / 4 + 0.3 };
  const select = (id) => {
    selected = id;
    camera.hold = id ? near(id, 8.5, camera.yaw) : null;
    camera.release();
  };
  const panel = makePanel(document.querySelector("#panel"), { zoom: (by) => camera.zoom(by > 0 ? 0.8 : 1.25), follow: () => select(null), close: () => {
    if (selected) select(null);
  } });
  let drag = null, spots = [];
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.onpointerdown = (e) => {
    drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey, moved: 0 };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, step = camera.distance * FOV / innerHeight;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved < 5) return;
    if (drag.pan) camera.pan(dx * step, dy * step / Math.sin(camera.height));
    else camera.turn(dx * 6e-3, dy * 5e-3);
    drag.x = e.clientX;
    drag.y = e.clientY;
  };
  canvas.onpointerup = (e) => {
    if (drag && drag.moved < 5) {
      const hit = spots.map((s) => ({ ...s, d: Math.hypot(s.x - e.clientX, s.y - e.clientY) })).sort((a, b) => a.d - b.d)[0];
      if (hit && hit.d < Math.max(28, 420 / camera.distance)) select(hit.id);
      else if (selected) select(null);
    }
    drag = null;
  };
  canvas.onpointercancel = () => {
    drag = null;
  };
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    camera.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 3e-3));
  }, { passive: false });
  const grown2 = (source) => {
    if (source === null) return 1;
    const s = world.sources[source], { kind, full } = site2.sources[source];
    if (kind === "fibre" || kind === "herbs") return 1;
    if (kind === "berries") return s.left > 0 ? 1 : 0;
    if (kind === "rock") return Math.round(s.left / full * 5) / 5;
    return s.left > 0 ? 1 : Math.floor(Math.max(0, 1 - (s.back - world.minute) / (YIELD[kind].days * DAY)) * 10) / 10;
  };
  const clear = (at2, yaw, height) => {
    const tall = [
      ...world.buildings.filter((b) => (b.done > 0.4 || b.level > 0) && (HOUSES2.includes(b.kind) || b.kind === "lighthouse")).map((b) => ({ ...site2.slots[b.slot], r: b.kind === "lighthouse" ? 0.4 : 0.95, h: b.kind === "lighthouse" ? 2.7 : 1.35 })),
      ...site2.plants.filter((p) => ["tree", "fig", "palm"].includes(p.kind) && grown2(p.source) > 0.6).map((p) => ({ x: p.x, y: p.y, r: 0.55, h: 1.6 }))
    ];
    for (let d = 0.6; d < 8; d += 0.3) {
      const x = at2[0] + Math.sin(yaw) * d, z = at2[2] + Math.cos(yaw) * d, y = at2[1] + Math.tan(height) * d, floor = relief.at(x, z);
      if (floor > y || tall.some((o) => Math.hypot(o.x - x, o.y - z) < o.r && floor + o.h > y)) return false;
    }
    return true;
  };
  const overview = { at: () => [camp[0], camp[1] + 0.4, camp[2] + 0.6], distance: 21, height: 0.56, yaw: Math.PI / 4 }, whole = { at: () => [island.size / 2, 0.8, island.size / 2], distance: 44, height: 0.6, yaw: Math.PI / 4 };
  let turn = 0;
  const nextShot = () => {
    turn++;
    const pick = (list, distance = 9) => {
      const p = list[turn % Math.max(1, list.length)];
      return p ? near(p.id, distance, Math.PI / 4 + (turn % 2 ? 0.5 : -0.4)) : null;
    };
    if (turn % 4 === 1) return overview;
    if (turn % 12 === 6) return whole;
    const ending = world.buildings.findIndex((b) => b.done > 0.88 && b.done < 1 && !b.idle), builders = world.people.filter((p) => p.task?.job === "build" && p.task.target === ending && !p.task.going);
    return (turn % 4 === 2 ? pick(builders) ?? pick(world.people.filter((p) => p.act === "argue")) ?? pick(world.people.filter((p) => p.sick && p.act === "sleep")) : null) ?? pick(world.people.filter((p) => p.say), 8) ?? pick(world.people.filter((p) => p.act !== "sleep"), 8.5 + turn % 3) ?? overview;
  };
  renderer.sea(paintSea(relief));
  const still = new Batch(), live = new Batch(), work2 = new Batch(), puffs = new Puffs(), sky = makeSky(weatherNow());
  let soil = "", painted = "";
  const faces = /* @__PURE__ */ new Map(), looks = /* @__PURE__ */ new Map();
  const look = (p) => {
    const age = ageOf(world, p), key = `${p.id} ${age}`;
    let l = looks.get(key);
    if (!l) {
      if (looks.size > 60) looks.clear();
      looks.set(key, l = lookOf(p, age));
    }
    return l;
  };
  const fishing = site2.sources.filter((s) => s.kind === "fish"), brook = site2.sources.find((s) => s.kind === "stream"), trees = site2.plants.filter((p) => p.kind === "tree" || p.kind === "fig"), slip = site2.slots.find((s) => s.kind === "boat");
  const cove = fishing.toSorted((a, b) => Math.min(Math.hypot(b.x - site2.wreck.x, b.y - site2.wreck.y), Math.hypot(b.x - slip.x, b.y - slip.y)) - Math.min(Math.hypot(a.x - site2.wreck.x, a.y - site2.wreck.y), Math.hypot(a.x - slip.x, a.y - slip.y)))[0] ?? slip;
  const deep = trees.toSorted((a, b) => trees.filter((t) => Math.hypot(t.x - b.x, t.y - b.y) < 3).length - trees.filter((t) => Math.hypot(t.x - a.x, t.y - a.y) < 3).length)[0] ?? slip;
  const PLACE = { beach: slip, lookout: site2.slots.find((s) => s.kind === "lighthouse"), stream: brook, cove, wood: deep, wreck: site2.wreck };
  const paint = (dt) => {
    const now = momentNow(), { season: season2 } = now, weather = weatherNow(), night = now.light < 0.35, { era } = world, days = (world.minute - era.since) / DAY, alone = era.empty !== null;
    const worn = alone ? Math.max(0.1, Math.round((1 - (world.minute - era.empty) / DAY * 0.2) * 5) / 5) : Math.min(1, (era.number > 1 ? 0.3 : 0.19) + Math.floor(days) * 0.09), floor = season2 + worn;
    if (soil !== floor) {
      renderer.ground(paintTerrain(island, relief, season2, (x, y) => site2.wear(x, y) * worn));
      soil = floor;
    }
    const wreck = world.minute < era.landed + 10 * DAY, wild = era.number > 1 || alone, key = [season2, night, wreck, alone, world.graves.map((g) => g.minute).join("/"), ...world.buildings.map((b) => Math.floor(b.done * 25) + b.level * 100), world.totem.map((f) => f.seen).join("/"), ...world.sources.map((_, i) => grown2(i))].join();
    if (painted !== key) {
      still.clear();
      for (const p of site2.plants) drawPlant(still, p, relief.at(p.x, p.y), season2, grown2(p.source));
      for (const b of world.buildings) {
        const s = site2.slots[b.slot], m = move(...ground(s.x, s.y));
        const raising = b.level > 0 && !b.damaged;
        work2.clear();
        if (b.kind === "totem") drawTotem(work2, m, world.totem.length ? world.totem.map((f) => f.kind) : ["birth"]);
        else drawBuilding(work2, shownOf(b), m, night && (b.done >= 1 || raising));
        still.grow(work2, raising ? 1 : b.done);
        if (wild && b.done < 0.5) for (let k = 0; k < 9; k++) {
          const a = k * 2.4 + b.slot, r = 0.35 + k % 4 * 0.22, x = s.x + Math.cos(a) * r, y = s.y + Math.sin(a) * r;
          drawPlant(still, { kind: k % 3 ? "fern" : "bush", x, y, variant: k % 4, phase: k, source: null }, relief.at(x, y), season2, alone ? 1 : 0.6);
        }
        if (b.done < 1 && !alone && !b.idle && (HOUSES2.includes(b.kind) || b.kind === "lighthouse" || raising && b.kind !== "totem")) drawBuilding(still, "site", b.kind === "lighthouse" ? mul(m, scale(0.55, 1.5, 0.55)) : m, night);
      }
      world.graves.forEach((_, i) => {
        const g = site2.graves[i];
        if (g) drawBuilding(still, "grave", mul(mul(move(...ground(g.x, g.y)), turnY(Math.PI / 4)), scale(0.9, 0.9, 0.9)), night);
      });
      if (wreck) {
        const k = era.landed > era.since ? 0.55 : 1;
        drawBuilding(still, "wreck", mul(move(...ground(site2.wreck.x, site2.wreck.y)), scale(k, k, k)), night);
      }
      renderer.still(still);
      painted = key;
    }
    const air = sky(dt, clock, now.hour, weather, season2), dark = 1 - now.light;
    live.clear();
    puffs.clear();
    const lamps = [], flicker = (k) => 1 + Math.sin(clock * 11 + k * 5) * 0.05 + Math.sin(clock * 23 + k) * 0.03;
    const standing = world.buildings.filter((b) => b.level > 0 && !b.damaged && (b.kind !== "fire" || world.burning)).map((b) => ({ kind: b.kind, x: site2.slots[b.slot].x, y: site2.slots[b.slot].y }));
    for (const b of standing) {
      const [x, y, z] = ground(b.x, b.y);
      if (b.kind === "fire") {
        drawFire(live, [x, y + 0.1, z], 1, clock);
        lamps.push([x, y + 0.6, z, (0.3 + dark * 3) * flicker(1)]);
      } else if (dark > 0.4 && b.kind === "torch") {
        drawFire(live, [x, y + 0.68, z], 0.42, clock + x);
        lamps.push([x, y + 0.85, z, dark * 0.75 * flicker(x)]);
      } else if (dark > 0.4 && ["cabin", "workshop", "school", "house"].includes(b.kind)) lamps.push([x + 1.05, y + 0.45, z, dark * 0.5]);
    }
    const store = site2.slots.find((s) => s.kind === "store"), roofed = world.buildings.some((b) => b.kind === "store");
    drawPile(live, move(...ground(store.x + (roofed ? 1.45 : 0), store.y + (roofed ? 0.7 : 0.45))), world.stock);
    if (world.cargo >= 1) {
      const s = site2.landing[0];
      drawCrates(live, mul(move(...ground(s.x, s.y)), turnY(Math.PI / 4)), world.cargo);
    }
    addEffects(puffs, { busy: feed.desk.busy > 0, buildings: standing, relief, time: clock, dark, wind: air.wind, calm: weather === "clear" || weather === "cloudy", camp });
    const caller = feed.desk.waiting || feed.desk.finished ? world.people.find((p) => !["sleep", "carry", "walk"].includes(p.act)) ?? null : null, from = camera.eye();
    world.people.forEach((p, i) => {
      const old = faces.get(p.id) ?? p.face, q = feed.at(i), aim = p === caller ? Math.atan2(from[0] - q.x, from[2] - q.y) : p.face, off = Math.atan2(Math.sin(aim - old), Math.cos(aim - old)), face = old + off * Math.min(1, dt * 8);
      faces.set(p.id, face);
      drawPerson(live, p.id === world.village.chief?.id ? { ...look(p), chief: true } : look(p), ground(q.x, q.y), face, { act: p.act, t: clock + i * 1.7, mood: p.mood, speaking: p.say !== null, load: p.carrying?.stock ?? null, wave: p === caller });
    });
    for (const b of standing) if (b.kind === "pen" && !night) drawHens(live, move(...ground(b.x, b.y)), clock);
    animals(live, clock, night, weather === "storm");
    const scale2 = Math.min(1.5, devicePixelRatio || 1), w = Math.round(innerWidth * scale2), h = Math.round(innerHeight * scale2);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const eye = camera.eye(), view = mul(perspective(FOV, w / h, 1, 260), lookAt(eye, camera.target));
    renderer.draw({ camera: view, eye, focus: camera.target, reach: Math.min(24, 4 + camera.distance * 0.45) }, { ...air, lamps }, live, puffs, clock);
    const bubbles = [];
    spots = [];
    world.people.forEach((p, i) => {
      const q = feed.at(i), [x, y, z] = ground(q.x, q.y), { size } = look(p), high = p.act === "sleep" ? 0.55 : p.act === "sit" || p.act === "eat" ? 1.02 : p.act === "carry" ? 1.45 : 1.25;
      const s = onScreen(view, [x, y + high * size, z]), body = onScreen(view, [x, y + 0.45, z]);
      if (body) spots.push({ id: p.id, x: body.x * innerWidth, y: body.y * innerHeight });
      if (!s || s.x < 0 || s.x > 1 || s.y < 0 || s.y > 1.05) return;
      const at2 = { x: s.x * innerWidth, y: Math.max(p.say || p === caller ? 116 : 90, s.y * innerHeight - 8) };
      if (p === caller) bubbles.push({ key: `${p.id} llama`, name: p.name, text: feed.desk.waiting ? "\xA1Eh! Claude te espera." : "\xA1Eh! Claude ha terminado.", ...at2 });
      else if (p.say) bubbles.push({ key: p.id + p.say.text, name: p.id === world.village.chief?.id ? `${p.name}, ${p.woman ? "jefa" : "jefe"}` : p.name, text: p.say.text, ...at2 });
      else if (p.mood && camera.distance < 34) bubbles.push({ key: p.id + p.mood, text: p.mood === "sleep" ? "z" : ICONS[p.mood], ...at2 });
    });
    if (camera.distance > 30) for (const { spot, name } of world.places) {
      const q = PLACE[spot], [x, y, z] = ground(q.x, q.y), s = onScreen(view, [x, y + 1.6, z]);
      if (s && s.x > 0 && s.x < 1 && s.y > 0.12 && s.y < 1) bubbles.push({ key: `lugar ${spot}`, text: name, place: true, x: s.x * innerWidth, y: s.y * innerHeight });
    }
    const end = world.story.last;
    if (world.dilemma) tale = world.dilemma;
    else if (tale && (end?.id !== tale.id || world.minute - end.minute > 90)) tale = null;
    if (!selected) camera.hold = tale || world.village.council?.open ? scene : null;
    panel.tale(world, tale, tale && end?.id === tale.id ? end.option : null);
    panel.show(now, weather, world, feed.online);
    panel.card(world, world.people.find((p) => p.id === selected) ?? null);
    panel.bubbles(bubbles);
  };
  setInterval(() => panel.desk(feed.desk, feed.online), 1e3);
  const FRAME = 1e3 / 30, cost = [];
  let last = 0, frames = 0;
  const tick = (time) => {
    requestAnimationFrame(tick);
    if (time - last < FRAME - 2) return;
    const dt = Math.min(0.1, (time - last) / 1e3 || FRAME / 1e3);
    last = time;
    clock += dt;
    camera.update(dt, nextShot, clear);
    const from = performance.now();
    paint(dt);
    cost.push(performance.now() - from);
    if (cost.length > 60) cost.shift();
    document.body.dataset.cost = (cost.reduce((a, b) => a + b, 0) / cost.length).toFixed(1);
    document.body.dataset.ready = String(++frames);
  };
  requestAnimationFrame(tick);
};
var trouble = (e) => {
  const p = document.createElement("p");
  p.className = "trouble";
  p.textContent = `No se puede dibujar la isla. ${e instanceof Error ? e.message : ""}`;
  document.body.append(p);
  throw e;
};
canvas.addEventListener("webglcontextlost", () => setTimeout(() => location.reload(), 2e3));
try {
  const renderer = makeRenderer(canvas);
  listen((feed) => {
    try {
      run(renderer, feed);
    } catch (e) {
      trouble(e);
    }
  });
} catch (e) {
  trouble(e);
}
