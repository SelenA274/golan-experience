// V1 — farm list with filters and a map toggle (AC-01, AC-02, AC-04).
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useI18n } from '../../i18n.jsx';
import { api, todayYmd, addDaysYmd } from '../../api.js';
import { CherryBadge, Freshness, ErrorBox } from '../../components.jsx';
import FarmMap from './FarmMap.jsx';

export default function FarmList() {
  const { t, village, farmName, farmDesc, fmtDate } = useI18n();
  const [params, setParams] = useSearchParams();
  const date = params.get('date') ?? '';
  const vill = params.get('village') ?? '';
  const cherry = params.get('cherry') ?? '';
  const view = params.get('view') ?? 'list';
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const set = (key, value) => {
    const next = new URLSearchParams(params);
    if (value === '' && key !== 'date') next.delete(key); else next.set(key, value);
    setParams(next, { replace: true });
  };

  useEffect(() => {
    const q = new URLSearchParams();
    if (date) q.set('date', date);
    if (vill) q.set('village', vill);
    if (cherry) q.set('cherry', cherry);
    setData(null);
    api(`/api/farms?${q}`).then(setData).catch((e) => setError(e.code));
  }, [date, vill, cherry]);

  const dates = Array.from({ length: 15 }, (_, i) => addDaysYmd(todayYmd(), i));

  return (
    <>
      <section className="hero">
        <h1>{t('hero_title')}</h1>
        <p>{t('hero_sub')}</p>
      </section>

      <section className="filters card">
        <label className="field">
          <span className="field-label">{t('filter_date')}</span>
          <select value={date} onChange={(e) => set('date', e.target.value)}>
            <option value="">{t('filter_any_date')}</option>
            {dates.map((d) => <option key={d} value={d}>{fmtDate(d)}</option>)}
          </select>
        </label>
        <label className="field">
          <span className="field-label">{t('filter_village')}</span>
          <select value={vill} onChange={(e) => set('village', e.target.value)}>
            <option value="">{t('filter_all')}</option>
            {(data?.villages ?? []).map((v) => <option key={v} value={v}>{village(v)}</option>)}
          </select>
        </label>
        <label className="field">
          <span className="field-label">{t('filter_cherry')}</span>
          <select value={cherry} onChange={(e) => set('cherry', e.target.value)}>
            <option value="">{t('filter_all')}</option>
            {['available', 'limited', 'finished'].map((c) => <option key={c} value={c}>{t(`cherry_${c}`)}</option>)}
          </select>
        </label>
        <div className="segmented" role="tablist">
          <button className={view === 'list' ? 'active' : ''} onClick={() => set('view', 'list')}>☰ {t('view_list')}</button>
          <button className={view === 'map' ? 'active' : ''} onClick={() => set('view', 'map')}>🗺 {t('view_map')}</button>
        </div>
      </section>

      <ErrorBox code={error} />
      {!data && !error && <p className="muted">{t('loading')}</p>}
      {data && data.farms.length === 0 && <div className="empty card">{t('no_farms')}</div>}

      {data && view === 'map' && data.farms.length > 0 && <FarmMap farms={data.farms} />}

      {data && view === 'list' && (
        <div className="grid">
          {data.farms.map((f) => (
            <Link key={f.id} to={`/farms/${f.id}${date ? `?date=${date}` : ''}`} className="farm-card card">
              <div className="farm-cover" style={{ background: `linear-gradient(135deg, ${f.color}, #2f6b4f)` }}>
                <span className="farm-cover-mark">🍒</span>
                <CherryBadge status={f.cherry_status} isOpen={f.is_open} />
              </div>
              <div className="farm-body">
                <h3>{farmName(f)}</h3>
                <div className="muted">📍 {village(f.village)}</div>
                <p className="farm-desc">{farmDesc(f)}</p>
                <div className="price-row">
                  <span>{t('per_kg', { n: f.price_per_kg })}</span>
                  <span>{f.entry_fee > 0 ? t('entry', { n: f.entry_fee }) : t('entry_free')}</span>
                </div>
                {date && f.freeSlots !== undefined && (
                  <div className="slots-hint">✅ {t('free_slots', { n: f.freeSlots })} · {t('free_places', { n: f.freePlaces })}</div>
                )}
                <Freshness updatedAt={f.updated_at} stale={f.stale} compact />
              </div>
            </Link>
          ))}
        </div>
      )}
      <p className="disclaimer">ℹ️ {t('disclaimer')}</p>
    </>
  );
}
