// F4 — open days, hours, slot length, capacity and auto-accept places (D2, D8, BR-03, BR-16).
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../../i18n.jsx';
import { api } from '../../api.js';
import { ErrorBox, Field } from '../../components.jsx';

const toMin = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const toHHMM = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export default function Schedule() {
  const { t } = useI18n();
  const [s, setS] = useState(null);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => { api('/api/my/farm').then((f) => setS(f.schedule)).catch((e) => setError(e.code)); }, []);

  const preview = useMemo(() => {
    if (!s || !/^\d\d:\d\d$/.test(s.open_time) || !/^\d\d:\d\d$/.test(s.close_time) || !(Number(s.slot_minutes) >= 30)) return [];
    const out = [];
    for (let m = toMin(s.open_time); m + Number(s.slot_minutes) <= toMin(s.close_time) && out.length < 30; m += Number(s.slot_minutes)) {
      out.push(`${toHHMM(m)}–${toHHMM(m + Number(s.slot_minutes))}`);
    }
    return out;
  }, [s]);

  if (!s) return <><ErrorBox code={error} /><p className="muted">{t('loading')}</p></>;
  const set = (k, v) => { setS({ ...s, [k]: v }); setSaved(false); };
  const toggleDay = (d) => set('open_days', s.open_days.includes(d) ? s.open_days.filter((x) => x !== d) : [...s.open_days, d]);

  const save = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      await api('/api/my/schedule', { method: 'PUT', body: { ...s, slot_minutes: Number(s.slot_minutes), capacity: Number(s.capacity), auto_accept: Number(s.auto_accept) } });
      setSaved(true);
    } catch (err) { setError(err.code); }
  };

  return (
    <div className="narrow wide">
      <Link to="/farmer" className="back">{t('back')}</Link>
      <form className="card form" onSubmit={save}>
        <h1>{t('sched_title')}</h1>
        <Field label={t('sched_days')}>
          <div className="day-toggle">
            {t('days').map((name, d) => (
              <button type="button" key={d} className={s.open_days.includes(d) ? 'active' : ''} onClick={() => toggleDay(d)}>{name}</button>
            ))}
          </div>
        </Field>
        <div className="row-3">
          <Field label={t('open_time')}><input type="time" value={s.open_time} onChange={(e) => set('open_time', e.target.value)} /></Field>
          <Field label={t('close_time')}><input type="time" value={s.close_time} onChange={(e) => set('close_time', e.target.value)} /></Field>
          <Field label={t('slot_minutes')}>
            <select value={s.slot_minutes} onChange={(e) => set('slot_minutes', Number(e.target.value))}>
              {[30, 60, 90, 120, 180, 240].map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </Field>
        </div>
        <div className="row-2">
          <Field label={t('capacity')}><input type="number" min="1" max="500" value={s.capacity} onChange={(e) => set('capacity', e.target.value)} /></Field>
          <Field label={t('auto_accept')}><input type="number" min="0" max={s.capacity} value={s.auto_accept} onChange={(e) => set('auto_accept', e.target.value)} disabled={!s.auto_enabled} /></Field>
        </div>
        <label className="check"><input type="checkbox" checked={s.auto_enabled} onChange={(e) => set('auto_enabled', e.target.checked)} /> {t('auto_enabled')}</label>
        <p className="muted small">{t('auto_explain')}</p>
        <div>
          <span className="field-label">{t('slots_preview')}</span>
          <div className="chips">{preview.map((p) => <span key={p} className="chip" dir="ltr">{p}</span>)}</div>
        </div>
        <ErrorBox code={error} />
        {saved && <div className="alert alert-ok">{t('saved')}</div>}
        <button className="btn btn-primary btn-block">{t('save')}</button>
      </form>
    </div>
  );
}
