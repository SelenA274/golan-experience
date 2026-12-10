// F5 — accept / reject / cancel / attended / no-show (AC-11, AC-12, AC-15, BR-08, BR-15).
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../../i18n.jsx';
import { api, waLink } from '../../api.js';
import { ErrorBox, StatusBadge } from '../../components.jsx';

const EXPIRY_MS = 24 * 3600 * 1000;

export default function Bookings() {
  const { t, fmtDate } = useI18n();
  const [rows, setRows] = useState(null);
  const [tab, setTab] = useState('pending');
  const [error, setError] = useState(null);

  const load = () => api('/api/my/bookings').then(setRows).catch((e) => setError(e.code));
  useEffect(() => { load(); }, []);

  const act = async (b, action) => {
    let message = '';
    if (action === 'reject' || action === 'cancel') {
      const m = window.prompt(t('message_prompt'));
      if (m === null) return; // farmer closed the prompt
      message = m;
    }
    setError(null);
    try { await api(`/api/my/bookings/${b.id}/${action}`, { method: 'POST', body: { message } }); } catch (e) { setError(e.code); }
    load();
  };

  if (!rows) return <><ErrorBox code={error} /><p className="muted">{t('loading')}</p></>;

  const groups = {
    pending: rows.filter((b) => b.status === 'pending'),
    upcoming: rows.filter((b) => b.status === 'confirmed' && !b.slotEnded),
    attendance: rows.filter((b) => b.status === 'confirmed' && b.slotEnded),
    history: rows.filter((b) => !['pending', 'confirmed'].includes(b.status)).reverse(),
  };
  const list = groups[tab];

  return (
    <div>
      <Link to="/farmer" className="back">{t('back')}</Link>
      <h1>{t('go_bookings')}</h1>
      <div className="segmented tabs">
        <button className={tab === 'pending' ? 'active' : ''} onClick={() => setTab('pending')}>{t('tab_pending', { n: groups.pending.length })}</button>
        <button className={tab === 'upcoming' ? 'active' : ''} onClick={() => setTab('upcoming')}>{t('tab_upcoming')}</button>
        <button className={tab === 'attendance' ? 'active' : ''} onClick={() => setTab('attendance')}>{t('tab_attendance', { n: groups.attendance.length })}</button>
        <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>{t('tab_history')}</button>
      </div>
      <ErrorBox code={error} />
      {list.length === 0 && <div className="empty card">{t('nothing_here')}</div>}

      <div className="booking-list">
        {list.map((b) => (
          <div key={b.id} className="card booking-row">
            <div className="booking-main">
              <div className="booking-when">
                <strong>{fmtDate(b.date)}</strong>
                <span dir="ltr">{b.start_time}–{b.end_time}</span>
              </div>
              <div>
                <strong>{b.name}</strong> · {t('people_n', { n: b.people })} · {t(`gt_${b.group_type}`)}
                {b.auto && <span className="badge badge-muted mini">{t('auto_badge')}</span>}
                <div className="muted small">
                  <span dir="ltr">{b.code}</span> · <span dir="ltr">{b.phone}</span>
                  {b.status === 'pending' && <> · ⏳ {t('expires_in', { n: Math.max(1, Math.ceil((+new Date(b.created_at) + EXPIRY_MS - Date.now()) / 3600000)) })}</>}
                </div>
                {b.notes && <div className="small">📝 {b.notes}</div>}
                {b.farmer_message && <div className="small muted">💬 {b.farmer_message}</div>}
              </div>
            </div>
            <div className="booking-actions">
              <StatusBadge status={b.status} />
              {b.status === 'pending' && <>
                <button className="btn btn-small btn-primary" onClick={() => act(b, 'accept')}>{t('accept')}</button>
                <button className="btn btn-small btn-ghost" onClick={() => act(b, 'reject')}>{t('reject')}</button>
              </>}
              {b.status === 'confirmed' && !b.slotEnded && <button className="btn btn-small btn-ghost" onClick={() => act(b, 'cancel')}>{t('cancel')}</button>}
              {b.status === 'confirmed' && b.slotEnded && <>
                <button className="btn btn-small btn-primary" onClick={() => act(b, 'attended')}>{t('mark_attended')}</button>
                <button className="btn btn-small btn-danger" onClick={() => act(b, 'no_show')}>{t('mark_no_show')}</button>
              </>}
              <a className="btn btn-small btn-ghost" href={waLink(b.phone)} target="_blank" rel="noreferrer">💬</a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
