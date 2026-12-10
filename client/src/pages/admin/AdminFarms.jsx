// A1 — admin approves or rejects farms before they become public (D15, AC-17).
import { useEffect, useState } from 'react';
import { useI18n } from '../../i18n.jsx';
import { api } from '../../api.js';
import { ErrorBox, Freshness } from '../../components.jsx';

export default function AdminFarms() {
  const { t, farmName, village } = useI18n();
  const [farms, setFarms] = useState(null);
  const [error, setError] = useState(null);
  const load = () => api('/api/admin/farms').then(setFarms).catch((e) => setError(e.code));
  useEffect(() => { load(); }, []);

  const decide = async (id, decision) => {
    try { await api(`/api/admin/farms/${id}/${decision}`, { method: 'POST' }); } catch (e) { setError(e.code); }
    load();
  };

  if (!farms) return <><ErrorBox code={error} /><p className="muted">{t('loading')}</p></>;
  return (
    <div>
      <div className="title-row">
        <h1>{t('admin_farms')}</h1>
      </div>
      <ErrorBox code={error} />
      <div className="booking-list">
        {farms.map((f) => (
          <div key={f.id} className={`card booking-row ${f.status === 'pending' ? 'row-highlight' : ''}`}>
            <div>
              <strong>{farmName(f)}</strong> · 📍 {village(f.village)}
              <div className="muted small">{t('owner')}: {f.owner_name} · <span dir="ltr">{f.owner_email}</span> · <span dir="ltr">{f.phone}</span></div>
              <Freshness updatedAt={f.updated_at} stale={f.stale} compact />
            </div>
            <div className="booking-actions">
              <span className={`badge ${f.status === 'approved' ? 'badge-green' : f.status === 'pending' ? 'badge-amber' : 'badge-red'}`}>{t(`farm_status_${f.status}`)}</span>
              {f.status !== 'approved' && <button className="btn btn-small btn-primary" onClick={() => decide(f.id, 'approve')}>{t('approve')}</button>}
              {f.status !== 'rejected' && <button className="btn btn-small btn-ghost" onClick={() => decide(f.id, 'reject')}>{t('reject')}</button>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
