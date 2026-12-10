// V4 — confirmation with booking code (AC-09).
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useI18n } from '../../i18n.jsx';
import { waLink } from '../../api.js';
import { StatusBadge } from '../../components.jsx';

export default function BookingDone() {
  const { state } = useLocation();
  const { t, farmName, fmtDate } = useI18n();
  const b = state?.booking;
  if (!b) return <Navigate to="/my-booking" replace />;
  const confirmed = b.status === 'confirmed';

  return (
    <div className="narrow">
      <div className={`card done ${confirmed ? 'done-ok' : 'done-wait'}`}>
        <h1>{confirmed ? t('done_confirmed') : t('done_pending')}</h1>
        {!confirmed && <p>{t('done_pending_sub')}</p>}
        <div className="code-box">
          <span>{t('your_code')}</span>
          <strong dir="ltr">{b.code}</strong>
        </div>
        <dl className="facts">
          <dt>{t('status')}</dt><dd><StatusBadge status={b.status} /></dd>
          <dt>🍒</dt><dd>{farmName(b.farm)}</dd>
          <dt>{t('when')}</dt><dd>{fmtDate(b.date)} · <b dir="ltr">{b.start}–{b.end}</b></dd>
          <dt>{t('people')}</dt><dd>{b.people}</dd>
        </dl>
        <p className="muted small">🔖 {t('keep_code')}</p>
        <p className="muted small">💳 {t('pay_at_farm')}</p>
        <div className="actions">
          <Link className="btn btn-primary" to="/my-booking" state={{ code: b.code }}>{t('go_my_booking')}</Link>
          <a className="btn btn-ghost" href={waLink(b.farm.phone)} target="_blank" rel="noreferrer">💬 {t('contact_whatsapp')}</a>
        </div>
      </div>
    </div>
  );
}
