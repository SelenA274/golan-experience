// A2 — KPI overview computed from the database (AC-20). Values come from SYNTHETIC data.
import { useEffect, useState } from 'react';
import { useI18n } from '../../i18n.jsx';
import { api } from '../../api.js';
import { ErrorBox, Stat, pct } from '../../components.jsx';

const ORDER = ['pending', 'confirmed', 'attended', 'no_show', 'rejected', 'expired', 'cancelled_visitor', 'cancelled_farmer'];
const COLORS = { pending: '#c98a12', confirmed: '#2f6b4f', attended: '#3f8f69', no_show: '#b3261e', rejected: '#8c4a52', expired: '#9a9a9a', cancelled_visitor: '#b9b0a8', cancelled_farmer: '#d0675e' };

export default function AdminKpis() {
  const { t } = useI18n();
  const [k, setK] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { api('/api/admin/kpis').then(setK).catch((e) => setError(e.code)); }, []);
  if (!k) return <><ErrorBox code={error} /><p className="muted">{t('loading')}</p></>;
  const b = k.bookings;
  const max = Math.max(...ORDER.map((s) => b.byStatus[s] ?? 0), 1);

  return (
    <div>
      <div className="title-row">
        <h1>{t('admin_kpis')}</h1>
      </div>
      <div className="alert alert-warn">⚠️ {t('kpi_synthetic')}</div>

      <div className="stats">
        <Stat label={t('kpi_commission')} value={`₪${b.potentialCommission.toLocaleString()}`} sub={t('pilot_free')} tone="cherry" />
        <Stat label={t('kpi_attended_people')} value={b.attendedPeople.toLocaleString()} />
        <Stat label={t('kpi_answered')} value={pct(b.manualAnswered24hRate)} sub={t('target', { t: '≥ 90%' })} tone={b.manualAnswered24hRate >= 0.9 ? 'green' : 'amber'} />
        <Stat label={t('kpi_fresh')} value={pct(k.farms.freshRate)} sub={t('target', { t: '≥ 80%' })} tone={k.farms.freshRate >= 0.8 ? 'green' : 'amber'} />
        <Stat label={t('kpi_noshow')} value={pct(b.noShowRate)} />
        <Stat label={t('kpi_farms')} value={k.farms.approved} sub={t('target', { t: '20+' })} />
        <Stat label={t('kpi_pending_farms')} value={k.farms.pending} />
        <Stat label={t('kpi_bookings')} value={b.total} />
      </div>

      <div className="card">
        <h2>{t('kpi_by_status')}</h2>
        <div className="bars">
          {ORDER.map((s) => (
            <div key={s} className="bar-row">
              <span className="bar-label">{t(`st_${s}`)}</span>
              <span className="bar-track"><span className="bar" style={{ width: `${((b.byStatus[s] ?? 0) / max) * 100}%`, background: COLORS[s] }} /></span>
              <span className="bar-value">{b.byStatus[s] ?? 0}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
