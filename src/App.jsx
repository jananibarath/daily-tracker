import React, { useEffect, useMemo, useRef, useState } from "react";

/**
 * Health Habit Calendar – single-file React app
 * - Month calendar + daily checklist
 * - Per-month configurable exercise list (names can change each month)
 * - Daily inputs: weight, blood sugar, steps (10,000 default goal)
 * - LocalStorage persistence + export/import
 *
 * Notes:
 * - Uses Tailwind CSS utility classes for styling.
 * - No external UI libs required; should run in a bare React+Tailwind environment.
 */

// ------------------------------
// Storage helpers
// ------------------------------
const STORAGE_PREFIX = "hhc_v1_";
const KEY_LOGS = STORAGE_PREFIX + "logs"; // { [YYYY-MM-DD]: DayLog }
const KEY_MONTHS = STORAGE_PREFIX + "months"; // { [YYYY-MM]: { exercises: string[] } }
const KEY_SETTINGS = STORAGE_PREFIX + "settings"; // { goalSteps: number, weightUnit: string, glucoseUnit: string }

// Types (JSDoc for editor help)
/** @typedef {{ exercisesCompleted?: Record<string, boolean>, weight?: number|null, glucose?: number|null, steps?: number|null, notes?: string }} DayLog */
/** @typedef {{ exercises: string[] }} MonthConfig */
/** @typedef {{ goalSteps: number, weightUnit: 'kg'|'lb', glucoseUnit: 'mg/dL'|'mmol/L' }} Settings */

const defaultSettings /** @type {Settings} */ = {
  goalSteps: 10000,
  weightUnit: "kg",
  glucoseUnit: "mg/dL",
};

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function saveJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

// ------------------------------
// Date utilities
// ------------------------------
function toDateKey(d /** @type {Date} */) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function toMonthKey(d /** @type {Date} */) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}
function startOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
function endOfMonth(d) { return new Date(d.getFullYear(), d.getMonth() + 1, 0); }
function addMonths(d, n) { return new Date(d.getFullYear(), d.getMonth() + n, 1); }
function isSameDay(a, b) { return a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate(); }

// Monday as first day of week (common in India)
function getWeekdayIndexMonFirst(d) {
  // JS: 0=Sun..6=Sat. Convert to 0=Mon..6=Sun
  return (d.getDay() + 6) % 7;
}

function buildMonthGrid(current /** @type {Date} */) {
  const first = startOfMonth(current);
  const last = endOfMonth(current);
  const leading = getWeekdayIndexMonFirst(first); // number of days from prev month

  const days = [];
  // prev month tail
  for (let i = leading; i > 0; i--) {
    const d = new Date(first);
    d.setDate(first.getDate() - i);
    days.push({ date: d, inMonth: false });
  }
  // current month days
  for (let i = 1; i <= last.getDate(); i++) {
    const d = new Date(current.getFullYear(), current.getMonth(), i);
    days.push({ date: d, inMonth: true });
  }
  // next month head to fill to 42 cells (6 weeks)
  while (days.length % 7 !== 0 || days.length < 42) {
    const d = new Date(last);
    d.setDate(d.getDate() + (days.length - (leading + last.getDate()) + 1));
    days.push({ date: d, inMonth: false });
  }
  return days;
}

// ------------------------------
// Main App
// ------------------------------
export default function HealthHabitCalendarApp() {
  const today = useMemo(() => new Date(), []);

  const [currentMonth, setCurrentMonth] = useState(() => startOfMonth(today));
  const [selectedDate, setSelectedDate] = useState(() => today);

  const [logs, setLogs] = useState(() => /** @type {Record<string, DayLog>} */(loadJSON(KEY_LOGS, {})));
  const [months, setMonths] = useState(() => /** @type {Record<string, MonthConfig>} */(loadJSON(KEY_MONTHS, {})));
  const [settings, setSettings] = useState(() => /** @type {Settings} */(loadJSON(KEY_SETTINGS, defaultSettings)));

  const [showExerciseMgr, setShowExerciseMgr] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [importError, setImportError] = useState("");

  // Persist
  useEffect(() => { saveJSON(KEY_LOGS, logs); }, [logs]);
  useEffect(() => { saveJSON(KEY_MONTHS, months); }, [months]);
  useEffect(() => { saveJSON(KEY_SETTINGS, settings); }, [settings]);

  const monthKey = toMonthKey(currentMonth);
  const selectedMonthKey = toMonthKey(selectedDate);
  const dayKey = toDateKey(selectedDate);

  const monthCfg = months[monthKey] || { exercises: [] };
  const selectedMonthCfg = months[selectedMonthKey] || { exercises: [] };
  const dayLog = logs[dayKey] || {};

  // Derived calendar grid
  const days = useMemo(() => buildMonthGrid(currentMonth), [currentMonth]);

  // ------------------------------
  // Handlers for day log updates
  // ------------------------------
  function updateDayLog(patch /** @type {Partial<DayLog>} */) {
    setLogs(prev => ({ ...prev, [dayKey]: { ...prev[dayKey], ...patch } }));
  }
  function toggleExercise(name /** @type {string} */) {
    const current = logs[dayKey]?.exercisesCompleted || {};
    const updated = { ...current, [name]: !current[name] };
    updateDayLog({ exercisesCompleted: updated });
  }
  function markAllExercises(done /** @type {boolean} */) {
    const updated = Object.fromEntries(selectedMonthCfg.exercises.map(n => [n, !!done]));
    updateDayLog({ exercisesCompleted: updated });
  }
  function clearDay() {
    setLogs(prev => {
      const p = { ...prev };
      delete p[dayKey];
      return p;
    });
  }

  // ------------------------------
  // Exercise Manager (per-month)
  // ------------------------------
  function saveExercisesForMonth(exercises /** @type {string[]} */) {
    const unique = Array.from(new Set(exercises.map(s => s.trim()).filter(Boolean)));
    setMonths(prev => ({ ...prev, [monthKey]: { exercises: unique } }));
  }
  function copyPrevMonthExercises() {
    const prevMonth = addMonths(currentMonth, -1);
    const prevCfg = months[toMonthKey(prevMonth)];
    if (prevCfg?.exercises?.length) {
      setMonths(prev => ({ ...prev, [monthKey]: { exercises: [...prevCfg.exercises] } }));
    }
  }

  // ------------------------------
  // Export / Import
  // ------------------------------
  function exportAll() {
    const payload = { logs, months, settings, exportedAt: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `health-habits-export-${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function importAll(file) {
    setImportError("");
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || "{}"));
        if (!data) throw new Error("Empty file");
        if (data.logs) setLogs(data.logs);
        if (data.months) setMonths(data.months);
        if (data.settings) setSettings({ ...defaultSettings, ...data.settings });
      } catch (e) {
        setImportError("Invalid file format");
      }
    };
    reader.readAsText(file);
  }

  // ------------------------------
  // Calendar cell progress helpers
  // ------------------------------
  function getProgressForDate(d /** @type {Date} */) {
    const dk = toDateKey(d);
    const mk = toMonthKey(d);
    const cfg = months[mk] || { exercises: [] };
    const log = logs[dk] || {};
    const total = cfg.exercises.length;
    const done = total ? cfg.exercises.filter(n => log.exercisesCompleted?.[n]).length : 0;
    const stepsMet = (log.steps || 0) >= settings.goalSteps;
    return { total, done, stepsMet };
  }

  // ------------------------------
  // UI
  // ------------------------------
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="max-w-6xl mx-auto p-4 sm:p-6">
        {/* Header */}
        <header className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <button
              className="px-3 py-2 rounded-xl bg-white shadow hover:shadow-md border border-slate-200"
              onClick={() => { 
                const nm = addMonths(currentMonth, -1); 
                setCurrentMonth(nm); 
                // if selected date not in the new month, move selection to first of new month
                if (toMonthKey(selectedDate) !== toMonthKey(nm)) setSelectedDate(startOfMonth(nm));
              }}
              aria-label="Previous month"
            >
              ←
            </button>
            <div className="text-xl sm:text-2xl font-semibold">
              {currentMonth.toLocaleString(undefined, { month: 'long', year: 'numeric' })}
            </div>
            <button
              className="px-3 py-2 rounded-xl bg-white shadow hover:shadow-md border border-slate-200"
              onClick={() => { 
                const nm = addMonths(currentMonth, 1); 
                setCurrentMonth(nm); 
                if (toMonthKey(selectedDate) !== toMonthKey(nm)) setSelectedDate(startOfMonth(nm));
              }}
              aria-label="Next month"
            >
              →
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button className="px-3 py-2 rounded-xl bg-white shadow hover:shadow-md border border-slate-200" onClick={() => setShowExerciseMgr(true)}>Manage exercises</button>
            <button className="px-3 py-2 rounded-xl bg-white shadow hover:shadow-md border border-slate-200" onClick={() => setShowSettings(true)}>Settings</button>
            <button className="px-3 py-2 rounded-xl bg-white shadow hover:shadow-md border border-slate-200" onClick={exportAll}>Export</button>
            <label className="px-3 py-2 rounded-xl bg-white shadow hover:shadow-md border border-slate-200 cursor-pointer">Import
              <input type="file" accept="application/json" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) importAll(f); e.currentTarget.value=''; }} />
            </label>
          </div>
        </header>

        {/* Legend */}
        <div className="flex items-center gap-4 text-sm mb-4">
          <div className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded-full bg-emerald-500"></span> All exercises done</div>
          <div className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded-full bg-amber-500"></span> Some done</div>
          <div className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded-full bg-slate-300"></span> None</div>
          <div className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded-full border-2 border-slate-400"></span> 10k steps met</div>
        </div>

        {/* Main layout: calendar grid + day panel */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Calendar */}
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl shadow-sm p-3 sm:p-4">
            <div className="grid grid-cols-7 text-center text-xs sm:text-sm font-medium text-slate-500 mb-2">
              {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d => <div key={d} className="py-1">{d}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {days.map(({ date, inMonth }, idx) => {
                const { total, done, stepsMet } = getProgressForDate(date);
                const isToday = isSameDay(date, today);
                const isSelected = isSameDay(date, selectedDate);
                const completion = total === 0 ? 0 : (done / total);
                const bg = total === 0 ? "bg-slate-50" : completion === 1 ? "bg-emerald-50" : completion > 0 ? "bg-amber-50" : "bg-white";

                return (
                  <button
                    key={idx}
                    className={`relative aspect-square rounded-xl border ${inMonth ? 'border-slate-200' : 'border-transparent opacity-50'} ${bg} hover:shadow-sm hover:ring-1 hover:ring-slate-300 p-2 text-left`}
                    onClick={() => setSelectedDate(date)}
                    aria-label={`Select ${date.toDateString()}`}
                  >
                    <div className="flex items-start justify-between">
                      <div className={`text-sm sm:text-base font-semibold ${inMonth ? '' : 'opacity-50'}`}>{date.getDate()}</div>
                      {isToday && <span className="text-[10px] px-1 py-0.5 rounded bg-sky-100 border border-sky-200">Today</span>}
                    </div>
                    {/* Progress dot */}
                    <div className="absolute bottom-2 left-2 flex items-center gap-1">
                      <span className={`inline-block w-2.5 h-2.5 rounded-full ${total===0 ? 'bg-slate-300' : completion===1 ? 'bg-emerald-500' : completion>0 ? 'bg-amber-500' : 'bg-slate-300'}`}></span>
                      {total>0 && <span className="text-[10px] text-slate-500">{done}/{total}</span>}
                    </div>
                    {/* Steps ring indicator */}
                    {stepsMet && <span className="absolute bottom-2 right-2 w-3.5 h-3.5 rounded-full border-2 border-slate-400" title="10k steps met"/>}

                    {/* Selected overlay */}
                    {isSelected && <span className="absolute inset-0 ring-2 ring-sky-400 rounded-xl pointer-events-none"></span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Day panel */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4">
            <div className="flex items-start justify-between gap-2 mb-2">
              <div>
                <div className="text-sm text-slate-500">Selected day</div>
                <div className="text-lg font-semibold">{selectedDate.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' })}</div>
              </div>
              <div className="flex gap-2">
                <button className="px-2 py-1 rounded-lg bg-slate-100 border hover:bg-slate-200" onClick={() => setSelectedDate(today)}>Jump to today</button>
                <button className="px-2 py-1 rounded-lg bg-red-50 border border-red-200 text-red-700 hover:bg-red-100" onClick={clearDay}>Clear</button>
              </div>
            </div>

            {/* Exercises checklist (from this date's month config) */}
            <section className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold">Exercises for {selectedDate.toLocaleString(undefined, { month: 'long', year: 'numeric' })}</h3>
                <div className="flex gap-2">
                  <button className="px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100" onClick={() => markAllExercises(true)}>Mark all</button>
                  <button className="px-2 py-1 rounded-lg bg-slate-50 border hover:bg-slate-100" onClick={() => markAllExercises(false)}>Unmark all</button>
                </div>
              </div>
              {selectedMonthCfg.exercises.length === 0 ? (
                <div className="text-sm text-slate-500">
                  No exercises set for this month. <button className="underline" onClick={() => { setCurrentMonth(startOfMonth(selectedDate)); setShowExerciseMgr(true); }}>Add now</button>.
                </div>
              ) : (
                <ul className="space-y-2">
                  {selectedMonthCfg.exercises.map(name => {
                    const checked = !!dayLog.exercisesCompleted?.[name];
                    return (
                      <li key={name} className="flex items-center gap-2">
                        <input id={`ex-${name}`} type="checkbox" className="w-4 h-4" checked={checked} onChange={() => toggleExercise(name)} />
                        <label htmlFor={`ex-${name}`} className={`select-none ${checked ? 'line-through text-slate-500' : ''}`}>{name}</label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Measurements */}
            <section className="mb-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-sm text-slate-600">Weight ({settings.weightUnit})</label>
                <input type="number" step="0.1" value={dayLog.weight ?? ''} onChange={e => updateDayLog({ weight: e.target.value === '' ? null : Number(e.target.value) })} className="w-full mt-1 px-3 py-2 border rounded-xl focus:outline-none focus:ring focus:ring-sky-200" placeholder={`e.g., 62.5`} />
              </div>
              <div>
                <label className="text-sm text-slate-600">Blood sugar ({settings.glucoseUnit})</label>
                <input type="number" step="1" value={dayLog.glucose ?? ''} onChange={e => updateDayLog({ glucose: e.target.value === '' ? null : Number(e.target.value) })} className="w-full mt-1 px-3 py-2 border rounded-xl focus:outline-none focus:ring focus:ring-sky-200" placeholder={`e.g., 95`} />
              </div>
              <div>
                <label className="text-sm text-slate-600">Steps (goal {settings.goalSteps.toLocaleString()})</label>
                <input type="number" step="100" value={dayLog.steps ?? ''} onChange={e => updateDayLog({ steps: e.target.value === '' ? null : Number(e.target.value) })} className="w-full mt-1 px-3 py-2 border rounded-xl focus:outline-none focus:ring focus:ring-sky-200" placeholder={`e.g., 10000`} />
              </div>
            </section>

            {/* Notes */}
            <section className="mb-2">
              <label className="text-sm text-slate-600">Notes (optional)</label>
              <textarea value={dayLog.notes ?? ''} onChange={e => updateDayLog({ notes: e.target.value })} rows={3} className="w-full mt-1 px-3 py-2 border rounded-xl focus:outline-none focus:ring focus:ring-sky-200" placeholder="Anything special today…" />
            </section>
          </div>
        </div>

        {/* Exercise Manager Modal */}
        {showExerciseMgr && (
          <ExerciseManager
            key={monthKey}
            monthKey={monthKey}
            currentMonth={currentMonth}
            initial={monthCfg.exercises}
            onClose={() => setShowExerciseMgr(false)}
            onSave={saveExercisesForMonth}
            onCopyPrev={copyPrevMonthExercises}
          />
        )}

        {/* Settings Modal */}
        {showSettings && (
          <SettingsModal
            settings={settings}
            onClose={() => setShowSettings(false)}
            onSave={setSettings}
          />)
        }

        {importError && (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-red-50 border border-red-200 text-red-800 px-4 py-2 rounded-xl shadow">{importError}</div>
        )}
      </div>
    </div>
  );
}

// ------------------------------
// Exercise Manager Component
// ------------------------------
function ExerciseManager({ monthKey, currentMonth, initial, onClose, onSave, onCopyPrev }) {
  const [list, setList] = useState(() => initial || []);
  const [newItem, setNewItem] = useState("");

  function addItem() {
    const v = newItem.trim();
    if (!v) return;
    if (list.includes(v)) { setNewItem(""); return; }
    setList(prev => [...prev, v]);
    setNewItem("");
  }
  function removeItem(name) {
    setList(prev => prev.filter(x => x !== name));
  }
  function moveItem(name, dir) {
    setList(prev => {
      const idx = prev.indexOf(name);
      if (idx < 0) return prev;
      const n = [...prev];
      const newIdx = Math.max(0, Math.min(prev.length - 1, idx + dir));
      n.splice(idx, 1);
      n.splice(newIdx, 0, name);
      return n;
    });
  }

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center p-4 z-50">
      <div className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-lg p-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <div className="text-sm text-slate-500">Exercises for</div>
            <div className="text-lg font-semibold">{currentMonth.toLocaleString(undefined, { month: 'long', year: 'numeric' })}</div>
            <div className="text-xs text-slate-500">({monthKey})</div>
          </div>
          <button className="px-3 py-1 rounded-lg bg-slate-100 border hover:bg-slate-200" onClick={onClose}>Close</button>
        </div>

        <div className="flex gap-2 mb-3">
          <input value={newItem} onChange={e => setNewItem(e.target.value)} onKeyDown={e => { if (e.key==='Enter') addItem(); }} placeholder="Add exercise name (e.g., Push-ups)" className="flex-1 px-3 py-2 border rounded-xl focus:outline-none focus:ring focus:ring-sky-200" />
          <button className="px-3 py-2 rounded-xl bg-sky-600 text-white hover:bg-sky-700" onClick={addItem}>Add</button>
        </div>

        {list.length === 0 ? (
          <div className="text-sm text-slate-500 mb-3">No exercises yet. Add a few above, or <button className="underline" onClick={onCopyPrev}>copy last month's list</button>.</div>
        ) : (
          <ul className="divide-y divide-slate-100 border border-slate-100 rounded-xl mb-3">
            {list.map(name => (
              <li key={name} className="flex items-center justify-between gap-2 p-3">
                <div className="font-medium">{name}</div>
                <div className="flex items-center gap-2">
                  <button className="px-2 py-1 rounded-lg bg-slate-100 border" title="Move up" onClick={() => moveItem(name, -1)}>↑</button>
                  <button className="px-2 py-1 rounded-lg bg-slate-100 border" title="Move down" onClick={() => moveItem(name, 1)}>↓</button>
                  <button className="px-2 py-1 rounded-lg bg-red-50 border border-red-200 text-red-700" onClick={() => removeItem(name)}>Remove</button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-center justify-end gap-2">
          <button className="px-3 py-2 rounded-xl bg-slate-100 border hover:bg-slate-200" onClick={onCopyPrev}>Copy last month</button>
          <button className="px-3 py-2 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => { onSave(list); onClose(); }}>Save</button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------
// Settings Modal
// ------------------------------
function SettingsModal({ settings, onClose, onSave }) {
  const [local, setLocal] = useState({ ...settings });
  const fileRef = useRef(null);

  function update(field, value) {
    setLocal(prev => ({ ...prev, [field]: value }));
  }

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center p-4 z-50">
      <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-lg p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="text-lg font-semibold">Settings</div>
          <button className="px-3 py-1 rounded-lg bg-slate-100 border hover:bg-slate-200" onClick={onClose}>Close</button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-sm text-slate-600">Step goal</label>
            <input type="number" step={500} value={local.goalSteps} onChange={e => update('goalSteps', Number(e.target.value || 0))} className="w-full mt-1 px-3 py-2 border rounded-xl focus:outline-none focus:ring focus:ring-sky-200" />
          </div>
          <div>
            <label className="text-sm text-slate-600">Weight unit</label>
            <select value={local.weightUnit} onChange={e => update('weightUnit', e.target.value)} className="w-full mt-1 px-3 py-2 border rounded-xl focus:outline-none focus:ring focus:ring-sky-200">
              <option value="kg">kg</option>
              <option value="lb">lb</option>
            </select>
          </div>
          <div>
            <label className="text-sm text-slate-600">Glucose unit</label>
            <select value={local.glucoseUnit} onChange={e => update('glucoseUnit', e.target.value)} className="w-full mt-1 px-3 py-2 border rounded-xl focus:outline-none focus:ring focus:ring-sky-200">
              <option value="mg/dL">mg/dL</option>
              <option value="mmol/L">mmol/L</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 mt-4">
          <button className="px-3 py-2 rounded-xl bg-slate-100 border hover:bg-slate-200" onClick={() => onSave(settings)}>Reset</button>
          <button className="px-3 py-2 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => { onSave(local); onClose(); }}>Save</button>
        </div>
      </div>
    </div>
  );
}
