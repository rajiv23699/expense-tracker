import React, { useState, useEffect, useMemo, useRef } from "react";
import { LayoutDashboard, List, CreditCard, Settings, Plus, Pencil, Trash2, X, Moon, Sun, Download, Copy } from "lucide-react";
import { PieChart, Pie, Cell, ComposedChart, ReferenceLine, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, LabelList } from "recharts";

const KEY = "xt-v1";
const DEF = [["Investments / SIP","📈","#059669",true],["EPF / Savings","🏦","#0d9488",true],["Sports & Fitness","🏸","#0ea5e9"],["Food & Dining","🍽️","#f97316"],["Groceries","🛒","#84cc16"],["Transport & Fuel","⛽","#eab308"],["Shopping","🛍️","#ec4899"],["Bills & Utilities","💡","#6366f1"],["Entertainment","🎬","#a855f7"],["Travel","✈️","#06b6d4"],["Subscriptions","🔁","#f43f5e"],["Other","📦","#64748b"]].map(([name, icon, color, pos]) => ({ name, icon, color, pos: !!pos }));
// Credit card date engine. Days past a month's end clamp to its last day.
const onDay = (y, m, d) => new Date(y, m, Math.min(d, new Date(y, m + 1, 0).getDate()));
const daysTo = (a, b) => Math.round((a - b) / 864e5);
export function billing(c, tx, now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth(), today = new Date(y, m, now.getDate());
  const k = onDay(y, m, c.bill) > today ? -1 : 0;
  const [prev, last, next] = [-1, 0, 1].map((i) => onDay(y, m + k + i, c.bill));
  const dueFor = (s) => { const d = onDay(s.getFullYear(), s.getMonth(), c.due); return d > s ? d : onDay(s.getFullYear(), s.getMonth() + 1, c.due); };
  const spend = (from, to) => sum(tx.filter((t) => t.acc === c.id && t.date.slice(0, 10) > iso(from) && t.date.slice(0, 10) <= iso(to)));
  const statement = (s, before) => ({ date: s, key: iso(s), auto: spend(before, s), amt: c.ov?.[iso(s)] ?? spend(before, s), paidAt: c.paid?.[iso(s)], due: dueFor(s) });
  // An earlier bill stays active until its due date has passed
  const old = statement(prev, onDay(y, m + k - 2, c.bill));
  const st = old.due >= today && !old.paidAt && old.amt > 0 ? old : statement(last, prev);
  const owed = !st.paidAt && st.amt > 0;
  const nextDue = owed ? st.due : dueFor(next);
  const days = daysTo(nextDue, today);
  const label = st.paidAt ? "Paid" : !owed ? "Nothing due" : days < 0 ? `Overdue by ${-days} days` : days === 0 ? "Due Today" : `Due in ${days} days`;
  const tone = !owed || days > 10 ? "bg-emerald-500 text-white" : days > 3 ? "bg-amber-400 text-slate-900" : "bg-red-600 text-white animate-pulse";
  return { today, last, next, st, owed, nextDue, days, label, tone, unbilled: spend(last, today), genIn: daysTo(next, today), urgent: owed && days <= 3 };
}
const fmt = (d) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
// Adds the new fields to older saved data without touching existing entries
const migrate = (v) => {
  const cats = [...(v.cats || DEF)];
  [...new Set([...v.tx.map((t) => t.cat), "Other"])].forEach((n) => { if (!cats.some((c) => c.name === n)) cats.push(DEF.find((c) => c.name === n) || { name: n, icon: "🏷️", color: "#64748b", pos: false }); });
  const accounts = v.accounts.map((a) => { if (a.type !== "cc") return a; const bill = a.bill || a.day || 15; return { ...a, bill, due: a.due || ((bill + 19) % 30) + 1, paid: a.paid || {}, ov: a.ov || {} }; });
  return { ...v, accounts, cats, limit: v.limit > 0 ? v.limit : 1500 };
};
const change = (a, b) => !b ? "no earlier spend to compare" : a === b ? "no change" : `${a > b ? "↑" : "↓"} ${Math.round(Math.abs(a - b) / b * 100)}% ${a > b ? "higher" : "lower"}`;
const shift = (key, n) => { const d = new Date(key + "T12:00"); d.setDate(d.getDate() + n); return iso(d); };
const METHODS = { upi: "UPI", cc: "Credit Card", dc: "Debit Card" };
const APPS = ["Google Pay", "PhonePe", "Other UPI"];
const COLORS = { "Credit Card": "#6d5ce7", "Debit Card": "#e0912f", "Google Pay": "#1a9e75", PhonePe: "#b0479c", "Other UPI": "#64748b" };
const inr = (n) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const sum = (a) => a.reduce((s, t) => s + t.amt, 0);
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const nowStr = () => { const d = new Date(); return `${iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// localStorage where allowed; window.storage in the Claude preview; otherwise memory only
const store = {
  async load() {
    try { const v = localStorage.getItem(KEY); if (v) return JSON.parse(v); } catch (e) {}
    try { const r = await window.storage.get(KEY); return JSON.parse(r.value); }
    catch (e) { if (e && e.code === "read_failed") throw e; return null; }
  },
  async save(data) {
    const s = JSON.stringify(data);
    try { localStorage.setItem(KEY, s); return true; } catch (e) {}
    try { return !!(await window.storage.set(KEY, s)); } catch (e) { return false; }
  },
};

function demo() {
  const accounts = [
    { id: "c1", type: "cc", name: "Regalia", issuer: "HDFC", last4: "4821", limit: 250000, day: 15 },
    { id: "c2", type: "cc", name: "Amazon Pay", issuer: "ICICI", last4: "0937", limit: 150000, day: 5 },
    { id: "c3", type: "cc", name: "Millennia", issuer: "HDFC", last4: "3356", limit: 100000 },
    { id: "d1", type: "dc", name: "Salary Account", issuer: "SBI", last4: "7710" },
    { id: "u1", type: "upi", name: "Primary GPay", app: "Google Pay" },
    { id: "u2", type: "upi", name: "PhonePe", app: "PhonePe" },
  ];
  const from = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
  [["c1", -18, 2, 18450], ["c2", -5, 18, 7320], ["c3", -12, 8, 5210]].forEach(([id, b, d, amt]) => {
    const c = accounts.find((a) => a.id === id), s = from(b), key = iso(s);
    Object.assign(c, { bill: s.getDate(), due: from(d).getDate(), ov: { [key]: amt }, paid: id === "c3" ? { [key]: new Date().toISOString() } : {} });
  });
  const tx = [];
  for (let day = 1; day <= new Date().getDate(); day++) {
    if (day % 13 === 7) continue;
    const add = (title, amt, cat, acc) => { const d = new Date(); d.setDate(day); d.setHours(0, tx.length % 60); const a = accounts.find((x) => x.id === acc); tx.push({ id: "s" + tx.length, title, amt, cat, method: a.type, acc, an: a.name, app: a.app, date: `${iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`, notes: "", ex: false }); };
    add("Coffee", 180, "Food & Dining", "u1");
    add("Auto/Cab", 140, "Transport & Fuel", "u2");
    if (day % 3 === 0) add("BigBasket", 850, "Groceries", "c2");
    if (day % 4 === 0) add("Petrol", 900, "Transport & Fuel", "c1");
    if (day % 6 === 2) add("Badminton court", 600, "Sports & Fitness", "u1");
    if (day % 8 === 3) add("Electricity", 1100, "Bills & Utilities", "u2");
    if (day % 9 === 4) add("Amazon", 4200, "Shopping", "c2");
    if (day % 5 === 1) add("Mutual Fund SIP", 5000, "Investments / SIP", "d1");
    if (day % 11 === 3) add("Stocks", 2000, "Investments / SIP", "d1");
  }
  return migrate({ tx, accounts, dark: false });
}

function range(key) {
  const n = new Date(), y = n.getFullYear(), m = n.getMonth(), d = n.getDate();
  const D = (yy, mm, dd) => new Date(yy, mm, dd);
  const wd = (n.getDay() + 6) % 7;
  const prevDays = Math.min(d, D(y, m, 0).getDate());
  const r = {
    Today: [D(y, m, d), D(y, m, d + 1), D(y, m, d - 1), D(y, m, d)],
    "This Week": [D(y, m, d - wd), D(y, m, d + 1), D(y, m, d - wd - 7), D(y, m, d - 6)],
    "This Month": [D(y, m, 1), D(y, m, d + 1), D(y, m - 1, 1), D(y, m - 1, prevDays + 1)],
    "Last Month": [D(y, m - 1, 1), D(y, m, 1), D(y, m - 2, 1), D(y, m - 1, 1)],
    "All Time": [D(1970, 0, 1), D(9999, 0, 1)],
  };
  return r[key];
}
const within = (t, a, b) => { const d = new Date(t.date); return d >= a && d < b; };
// Forms are avoided because sandboxed previews block submission
const valid = (box) => [...box.querySelectorAll("input,select")].every((el) => el.reportValidity());
const onEnter = (e) => { if (e.key === "Enter" && e.target.tagName === "INPUT") e.currentTarget.querySelector("[data-save]").click(); };
const RANGES = ["Today", "This Week", "This Month", "Last Month", "All Time"];

export default function App() {
  const [data, setData] = useState(null);
  const [saveState, setSaveState] = useState(true);
  const [page, setPage] = useState("Dashboard");
  const [period, setPeriod] = useState("This Month");
  const [exp, setExp] = useState(null);
  const [acct, setAcct] = useState(null);
  const [ask, setAsk] = useState(null);
  const [cm, setCm] = useState(false);
  const [month, setMonth] = useState(() => iso(new Date()).slice(0, 7));
  const [sel, setSel] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [f, setF] = useState({ q: "", method: "", acc: "", cat: "", from: "", to: "", pol: "" });
  const canSave = useRef(true);

  useEffect(() => {
    store.load().then((v) => setData(v ? migrate(v) : demo())).catch(() => { canSave.current = false; setSaveState(false); setData(demo()); });
  }, []);
  useEffect(() => { if (data && canSave.current) store.save(data).then(setSaveState); }, [data]);
  useEffect(() => {
    const h = (e) => {
      if (e.key === "Escape") { setExp(null); setAcct(null); setAsk(null); setCm(false); return; }
      if (e.key.toLowerCase() !== "n" || e.ctrlKey || e.metaKey || e.altKey || exp || acct || ask || cm || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      e.preventDefault(); setExp({});
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [exp, acct, ask, cm]);

  if (!data) return <div className="p-8">Loading your expenses…</div>;
  const { tx, accounts, dark, cats, limit } = data;
  const isPos = (t) => t.pol ? t.pol === "pos" : !!cats.find((c) => c.name === t.cat)?.pos;
  const card = `rounded-xl border p-4 shadow-sm ${dark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"}`;
  const input = `w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${dark ? "bg-slate-800 border-slate-700 text-slate-100" : "bg-white border-slate-300 text-slate-900"}`;
  const ghost = `rounded-lg border px-3 py-2 text-sm inline-flex items-center gap-2 transition hover:border-indigo-500 ${dark ? "border-slate-700" : "border-slate-300"}`;
  const primary = "rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-sm font-medium transition inline-flex items-center justify-center gap-2";
  const tip = { contentStyle: { background: dark ? "#1e293b" : "#fff", border: "none", borderRadius: 8 }, itemStyle: { color: dark ? "#f1f5f9" : "#0f172a" }, labelStyle: { color: "#64748b" }, formatter: (v) => inr(v) };
  const axis = { fontSize: 11, fill: "#64748b" };

  const toast = (msg) => { const id = uid(); setToasts((t) => [...t, { id, msg }]); setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2500); };
  const accName = (t) => !t.acc ? t.an : accounts.find((a) => a.id === t.acc)?.name || `${t.an} (deleted)`;
  const source = (t) => (t.method === "upi" ? accounts.find((a) => a.id === t.acc)?.app || t.app || "Other UPI" : METHODS[t.method]);
  const upsert = (key, item) => setData((d) => ({ ...d, [key]: d[key].some((x) => x.id === item.id) ? d[key].map((x) => (x.id === item.id ? item : x)) : [...d[key], item] }));
  const remove = (key, item, label) => setAsk({ text: `Delete ${label}?`, yes: () => { setData((d) => ({ ...d, [key]: d[key].filter((x) => x.id !== item.id) })); toast(`Deleted ${label}`); } });

  const [a, b, pa, pb] = range(period);
  const inRange = tx.filter((t) => !t.ex && within(t, a, b));
  const list = inRange.filter((t) => !isPos(t));
  const invested = sum(inRange.filter(isPos));
  const total = sum(list);
  const prev = pa ? sum(tx.filter((t) => !t.ex && !isPos(t) && within(t, pa, pb))) : 0;
  const byM = (m) => sum(list.filter((t) => t.method === m));
  const bySrc = Object.keys(COLORS).map((name) => ({ name, value: sum(list.filter((t) => source(t) === name)) }));
  const byCat = cats.map(({ name, color }) => { const v = sum(list.filter((t) => t.cat === name)); return { name, color, v, label: `${inr(v)} (${total ? Math.round((v / total) * 100) : 0}%)` }; }).filter((c) => c.v).sort((x, y) => y.v - x.v);
  const first = period === "All Time" ? new Date(list.map((t) => t.date).sort()[0] || Date.now()) : a;
  const end = new Date(Math.min(b, new Date(iso(new Date()) + "T23:59"))); 
  const dayCount = Math.max(1, Math.ceil((end - new Date(iso(first) + "T00:00")) / 864e5));
  const trend = [];
  if (period === "All Time") [...new Set(list.map((t) => t.date.slice(0, 7)))].sort().forEach((k) => trend.push({ d: k, v: sum(list.filter((t) => t.date.startsWith(k))) }));
  else for (let d = new Date(a); d < b; d.setDate(d.getDate() + 1)) trend.push({ d: `${d.getDate()}/${d.getMonth() + 1}`, v: sum(list.filter((t) => t.date.startsWith(iso(d)))) });
  const top = list.reduce((m, t) => (t.amt > (m?.amt || 0) ? t : m), null);
  const counts = {}; list.filter((t) => t.method === "upi").forEach((t) => (counts[source(t)] = (counts[source(t)] || 0) + 1));
  const fav = Object.entries(counts).sort((x, y) => y[1] - x[1])[0];
  const insights = [byCat[0] && `Top category: ${byCat[0].name} (${Math.round((byCat[0].v / total) * 100)}% of total)`, top && `Highest single expense: ${inr(top.amt)} at ${top.title}`, fav && `Most used UPI app: ${fav[0]}`].filter(Boolean);

  const days = {};
  tx.filter((t) => !t.ex).forEach((t) => { const k = t.date.slice(0, 10); days[k] ||= { neg: 0, pos: 0, list: [] }; days[k][isPos(t) ? "pos" : "neg"] += t.amt; days[k].list.push(t); });
  const day = (k) => days[k] || { neg: 0, pos: 0, list: [] };
  const todayKey = iso(new Date()), now = day(todayKey), pct = now.neg / limit * 100;
  const week = [1, 2, 3, 4, 5, 6, 7].reduce((s, i) => s + day(shift(todayKey, -i)).neg, 0) / 7;
  const status = (x) => !x.list.length ? ["No entries", dark ? "bg-slate-800" : "bg-slate-200"] : x.neg > limit * 1.15 ? ["Over limit", "bg-red-500 text-white"] : x.neg > limit ? ["Slightly over", "bg-amber-400 text-slate-900"] : x.pos > 0 ? ["Invested and under", "bg-emerald-600 text-white"] : x.neg >= limit * 0.8 ? ["Near limit", "bg-amber-400 text-slate-900"] : ["Under limit", "bg-emerald-200 text-slate-900"];
  const [yy, mm] = month.split("-").map(Number);
  const monthKeys = Array.from({ length: new Date(yy, mm, 0).getDate() }, (_, i) => `${month}-${pad(i + 1)}`);
  const logged = monthKeys.filter((k) => k <= todayKey && days[k]);
  let streak = 0;
  for (const k of Object.keys(days).filter((k) => k <= todayKey).sort().reverse()) { if (days[k].neg > limit) break; streak++; }
  const chartData = monthKeys.map((k) => ({ k, d: +k.slice(8), pos: day(k).pos, neg: -day(k).neg }));
  const gap = (n) => n <= limit ? `${inr(limit - n)} under` : `Over by ${inr(n - limit)}`;
  const DayTip = ({ active, payload }) => { if (!active || !payload?.length) return null; const k = payload[0].payload.k, x = day(k); return <div className={card + " text-xs"}><p className="font-semibold">{k}</p><p>Negative: {inr(x.neg)}</p><p>Limit: {gap(x.neg)}</p><p className="text-emerald-500">Invested: {inr(x.pos)}</p><p>vs prev day: {change(x.neg, day(shift(k, -1)).neg)}</p></div>; };

  const bills = accounts.filter((x) => x.type === "cc").map((c) => ({ c, ...billing(c, tx) })).sort((x, y) => x.nextDue - y.nextDue);
  const cycleSpend = (c) => { const x = billing(c, tx); return x.unbilled + (x.owed ? x.st.amt : 0); };
  const patchCard = (c, key, k, val, msg) => { const map = { ...c[key] }; if (val === null) delete map[k]; else map[k] = val; upsert("accounts", { ...c, [key]: map }); toast(msg); };
  const payBtn = (b) => (b.owed || b.st.paidAt) && <button className={ghost} onClick={() => patchCard(b.c, "paid", b.st.key, b.st.paidAt ? null : new Date().toISOString(), b.st.paidAt ? "Marked as unpaid" : "Bill marked as paid")}>{b.st.paidAt ? "Undo paid" : "Mark as Paid"}</button>;
  const pill = (b) => <span className={`rounded-full px-2 py-1 text-xs font-semibold ${b.tone}`}>{b.label}</span>;
  const cards = accounts.filter((x) => x.type === "cc");
  const creditLimit = cards.reduce((s, c) => s + Number(c.limit), 0);
  const used = cards.reduce((s, c) => s + cycleSpend(c), 0);
  const Meter = ({ u, l }) => { const p = l ? (u / l) * 100 : 0; return <div className="mt-2"><div className={`h-2 rounded ${dark ? "bg-slate-800" : "bg-slate-100"}`}><div className={`h-2 rounded ${p > 75 ? "bg-rose-500" : p > 30 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: Math.min(p, 100) + "%" }} /></div><p className="text-xs text-slate-500 mt-1">{inr(u)} of {inr(l)} ({p.toFixed(1)}%) outstanding</p></div>; };
  const Empty = ({ text = "No expenses here yet." }) => <div className="h-full flex flex-col items-center justify-center gap-3 py-8 text-sm text-slate-500">{text}<button className={primary} onClick={() => setExp({})}>Add expense</button></div>;
  const Chart = ({ title, empty, h = 260, children }) => <section className={card}><h2 className="font-semibold mb-3">{title}</h2><div style={{ height: h }}>{empty ? <Empty /> : <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>}</div></section>;

  const rows = tx.filter((t) => (t.title + " " + t.notes).toLowerCase().includes(f.q.toLowerCase()) && (!f.method || t.method === f.method) && (!f.acc || t.acc === f.acc) && (!f.cat || t.cat === f.cat) && (!f.pol || (isPos(t) ? "pos" : "neg") === f.pol) && (!f.from || t.date.slice(0, 10) >= f.from) && (!f.to || t.date.slice(0, 10) <= f.to)).sort((x, y) => y.date.localeCompare(x.date));
  const csv = () => [["Date", "Title", "Amount", "Category", "Method", "Account", "Notes", "Excluded", "Type"], ...tx.map((t) => [t.date, t.title, t.amt, t.cat, METHODS[t.method], accName(t), t.notes, t.ex, isPos(t) ? "Positive" : "Negative"])].map((r) => r.map((v) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`).join(",")).join("\n");
  const download = () => { const l = document.createElement("a"); l.href = URL.createObjectURL(new Blob(["\ufeff" + csv()], { type: "text/csv" })); l.download = `expenses-${iso(new Date())}.csv`; l.click(); toast("CSV export started"); };
  const select = (k, label, opts) => <select aria-label={label} className={input} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value, ...(k === "method" ? { acc: "" } : {}) })}><option value="">{label}</option>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
  const nav = [["Dashboard", LayoutDashboard], ["Transactions", List], ["Cards & Accounts", CreditCard], ["Settings", Settings]];
  const reset = (text, next, msg) => setAsk({ text, yes: () => { setData(migrate({ limit, ...next, dark })); toast(msg); } });

  return (
    <div className={`min-h-screen md:flex ${dark ? "bg-slate-950 text-slate-100" : "bg-slate-50 text-slate-900"}`} style={{ colorScheme: dark ? "dark" : "light" }}>
      <nav className={`fixed bottom-0 inset-x-0 z-20 flex border-t md:static md:w-56 md:flex-col md:gap-1 md:border-t-0 md:border-r md:p-3 ${dark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"}`}>
        <p className="hidden md:block text-xl font-bold px-3 py-3">₹ Kharcha</p>
        {nav.map(([n, I]) => <button key={n} onClick={() => setPage(n)} className={`flex-1 md:flex-none flex flex-col md:flex-row items-center gap-1 md:gap-3 rounded-lg p-2 md:px-3 text-xs md:text-sm transition ${page === n ? "text-indigo-500 font-semibold" : "text-slate-500"}`}><I size={18} />{n}</button>)}
      </nav>

      <main className="flex-1 min-w-0 p-4 md:p-8 pb-36 space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">{page}</h1>
          <button aria-label="Toggle theme" className={ghost} onClick={() => setData({ ...data, dark: !dark })}>{dark ? <Sun size={16} /> : <Moon size={16} />}</button>
        </header>
        {!saveState && <p role="alert" className="text-sm text-amber-600">Storage is unavailable here, so changes may be lost on reload. Export a CSV to keep a copy.</p>}

        {page === "Dashboard" && <>
          {bills.some((b) => b.urgent) && <div role="alert" className="rounded-lg bg-red-600 text-white p-3 text-sm font-medium">{bills.filter((b) => b.urgent).map((b) => <p key={b.c.id}>{b.c.name}: {inr(b.st.amt)}, {b.label.toLowerCase()} ({fmt(b.nextDue)})</p>)}</div>}
          {bills.length > 0 && <section className={card}><h2 className="font-semibold mb-2">Upcoming Credit Card Bills</h2>{bills.map((b) => <div key={b.c.id} className="flex flex-wrap items-center gap-3 py-2 text-sm"><span className="font-medium mr-auto">{b.c.name} <span className="text-slate-500">due {fmt(b.nextDue)}</span></span>{pill(b)}<span className="tabular-nums">{inr(b.owed ? b.st.amt : 0)}</span>{payBtn(b)}</div>)}</section>}
          <section className={card + " space-y-2"}>
            <div className="flex flex-wrap justify-between gap-2"><h2 className="font-semibold">Today's status</h2><LimitEdit {...{ limit, input, ghost }} save={(n) => { setData({ ...data, limit: n }); toast("Daily limit updated"); }} /></div>
            <p className="text-2xl font-bold">{inr(now.neg)} <span className="text-sm font-normal text-slate-500">of {inr(limit)}</span></p>
            <div role="progressbar" aria-valuenow={Math.round(pct)} title={`${Math.round(pct)}% of limit`} className={`h-3 rounded ${dark ? "bg-slate-800" : "bg-slate-100"}`}><div className={`h-3 rounded transition-all ${pct > 100 ? "bg-red-500" : pct >= 75 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: Math.min(pct, 100) + "%" }} /></div>
            <p className="font-medium">{now.neg <= limit ? `${inr(limit - now.neg)} left for today` : `Over daily limit by ${inr(now.neg - limit)}`}</p>
            <p className="text-sm text-slate-500">vs yesterday: {change(now.neg, day(shift(todayKey, -1)).neg)}. vs 7-day average ({inr(Math.round(week))}): {change(now.neg, week)}.</p>
            {now.pos > 0 && <p className="text-sm text-emerald-500 font-semibold">{inr(now.pos)} invested today. Great day!</p>}
          </section>
          <section className={card + " space-y-3"}>
            <div className="flex flex-wrap justify-between gap-2"><h2 className="font-semibold">Daily behavior and spend calendar</h2><input aria-label="Month" type="month" className={input + " max-w-xs"} value={month} onChange={(e) => { if (e.target.value) { setMonth(e.target.value); setSel(null); } }} /></div>
            <p className="text-sm">Days under limit: <b>{logged.filter((k) => days[k].neg <= limit).length} / {logged.length}</b> logged. Days invested: <b>{logged.filter((k) => days[k].pos > 0).length}</b>. Under-limit streak: <b>{streak}</b></p>
            <div className="grid grid-cols-7 gap-1 max-w-md text-xs text-center">
              {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((x) => <span key={x} className="text-slate-500">{x}</span>)}
              {Array.from({ length: (new Date(yy, mm - 1, 1).getDay() + 6) % 7 }, (_, i) => <span key={"b" + i} />)}
              {monthKeys.map((k) => <button key={k} title={status(day(k))[0]} aria-label={`${k}: ${status(day(k))[0]}`} onClick={() => setSel(k)} className={`h-9 rounded ${status(day(k))[1]} ${sel === k ? "ring-2 ring-indigo-500" : ""}`}>{+k.slice(8)}</button>)}
            </div>
            <p className="text-xs text-slate-500">Dark green: invested and within limit. Mint: under limit. Amber: near or less than 15% over. Red: 15% or more over. Gray: no entries.</p>
            {sel && <div className="border-t border-slate-500 border-opacity-30 pt-3 text-sm space-y-1">
              <div className="flex justify-between"><b>{sel}: {status(day(sel))[0]}</b><button aria-label="Close day" onClick={() => setSel(null)}><X size={16} /></button></div>
              <p>Negative {inr(day(sel).neg)} ({gap(day(sel).neg)}). Invested {inr(day(sel).pos)}. vs previous day: {change(day(sel).neg, day(shift(sel, -1)).neg)}.</p>
              {day(sel).list.map((t) => <p key={t.id} className="flex justify-between"><span>{t.title} ({t.cat})</span><span className={isPos(t) ? "text-emerald-500" : "text-rose-500"}>{isPos(t) ? "+" : "-"}{inr(t.amt)}</span></p>)}
            </div>}
            <div style={{ height: 300 }}><ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} stackOffset="sign"><XAxis dataKey="d" tick={axis} /><YAxis tick={axis} width={60} tickFormatter={(n) => inr(Math.abs(n))} domain={[(m) => Math.min(m, -limit * 1.1), "auto"]} /><Tooltip content={<DayTip />} /><Legend />
                <Bar dataKey="pos" name="Invested" stackId="s" fill="#10b981" /><Bar dataKey="neg" name="Spent" stackId="s" fill="#f87171" />
                <ReferenceLine y={0} stroke="#64748b" /><ReferenceLine y={-limit} stroke="#f59e0b" strokeDasharray="6 4" label={{ value: "Daily limit", ...axis, position: "insideBottomRight" }} />
              </ComposedChart>
            </ResponsiveContainer></div>
          </section>
          <div className="flex flex-wrap gap-2">{RANGES.map((r) => <button key={r} onClick={() => setPeriod(r)} className={r === period ? primary : ghost}>{r}</button>)}</div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[["Total positive (invested)", invested, <p className="text-xs text-emerald-500 mt-2">Wealth-building</p>],
              ["Total negative (consumption)", total, <p className="text-xs text-slate-500 mt-2">{prev ? `${total >= prev ? "▲" : "▼"} ${Math.abs(((total - prev) / prev) * 100).toFixed(1)}% vs previous period` : "No earlier data to compare"}</p>],
              ["UPI total", byM("upi"), <p className="text-xs text-slate-500 mt-2">Google Pay {inr(bySrc[2].value)}<br />PhonePe {inr(bySrc[3].value)}</p>],
              ["Credit card total", byM("cc"), <Meter u={used} l={creditLimit} />],
              ["Debit card total", byM("dc")],
              ["Daily average", Math.round(total / dayCount), <p className="text-xs text-slate-500 mt-2">Over {dayCount} day(s)</p>], ["Savings ratio", `${total + invested ? Math.round(invested / (total + invested) * 100) : 0}%`]].map(([k, v, extra]) => <div key={k} className={card}><p className="text-sm text-slate-500">{k}</p><p className="text-2xl font-bold tabular-nums">{typeof v === "string" ? v : inr(v)}</p>{extra}</div>)}
          </div>
          {insights.length > 0 && <div className="grid gap-2 md:grid-cols-3">{insights.map((s) => <p key={s} className="rounded-lg border-l-4 border-indigo-500 bg-indigo-500 bg-opacity-10 px-3 py-2 text-sm">{s}</p>)}</div>}
          <div className="grid gap-4 lg:grid-cols-2">
            <Chart title="Spending by payment method" empty={!total}>
              <PieChart><Pie data={bySrc.filter((s) => s.value)} dataKey="value" innerRadius="55%" outerRadius="80%" stroke="none">{bySrc.filter((s) => s.value).map((s) => <Cell key={s.name} fill={COLORS[s.name]} />)}</Pie><Tooltip {...tip} /><Legend /></PieChart>
            </Chart>
            <Chart title={period === "All Time" ? "Monthly spending trend" : "Daily spending trend"} empty={!total}>
              <BarChart data={trend}><XAxis dataKey="d" tick={axis} /><YAxis tick={axis} width={60} tickFormatter={inr} /><Tooltip {...tip} cursor={{ fillOpacity: 0.1 }} /><Bar dataKey="v" name="Spent" fill="#6366f1" radius={[4, 4, 0, 0]} /></BarChart>
            </Chart>
          </div>
          <Chart title="Category breakdown" empty={!total} h={Math.max(220, byCat.length * 38)}>
            <BarChart data={byCat} layout="vertical" margin={{ right: 100 }}><XAxis type="number" hide /><YAxis type="category" dataKey="name" width={110} tick={axis} /><Tooltip {...tip} cursor={{ fillOpacity: 0.1 }} /><Bar dataKey="v" name="Spent" fill="#6366f1" radius={[0, 4, 4, 0]}>{byCat.map((c) => <Cell key={c.name} fill={c.color} />)}<LabelList dataKey="label" position="right" style={axis} /></Bar></BarChart>
          </Chart>
        </>}

        {page === "Transactions" && <>
          <div className="grid gap-2 sm:grid-cols-3">
            <input className={input} placeholder="Search title or notes" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
            {select("method", "All methods", Object.entries(METHODS))}
            {select("acc", "All accounts", accounts.filter((x) => !f.method || x.type === f.method).map((x) => [x.id, x.name]))}
            {select("cat", "All categories", cats.map((c) => [c.name, c.name]))}
            <input aria-label="From date" type="date" className={input} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
            <input aria-label="To date" type="date" className={input} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
          </div>
          <div className="flex flex-wrap gap-2">{[["", "All"], ["neg", "Negative (Expenses)"], ["pos", "Positive (Investments)"]].map(([k, l]) => <button key={k} className={f.pol === k ? primary : ghost} onClick={() => setF({ ...f, pol: k })}>{l}</button>)}</div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="mr-auto text-sm text-slate-500">{rows.length} entries, {inr(sum(rows))}</p>
            <button className={ghost} onClick={() => setF({ q: "", method: "", acc: "", cat: "", from: "", to: "", pol: "" })}>Clear filters</button>
            <button className={ghost} onClick={download}><Download size={16} />Export to CSV</button>
            <button className={ghost} onClick={() => navigator.clipboard.writeText(csv()).then(() => toast("CSV copied"), () => toast("Copy was blocked"))}><Copy size={16} />Copy CSV</button>
          </div>
          <div className={card + " overflow-x-auto"}>
            {!rows.length ? <Empty text="No expenses match." /> : <table className="w-full text-sm whitespace-nowrap">
              <thead className="text-left text-slate-500"><tr>{["Date", "Title", "Category", "Paid with", "Amount", "Actions"].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead>
              <tbody>{rows.map((t) => <tr key={t.id} className={`border-t ${dark ? "border-slate-800" : "border-slate-100"}`}>
                <td className="p-2">{new Date(t.date).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</td>
                <td className="p-2">{t.title}{t.ex && <span className="ml-2 text-xs text-amber-600">Excluded</span>}<div className="text-xs text-slate-500">{t.notes}</div></td>
                <td className="p-2">{t.cat}</td><td className="p-2">{accName(t)}</td><td className={`p-2 font-semibold tabular-nums ${isPos(t) ? "text-emerald-500" : "text-rose-500"}`}>{isPos(t) ? "+" : "-"}{inr(t.amt)} <span className={`ml-1 rounded-full px-2 py-1 text-xs bg-opacity-10 ${isPos(t) ? "bg-emerald-500" : "bg-rose-500"}`}>{isPos(t) ? "Positive" : "Negative"}</span></td>
                <td className="p-2"><button aria-label="Edit" className="p-1 mr-2" onClick={() => setExp(t)}><Pencil size={15} /></button><button aria-label="Delete" className="p-1 text-rose-500" onClick={() => remove("tx", t, t.title)}><Trash2 size={15} /></button></td>
              </tr>)}</tbody>
            </table>}
          </div>
        </>}

        {page === "Cards & Accounts" && Object.entries({ cc: "Credit cards", dc: "Debit cards and bank accounts", upi: "UPI apps" }).map(([type, title]) => <section key={type}>
          <div className="flex justify-between items-center mb-2"><h2 className="font-semibold">{title}</h2><button className={ghost} onClick={() => setAcct({ type, app: APPS[0] })}><Plus size={15} />Add</button></div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {accounts.filter((x) => x.type === type).map((x) => type === "cc" ? <CardTile key={x.id} {...{ b: { c: x, ...billing(x, tx) }, card, input, ghost, pill, payBtn, Meter }} used={cycleSpend(x)} edit={() => setAcct(x)} del={() => remove("accounts", x, x.name)} override={(k, v) => patchCard(x, "ov", k, v, v === null ? "Using calculated amount" : "Statement amount updated")} /> : <div key={x.id} className={card}>
              <div className="flex justify-between"><div><p className="font-semibold">{x.name}</p><p className="text-sm text-slate-500">{type === "upi" ? x.app : `${x.issuer} •••• ${x.last4}`}</p></div>
                <div className="flex items-start gap-2"><button aria-label="Edit" onClick={() => setAcct(x)}><Pencil size={15} /></button><button aria-label="Delete" className="text-rose-500" onClick={() => remove("accounts", x, x.name)}><Trash2 size={15} /></button></div></div>
            </div>)}
            {!accounts.some((x) => x.type === type) && <p className="text-sm text-slate-500">Nothing added. Use Add to create one.</p>}
          </div>
        </section>)}

        {page === "Settings" && <div className={card + " space-y-3 max-w-md"}>
          <p className="text-sm text-slate-500">Entries are typed by you and stay in this browser.</p>
          <button className={ghost} onClick={() => reset("Remove all expenses and accounts? This clears demo data and your own entries.", { tx: [], accounts: [], cats }, "All data cleared")}>Clear Demo Data</button>{" "}
          <button className={ghost} onClick={() => reset("Replace everything with fresh sample data?", demo(), "Sample data restored")}>Reset Data</button>
          <div className="flex flex-wrap gap-3 items-center"><button className={ghost} onClick={() => setCm(true)}>Manage Categories</button><LimitEdit {...{ limit, input, ghost }} save={(n) => { setData({ ...data, limit: n }); toast("Daily limit updated"); }} /></div>
        </div>}
      </main>

      <button onClick={() => setExp({})} className={primary + " fixed right-4 bottom-20 md:bottom-6 z-20 shadow-lg"}><Plus size={18} />Add Expense</button>

      {exp && <ExpenseForm init={exp} {...{ tx, accounts, cats, input, ghost, primary, card }} manage={() => setCm(true)} close={() => setExp(null)}
        save={(t) => { upsert("tx", t); toast(exp.id ? "Expense updated" : "Expense added"); }} goAccounts={() => { setExp(null); setPage("Cards & Accounts"); }} />}
      {cm && <CatManager {...{ cats, input, ghost, primary, card }} close={() => setCm(false)} save={(rows) => {
        setData((d) => ({ ...d, cats: rows.map(({ old, ...c }) => c), tx: d.tx.map((t) => { const r = rows.find((c) => c.old === t.cat); return r ? { ...t, cat: r.name } : { ...t, cat: "Other", pol: t.pol || (isPos(t) ? "pos" : "neg") }; }) }));
        setCm(false); toast("Categories saved");
      }} />}
      {acct && <Modal card={card} title={acct.id ? "Edit account" : "Add account"} close={() => setAcct(null)}>
        <div className="space-y-3" onKeyDown={onEnter}>
          {[["name", acct.type === "upi" ? "Label" : "Name"], ...(acct.type === "upi" ? [] : [["issuer", acct.type === "cc" ? "Issuer" : "Bank"], ["last4", "Last 4 digits", { pattern: "[0-9]{4}", inputMode: "numeric", maxLength: 4 }]]), ...(acct.type === "cc" ? [["limit", "Credit limit (₹)", { type: "number", min: 1 }], ["bill", "Billing / statement day (1–31)", { type: "number", min: 1, max: 31 }], ["due", "Payment due day (1–31)", { type: "number", min: 1, max: 31 }]] : [])].map(([k, l, p]) => <label key={k} className="block text-sm">{l}<input name={k} required defaultValue={acct[k]} className={input} {...p} /></label>)}
          {acct.type === "upi" && <label className="block text-sm">App<select name="app" defaultValue={acct.app} className={input}>{APPS.map((x) => <option key={x}>{x}</option>)}</select></label>}
          <button type="button" data-save className={primary + " w-full"} onClick={(e) => { const box = e.currentTarget.parentElement; if (!valid(box)) return; const v = Object.fromEntries([...box.querySelectorAll("[name]")].map((el) => [el.name, el.value])); upsert("accounts", { ...acct, ...v, id: acct.id || uid(), ...(v.limit && { limit: +v.limit, bill: +v.bill, due: +v.due, paid: acct.paid || {}, ov: acct.ov || {} }) }); toast(acct.id ? "Account updated" : "Account added"); setAcct(null); }}>Save account</button>
        </div>
      </Modal>}
      {ask && <Modal card={card} title="Please confirm" close={() => setAsk(null)}><p className="text-sm mb-4">{ask.text}</p><div className="flex justify-end gap-2"><button className={ghost} onClick={() => setAsk(null)}>Cancel</button><button className={primary} onClick={() => { ask.yes(); setAsk(null); }}>Confirm</button></div></Modal>}
      <div aria-live="polite" className="fixed top-4 right-4 z-50 space-y-2">{toasts.map((t) => <div key={t.id} className="rounded-lg bg-slate-800 text-white text-sm px-4 py-2 shadow-lg">{t.msg}</div>)}</div>
    </div>
  );
}

function Modal({ card, title, close, children }) {
  return <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black bg-opacity-50 p-3" onMouseDown={(e) => e.target === e.currentTarget && close()}>
    <div role="dialog" aria-label={title} className={card + " w-full max-w-lg overflow-y-auto"} style={{ maxHeight: "92vh" }}>
      <div className="flex justify-between mb-3"><h2 className="font-semibold text-lg">{title}</h2><button aria-label="Close" onClick={close}><X size={18} /></button></div>{children}
    </div>
  </div>;
}

function ExpenseForm({ init, tx, accounts, cats, manage, input, ghost, primary, card, close, save, goAccounts }) {
  const blank = () => ({ amt: "", date: nowStr(), title: "", cat: "Food & Dining", pol: "", method: "upi", acc: accounts.find((a) => a.type === "upi")?.id || "", notes: "", ex: false });
  const [v, setV] = useState(() => (init.id ? init : blank()));
  const amount = useRef(null);
  const [err, setErr] = useState("");
  useEffect(() => { amount.current.focus(); }, []);
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const cat = cats.find((c) => c.name === v.cat) || cats.find((c) => c.name === "Other");
  const options = accounts.filter((a) => a.type === v.method);
  const chips = useMemo(() => {
    const m = {};
    [...tx].sort((a, b) => a.date.localeCompare(b.date)).forEach((t) => { const k = t.title.toLowerCase(); m[k] = { ...t, n: (m[k]?.n || 0) + 1 }; });
    return Object.values(m).sort((a, b) => b.n - a.n || b.date.localeCompare(a.date)).slice(0, 5);
  }, [tx]);
  const submit = (e, another) => {
    const a = options.find((x) => x.id === v.acc);
    const problem = !(+v.amt > 0) ? "Enter an amount above 0." : !v.title.trim() ? "Enter a title or merchant." : !v.date ? "Choose a date and time." : options.length && !v.acc ? "Choose an account or app." : "";
    setErr(problem);
    if (problem) return;
    save({ ...v, cat: cat.name, id: init.id || uid(), amt: +v.amt, title: v.title.trim(), an: a ? a.name : v.acc ? v.an : METHODS[v.method], app: a ? a.app : v.app });
    if (another) { setV({ ...blank(), date: v.date, method: v.method, acc: v.acc }); amount.current.focus(); } else close();
  };
  return <Modal card={card} title={init.id ? "Edit expense" : "Add expense"} close={close}>
    <div data-box className="space-y-3" onKeyDown={onEnter}>
      {!init.id && <div className="flex flex-wrap gap-2">{chips.map((c) => <button type="button" key={c.id} className={ghost} onClick={() => { const ok = accounts.some((a) => a.id === c.acc); setV({ ...v, title: c.title, amt: c.amt, cat: c.cat, pol: c.pol || "", ...(ok && { method: c.method, acc: c.acc }) }); }}>{c.title} {inr(c.amt)}</button>)}</div>}
      <label className="block text-sm">Amount (₹)<input ref={amount} required type="number" inputMode="decimal" step="0.01" min="0.01" className={input + " text-2xl font-bold"} value={v.amt} onChange={set("amt")} /></label>
      <label className="block text-sm">Title / Merchant<input required pattern=".*\S.*" className={input} placeholder="Swiggy, Uber, Petrol, Rent" value={v.title} onChange={set("title")} /></label>
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="block text-sm">Date & time<input required type="datetime-local" className={input} value={v.date} onChange={set("date")} /></label>
        <label className="block text-sm">Category<select className={input} value={cat.name} onChange={(e) => setV({ ...v, cat: e.target.value, pol: "" })}>{cats.map((c) => <option key={c.name} value={c.name}>{c.icon} {c.name}</option>)}</select></label>
      </div>
      <div className="flex gap-2 items-end">
        <label className="block text-sm flex-1">Polarity<select className={input} value={v.pol || ""} onChange={set("pol")}><option value="">From category ({cat.pos ? "Positive" : "Negative"})</option><option value="pos">Positive (+₹)</option><option value="neg">Negative (-₹)</option></select></label>
        <button type="button" className={ghost} onClick={manage}>Manage categories</button>
      </div>
      <div className="grid grid-cols-3 gap-2">{Object.entries(METHODS).map(([k, l]) => <button type="button" key={k} aria-pressed={v.method === k} className={v.method === k ? primary : ghost + " justify-center"} onClick={() => setV({ ...v, method: k, acc: accounts.find((a) => a.type === k)?.id || "" })}>{l}</button>)}</div>
      {options.length || init.id ? <label className="block text-sm">Account / App<select className={input} value={v.acc} onChange={set("acc")}><option value="">Choose one</option>{options.map((a) => <option key={a.id} value={a.id}>{a.name}{a.app ? ` (${a.app})` : ` •••• ${a.last4}`}</option>)}{init.method === v.method && init.acc && !options.some((a) => a.id === init.acc) && <option value={init.acc}>{init.an} (deleted)</option>}</select></label>
        : <p className="text-sm">No {METHODS[v.method]} added yet. You can still save this expense. <button type="button" className="text-indigo-500 underline" onClick={goAccounts}>Add one</button></p>}
      <label className="block text-sm">Notes (optional)<input className={input} value={v.notes} onChange={set("notes")} /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.ex} onChange={(e) => setV({ ...v, ex: e.target.checked })} />Exclude from Monthly Summary / Reimbursable</label>
      {err && <p role="alert" className="text-sm text-rose-500">{err}</p>}
      <div className="flex justify-end gap-2">
        {!init.id && <button type="button" className={ghost} onClick={(e) => submit(e, true)}>Save & Add Another</button>}
        <button type="button" data-save className={primary} onClick={(e) => submit(e, false)}>Save Expense</button>
      </div>
    </div>
  </Modal>;
}

function LimitEdit({ limit, save, input, ghost }) {
  const [v, setV] = useState(null);
  const done = () => { if (+v > 0) { save(+v); setV(null); } };
  if (v === null) return <button className={ghost} onClick={() => setV(limit)}>Daily Spending Limit (₹): {inr(limit)}<Pencil size={14} /></button>;
  return <div className="flex gap-2"><input autoFocus aria-label="Daily Spending Limit" type="number" min="1" className={input} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === "Enter" && done()} /><button className={ghost} onClick={done}>Save</button></div>;
}

function CatManager({ cats, save, close, input, ghost, primary, card }) {
  const [rows, setRows] = useState(() => cats.map((c) => ({ ...c, old: c.name })));
  const [err, setErr] = useState("");
  const [del, setDel] = useState(null);
  const set = (i, k, val) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: val } : r)));
  const done = () => {
    const clean = rows.map((r) => ({ ...r, name: r.name.trim() }));
    if (clean.some((r) => !r.name) || new Set(clean.map((r) => r.name.toLowerCase())).size < clean.length) return setErr("Each category needs a unique name.");
    save(clean);
  };
  return <Modal card={card} title="Manage categories" close={close}>
    <div className="space-y-2">
      {rows.map((r, i) => <div key={i} className="flex flex-wrap gap-2 items-center">
        <input aria-label="Color" type="color" value={r.color} onChange={(e) => set(i, "color", e.target.value)} className="h-8 w-8" />
        <input aria-label="Icon" maxLength={4} className={input} style={{ width: 56 }} value={r.icon} onChange={(e) => set(i, "icon", e.target.value)} />
        <input aria-label="Category name" disabled={r.old === "Other"} className={input + " flex-1"} style={{ minWidth: 120 }} value={r.name} onChange={(e) => set(i, "name", e.target.value)} />
        <button className={ghost + (r.pos ? " text-emerald-500" : " text-rose-500")} onClick={() => set(i, "pos", !r.pos)}>{r.pos ? "Positive" : "Negative"}</button>
        {r.old !== "Other" && <button aria-label={`Delete ${r.name}`} className="text-rose-500 text-xs" onClick={() => { if (del === i) { setRows(rows.filter((_, j) => j !== i)); setDel(null); } else setDel(i); }}>{del === i ? "Confirm" : <Trash2 size={15} />}</button>}
      </div>)}
      <p className="text-xs text-slate-500">Entries in a deleted category move to Other and keep their polarity.</p>
      {err && <p role="alert" className="text-sm text-rose-500">{err}</p>}
      <div className="flex justify-between"><button className={ghost} onClick={() => setRows([...rows, { name: "", icon: "🏷️", color: "#6366f1", pos: false }])}><Plus size={15} />Add category</button><button className={primary} onClick={done}>Save categories</button></div>
    </div>
  </Modal>;
}

function CardTile({ b, used, card, input, ghost, pill, payBtn, Meter, edit, del, override }) {
  const { c, st } = b;
  const [v, setV] = useState(null);
  const end = Math.max(b.next, b.nextDue, b.today);
  const at = (d) => Math.max(0, Math.min(100, ((d - st.date) / (end - st.date || 1)) * 100)) + "%";
  const marks = [["Last bill", st.date, "bg-slate-400"], ["Today", b.today, "bg-indigo-500"], ["Next bill", b.next, "bg-amber-500"], ["Due", b.nextDue, "bg-red-500"]].sort((x, y) => x[1] - y[1]);
  return <div className={card + " space-y-3"}>
    <div className="rounded-xl p-4 text-white bg-gradient-to-br from-slate-800 to-indigo-800 space-y-4">
      <div className="flex justify-between gap-2"><div><p className="font-semibold">{c.name}</p><p className="text-sm opacity-75">{c.issuer}</p></div><div>{pill(b)}</div></div>
      <div className="flex justify-between items-end"><p className="text-lg tracking-widest">•••• {c.last4}</p><div className="flex gap-3"><button aria-label="Edit card" onClick={edit}><Pencil size={15} /></button><button aria-label="Delete card" onClick={del}><Trash2 size={15} /></button></div></div>
    </div>
    <div>
      <div className="relative h-2 rounded bg-slate-500 bg-opacity-20"><div className="h-2 rounded bg-indigo-500 bg-opacity-50" style={{ width: at(b.today) }} />{marks.map(([l, d, col]) => <span key={l} title={`${l}: ${fmt(d)}`} className={`absolute h-4 w-1 rounded ${col}`} style={{ left: at(d), top: -4 }} />)}</div>
      <div className="grid grid-cols-4 gap-1 mt-2 text-xs text-center">{marks.map(([l, d, col]) => <p key={l}><span className={`inline-block h-2 w-2 rounded-full mr-1 ${col}`} />{l}<br /><span className="text-slate-500">{d.getDate()}/{d.getMonth() + 1}</span></p>)}</div>
    </div>
    <p className="text-xs text-slate-500">Next statement {fmt(b.next)}: generates in {b.genIn} days. Payment due {fmt(b.nextDue)}{b.owed ? "" : " (next cycle)"}.</p>
    <div><p className="text-sm">Limit {inr(c.limit)}</p><Meter u={used} l={c.limit} /></div>
    <div className="grid grid-cols-2 gap-3 text-sm">
      <div><p className="text-slate-500">Unbilled spend</p><p className="font-bold text-lg">{inr(b.unbilled)}</p></div>
      <div><p className="text-slate-500">Statement due</p><p className="font-bold text-lg">{inr(st.amt)}</p></div>
    </div>
    <p className="text-xs text-slate-500">{st.paidAt ? `Paid on ${new Date(st.paidAt).toLocaleString("en-IN")}` : "Status: Unpaid"}</p>
    {v === null ? <div className="flex flex-wrap gap-2">{payBtn(b)}<button className={ghost} onClick={() => setV(st.amt)}>Override amount</button>{c.ov?.[st.key] != null && <button className={ghost} onClick={() => override(st.key, null)}>Use calculated {inr(st.auto)}</button>}</div>
      : <div className="flex gap-2"><input aria-label="Statement amount" type="number" min="0" className={input} value={v} onChange={(e) => setV(e.target.value)} /><button className={ghost} onClick={() => { if (v !== "" && +v >= 0) { override(st.key, +v); setV(null); } }}>Save</button></div>}
  </div>;
}
