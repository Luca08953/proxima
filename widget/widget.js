// Próxima stats: a ring for today, and the days as stops on the metro line. A day runs until 4 in the morning, as in the app.
const HOST = "https://znqrzkbqccyiirdectxp.supabase.co/functions/v1/proxima-stats?code=";
const P = (light, dark) => ({ light, dark });
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const GROUND = P("#FAFAF9", "#101113"), INK = P("#131416", "#F2F2EF"), GRAY = P("#131416B3", "#F2F2EFB3"), PINK = P("#D92C7B", "#F0589C"), PALE = P("#F2BBD4", "#6B2C49"), EMPTY = P("#13141626", "#F2F2EF2E"), HALF = P("#EC86B4", "#96386A"), ON = P("#FFFFFF", "#131416");

const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  const p = {}; for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(new Date(when))) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const daysFrom = (first, n) => Array.from({ length: n }, (_, i) => first + i);
const weekOf = (day, firstWeekday = 0) => daysFrom(day - (partsOf(day).weekday - firstWeekday + 7) % 7, 7);
const monthGrid = (year, month, firstWeekday = 0) => { const first = weekOf(dayAt(year, month, 1), firstWeekday)[0], weeks = Math.ceil((dayAt(year, month + 1, 1) - first) / 7); return Array.from({ length: weeks }, (_, w) => daysFrom(first + w * 7, 7).map(day => ({ day, n: partsOf(day).n, inMonth: partsOf(day).month === (month + 11) % 12 + 1 }))); };
const sayDay = (day, locale, options) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const weekdayLabels = (locale, firstWeekday = 0) => daysFrom(3 + firstWeekday, 7).map(day => sayDay(day, locale, { weekday: "narrow" }));
const streak = (markOf, today) => { let n = 0; for (let day = markOf(today) ? today : today - 1; markOf(day) && n < 3660; day--) n++; return n; };

const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));
const codeOf = ctx => String(settingsOf(ctx).text ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

// Everything that the pictures show, worked out for the moment of the picture
const read = ctx => {
  const d = ctx.state.stats, now = dayOf(ctx.now - 4 * 3600000, ctx.timeZone), days = d?.days ?? {};
  const min = day => days[new Date(day * DAY).toISOString().slice(0, 10)], has = day => day <= now && min(day) !== undefined, goal = d?.goal || 30;
  const total = d?.total ?? 0, n = streak(has, now);
  return { now, min, has, goal, m: min(now) ?? 0, n, run: n === 1 ? "1 day" : n + " days", time: total < 60 ? total + " min" : Math.floor(total / 60) + " h " + (total % 60) + " min",
    seen: d?.seen ?? 0, strong: d?.strong ?? 0, all: d?.all || 226, note: !d ? "No stats yet" : !d.days ? "Wrong code" : d.example ? "Example" : "" };
};
const t = (s, font, weight = "regular", o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
const gray = (s, font = 13, o = {}) => t(s, font, "regular", { color: GRAY, ...o });

const ring = (r, d, line, font, ...under) => ZStack({ width: d, height: d },
  Circle({ stroke: EMPTY, lineWidth: line, width: d - line, height: d - line }),
  r.m > 0 ? Circle({ trim: [0, Math.min(1, r.m / r.goal)], stroke: PINK, lineWidth: line, lineCap: "round", rotation: -90, width: d - line, height: d - line, accentable: true }) : null,
  VStack({ spacing: 0 }, t(r.m, font, "bold", { contentTransition: "numericText" }), under));

// Days as stops: rows of 7 days (null: no stop). A stop fills with its minutes, days in a row are joined by the line
const stops = (r, rows, w, h, size) => {
  const cw = w / 7, ch = h / rows.length, short = Math.min(w, h), R = size / 2, faint = [], line = [], cup = [], full = [], today = [];
  const arc = (list, x, y, from, to, rad = R) => { const a = from * Math.PI / 180; list.push(["M", (x + rad * Math.cos(a)) / w, (y + rad * Math.sin(a)) / h], ["A", x / w, y / h, rad / short, from, to], ["Z"]); };
  rows.forEach((row, j) => row.forEach((day, i) => {
    if (day === null) return; const x = cw * (i + 0.5), y = ch * (j + 0.5);
    if (!r.has(day)) arc(faint, x, y, 0, 360, day > r.now ? R * 0.35 : R * 0.6);
    else {
      if (i < 6 && row[i + 1] !== null && r.has(row[i + 1])) line.push(["M", x / w, y / h], ["L", (x + cw) / w, y / h]);
      const f = Math.max(0.12, Math.min(1, r.min(day) / r.goal)), a = Math.asin(1 - 2 * f) * 180 / Math.PI;
      arc(cup, x, y, 0, 360); arc(full, x, y, a, 180 - a);
    }
    if (day === r.now) arc(today, x, y, 0, 360, R + 2.5);
  }));
  const layer = (d, paint) => (d.length ? Path({ d, width: w, height: h, ...paint }) : null);
  return ZStack({ width: w, height: h, label: "Practiced " + r.run + " in a row" }, layer(faint, { fill: EMPTY }), layer(line, { stroke: PINK, lineWidth: Math.max(3, size * 0.28) }), layer(cup, { fill: PALE }), layer(full, { fill: PINK, accentable: true }), layer(today, { stroke: INK, lineWidth: 1.5 }));
};
const monthRows = r => { const p = partsOf(r.now); return monthGrid(p.year, p.month, 1).map(week => week.map(c => (c.inMonth ? c.day : null))); };
// The month with its dates: a full circle for a reached goal, else a soft one filled as far as the minutes went
const dates = (r, w, h) => {
  const rows = monthRows(r), cw = w / 7, ch = h / rows.length, R = Math.min(26, cw - 2, ch - 1) / 2, short = Math.min(w, h), line = [], cup = [], part = [], full = [], today = [];
  const arc = (list, x, y, from, to, rad = R) => { const a = from * Math.PI / 180; list.push(["M", (x + rad * Math.cos(a)) / w, (y + rad * Math.sin(a)) / h], ["A", x / w, y / h, rad / short, from, to], ["Z"]); };
  rows.forEach((row, j) => row.forEach((day, i) => {
    if (day === null) return; const x = cw * (i + 0.5), y = ch * (j + 0.5), f = r.has(day) ? r.min(day) / r.goal : -1;
    if (f >= 0 && i < 6 && row[i + 1] !== null && r.has(row[i + 1])) line.push(["M", x / w, y / h], ["L", (x + cw) / w, y / h]);
    if (f >= 1) arc(full, x, y, 0, 360);
    else if (f >= 0) { const a = Math.asin(1 - 2 * Math.max(0.12, f)) * 180 / Math.PI; arc(cup, x, y, 0, 360); arc(part, x, y, a, 180 - a); }
    if (day === r.now) arc(today, x, y, 0, 360, R + 0.5);
  }));
  const layer = (d, paint) => (d.length ? Path({ d, width: w, height: h, ...paint }) : null);
  const n = day => (day === null ? t("", 13, "regular", { width: cw, height: ch }) : t(partsOf(day).n, 13, r.has(day) || day === r.now ? "semibold" : "regular", { width: cw, height: ch, color: !r.has(day) ? (day === r.now ? INK : GRAY) : r.min(day) >= r.goal ? ON : INK }));
  return ZStack({ width: w, height: h }, layer(line, { stroke: PINK, lineWidth: 4 }), layer(cup, { fill: PALE }), layer(part, { fill: HALF }), layer(full, { fill: PINK, accentable: true }), layer(today, { stroke: INK, lineWidth: 1.5 }),
    Grid({ hSpacing: 0, vSpacing: 0 }, rows.map(row => GridRow(row.map(n)))));
};
const month = (ctx, r, w, h) => VStack({ spacing: 4, width: w },
  HStack({ spacing: 0 }, weekdayLabels(ctx.locale, 1).map(s => gray(s, 13, { width: Math.floor(w / 7) }))), dates(r, Math.floor(w / 7) * 7, h));
const refresh = () => Button({ action: "refresh" }, Icon("arrow-clockwise", { label: "Refresh", font: 17, color: GRAY, width: 32, height: 32, frameAlign: "topTrailing" }));
const train = font => Icon("train", { font, style: "fill", color: PINK, label: "Spanish" });
const fact = (value, label) => VStack({ align: "leading", spacing: 8 }, t(value, 20, "bold", { minScale: 0.7 }), gray(label, 15));
const facts = r => VStack({ align: "leading", spacing: 12 }, fact(r.run, r.note || "Spanish streak"), fact(r.time, "in total"));
const sentences = (r, w) => VStack({ align: "leading", spacing: 8, width: w },
  HStack({ spacing: 0, width: w }, t("Sentences", 15, "semibold"), Spacer(), gray(r.seen + " of " + r.all, 15)),
  ZStack({ align: "leading", width: w, height: 10, clip: "capsule" }, Rectangle({ fill: EMPTY }), Rectangle({ fill: PALE, width: w * Math.min(1, r.seen / r.all), height: 10 }), Rectangle({ fill: PINK, width: w * Math.min(1, r.strong / r.all), height: 10 })));
const dots = (r, w, columns) => { const h = w / columns * Math.ceil(r.all / columns); return Dots({ data: Array.from({ length: r.all }, (_, i) => (i < r.strong ? 1 : i < r.seen ? 0.4 : 0)), columns, gap: 0.35, color: PINK, width: w, height: h, label: r.seen + " sentences learned" }); };
const monthName = (ctx, r) => t(sayDay(r.now, ctx.locale, { month: "long" }), 15, "semibold");

widget = {
  layout: 2,
  settings: { text: { title: "Code from Próxima", type: "text", default: "", reload: true } },
  perSettings: ["stats"],
  initialState: { stats: null },
  refreshMinutes: 30,
  async load(ctx) {
    const code = codeOf(ctx) || "example"; // with no code yet: an example, labelled as one
    const r = await fetch(HOST + encodeURIComponent(code)); if (!r.ok) throw new Error("HTTP " + r.status + " for the stats: " + (await r.text()).slice(0, 200));
    const d = await r.json(); ctx.state.stats = d.found && d.days ? d : { found: false };
  },
  actions: { async refresh(ctx) { await widget.load(ctx); } },
  leftOut: { small: ["refresh"] },
  timeline(ctx) { return [0, 1, 2, 3].map(i => { const d = new Date(ctx.now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i, 4).getTime() + 1000, state: {} }; }).filter(e => e.at > ctx.now).slice(0, 3); },
  render(ctx) {
    const r = read(ctx), f = ctx.family, W = ctx.width - 40, H = ctx.height - 40;
    const root = { containerBackground: { linear: [GROUND, GROUND] }, tint: PINK, color: INK, lineGap: 3, padding: 4, spacing: 0, align: "leading", ...FULL };
    if (f === "small") return VStack(root,
      HStack({ spacing: 0, align: "top" }, ring(r, 82, 10, 28, gray("min")), Spacer({ minLength: 0 }), train(28)), Spacer({ minLength: 0 }),
      t(r.note || "Spanish: " + r.run, 13, "semibold", { minScale: 0.8 }), Spacer({ minLength: 0 }), stops(r, [daysFrom(r.now - 6, 7)], W, 16, 11));
    if (f === "medium") return HStack({ ...root, align: "center" },
      VStack({ spacing: 0, width: 98, height: H }, ring(r, 98, 11, 28, gray("min", 15)), Spacer({ minLength: 0 }), t(r.note || r.n + "-day streak", 13, "semibold", { minScale: 0.8 })), Spacer({ minLength: 0 }), dates(r, 168, H), Spacer({ minLength: 0 }),
      VStack({ align: "trailing", spacing: 0, width: 32, height: H }, refresh(), Spacer({ minLength: 0 }), train(28)));
    const top = (d, corner) => HStack({ spacing: 16, align: "center" }, ring(r, d, 13, 34, gray("min", 15)), facts(r), Spacer({ minLength: 0 }), VStack({ align: "trailing", spacing: 0, height: d }, corner, Spacer({ minLength: 0 }), train(28)));
    if (f === "extraWide") { const w = (W - 32) / 2; return HStack({ ...root, spacing: 32, align: "top" }, VStack({ align: "leading", spacing: 0, width: w, height: H }, top(120), Spacer(), sentences(r, w), Spacer({ minLength: 12 }), dots(r, w, 24)),
      VStack({ align: "leading", spacing: 12, width: w, height: H }, HStack({ spacing: 0, height: 32, align: "top", width: w }, monthName(ctx, r), Spacer(), refresh()), month(ctx, r, w, H - 76))); }
    if (f === "large") return VStack(root, top(108, refresh()), Spacer({ minLength: 4 }), monthName(ctx, r), Spacer({ minLength: 6 }), month(ctx, r, W, 120), Spacer({ minLength: 4 }), sentences(r, W));
    return VStack(root, top(114, refresh()), Spacer(), monthName(ctx, r), Spacer({ minLength: 6 }), month(ctx, r, W, 156), Spacer(), sentences(r, W), Spacer({ minLength: 10 }), dots(r, W, 26));
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const r = read(ctx); return Gauge({ value: Math.min(r.m, r.goal), max: r.goal, valueLabel: String(r.m), label: "Spanish minutes", style: "circularCapacity" }); },
    rectangular: ctx => { const r = read(ctx); return VStack({ align: "leading", spacing: 3, maxWidth: "infinity", frameAlign: "leading" }, Text(r.note || "Spanish: " + r.run, { font: 15, weight: "semibold", lineLimit: 1 }), Text(r.m + " of " + r.goal + " min", { font: 15, lineLimit: 1 }), Progress({ value: Math.min(r.m, r.goal), total: r.goal })); },
    inline: ctx => { const r = read(ctx); return Text("Spanish " + r.m + " of " + r.goal + " min"); },
  },
};
