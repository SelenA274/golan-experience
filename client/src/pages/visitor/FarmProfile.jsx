// V2 — farm profile + day picker + slot picker (AC-03, AC-05, AC-06).
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useI18n } from '../../i18n.jsx';
import { api, todayYmd, addDaysYmd, waLink } from '../../api.js';
import { CherryBadge, Freshness, ErrorBox } from '../../components.jsx';
import FarmMap from './FarmMap.jsx';

export default function FarmProfile() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { t, village, farmName, farmDesc, fmtDate, lang } = useI18n();
  const date = params.get('date') || todayYmd();
  const [farm, setFarm] = useState(null);
  const [day, setDay] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => { api(`/api/farms/${id}`).then(setFarm).catch((e) => setError(e.code)); }, [id]);
  useEffect(() => {
    setDay(null);
    api(`/api/farms/${id}/slots?date=${date}`).then(setDay).catch((e) => setError(e.code));
  }, [id, date]);

  if (error) return <ErrorBox code={error} />;
  if (!farm) return <p className="muted">{t('loading')}</p>;

  const days = Array.from({ length: 15 }, (_, i) => addDaysYmd(todayYmd(), i));
  const s = farm.schedule;
  const dayNames = t('days');

  return (
    <article className="profile">
      <Link to="/" className="back">{t('back')}</Link>
      <header className="profile-head card" style={{ background: `linear-gradient(135deg, ${farm.color}, #2f6b4f)` }}>
        <div>
          <h1>{farmName(farm)}</h1>
          <div>📍 {village(farm.village)}</div>
        </div>
        <CherryBadge status={farm.cherry_status} isOpen={farm.is_open} />
      </header>

      <div className="profile-grid">
        <section className="card">
          <p>{farmDesc(farm)}</p>
          <Freshness updatedAt={farm.updated_at} stale={farm.stale} />
          <dl className="facts">
            <dt>{t('prices')}</dt>
            <dd>{t('per_kg', { n: farm.price_per_kg })} · {farm.entry_fee > 0 ? t('entry', { n: farm.entry_fee }) : t('entry_free')}</dd>
            <dt>{t('hours')}</dt>
            <dd dir="ltr" className="ltr-inline">{s.open_time}–{s.close_time}</dd>
            <dt>{t('open_days')}</dt>
            <dd>{s.open_days.map((d) => dayNames[d]).join('، ')}</dd>
          </dl>
          <a className="btn btn-ghost" href={waLink(farm.phone)} target="_blank" rel="noreferrer">💬 {t('contact_whatsapp')}</a>
          {farm.lat && <div className="mini-map"><FarmMap farms={[farm]} height={200} single /></div>}
        </section>

        <section className="card booking-panel">
          <h2>{t('choose_date')}</h2>
          <div className="day-strip">
            {days.map((d) => {
              const dt = new Date(`${d}T12:00:00`);
              const open = s.open_days.includes(dt.getDay());
              return (
                <button key={d} className={`day ${d === date ? 'active' : ''} ${open ? '' : 'day-closed'}`}
                  onClick={() => setParams({ date: d }, { replace: true })}>
                  <span>{dayNames[dt.getDay()]}</span>
                  <strong>{dt.getDate()}</strong>
                </button>
              );
            })}
          </div>

          <h2>{t('choose_slot')} <small className="muted">· {fmtDate(date)}</small></h2>
          {!day && <p className="muted">{t('loading')}</p>}
          {day?.reason && <div className="alert alert-info">{t(`reason_${day.reason}`)}</div>}
          {day && !day.reason && (
            <>
              <div className="slots">
                {day.slots.map((sl) => (
                  <button key={sl.start} disabled={sl.state !== 'available'}
                    className={`slot slot-${sl.state}`}
                    onClick={() => navigate(`/farms/${farm.id}/book?date=${date}&start=${sl.start}`)}>
                    <strong dir="ltr">{sl.start}–{sl.end}</strong>
                    <span>{sl.state === 'available' ? t('slot_left', { n: sl.left }) : sl.state === 'full' ? t('slot_full') : t('slot_past')}</span>
                  </button>
                ))}
              </div>
              {day.slots.every((sl) => sl.state !== 'available') && <p className="muted">{t('no_slots_today')}</p>}
            </>
          )}
          <p className="muted small">💳 {t('pay_at_farm')}</p>
          <p className="disclaimer" lang={lang}>ℹ️ {t('disclaimer')}</p>
        </section>
      </div>
    </article>
  );
}
