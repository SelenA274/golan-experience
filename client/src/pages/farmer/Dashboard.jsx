// F2 — farmer dashboard: today, pending, stale reminder, season summary (J3, BR-12, D14).
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../../i18n.jsx';
import { api } from '../../api.js';
import { useAuth } from '../../App.jsx';
import { ErrorBox, Stat, pct } from '../../components.jsx';

export default function Dashboard() {
  const { t, ago, farmName } = useI18n();
  const { user } = useAuth();
  const [sum, setSum] = useState(null);
  const [farm, setFarm] = useState(null);
  const [needMark, setNeedMark] = useState(0);
  const [error, setError] = useState(null);

  const load = () => {
    api('/api/my/summary').then(setSum).catch((e) => setError(e.code));
    api('/api/my/farm').then(setFarm).catch((e) => setError(e.code));
    api('/api/my/bookings').then((rows) => setNeedMark(rows.filter((b) => b.status === 'confirmed' && b.slotEnded).length)).catch(() => {});
  };
  useEffect(load, []);

  const stillCorrect = async () => {
    await api('/api/my/farm/confirm', { method: 'POST' });
    load();
  };

  if (!sum || !farm) return <><ErrorBox code={error} /><p className="muted">{t('loading')}</p></>;
  const pending = sum.byStatus.pending ?? 0;

  return (
    <div>
      <h1>{t('dash_hello', { name: farm ? farmName(farm) : user.name })}</h1>
      {sum.farmStatus === 'pending' && <div className="alert alert-info">⏳ {t('dash_pending_farm')}</div>}
      {sum.farmStatus === 'rejected' && <div className="alert alert-error">{t('dash_rejected_farm')}</div>}

      <div className={`alert ${sum.stale ? 'alert-warn' : 'alert-ok'} reminder`}>
        <span>{sum.stale ? '⚠️ ' + t('stale_reminder', { t: ago(sum.updated_at) }) : '🕒 ' + t('updated_ago', { t: ago(sum.updated_at) })}</span>
        <button className="btn btn-small" onClick={stillCorrect}>{t('still_correct')}</button>
      </div>

      <div className="stats">
        <Stat label={t('pending_requests')} value={pending} tone={pending ? 'amber' : undefined} />
        <Stat label={t('today_bookings')} value={sum.today.bookings} />
        <Stat label={t('today_people')} value={sum.today.people} />
        <Stat label={t('need_attendance')} value={needMark} tone={needMark ? 'amber' : undefined} />
      </div>

      <div className="tiles">
        <Link to="/farmer/bookings" className="tile card">📋 <strong>{t('go_bookings')}</strong>{pending > 0 && <span className="pill">{pending}</span>}</Link>
        <Link to="/farmer/farm" className="tile card">🍒 <strong>{t('go_farm')}</strong></Link>
        <Link to="/farmer/schedule" className="tile card">🕒 <strong>{t('go_schedule')}</strong></Link>
      </div>

      <h2>📈 {t('season_title')}</h2>
      <div className="stats">
        <Stat label={t('season_attended')} value={sum.attendedPeople} />
        <Stat label={t('noshow_rate')} value={pct(sum.noShowRate)} />
        <Stat label={t('kpi_answered')} value={pct(sum.manualAnswered24hRate)} />
        <Stat label={t('potential_commission')} value={`₪${sum.potentialCommission.toLocaleString()}`} sub={t('pilot_free')} />
      </div>
    </div>
  );
}
