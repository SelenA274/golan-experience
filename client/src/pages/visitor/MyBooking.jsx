// V5 — look up a booking by code + phone, see status / farmer message, cancel (AC-10, AC-13, D11).
import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useI18n } from '../../i18n.jsx';
import { api, waLink } from '../../api.js';
import { ErrorBox, Field, StatusBadge } from '../../components.jsx';

export default function MyBooking() {
  const { state } = useLocation();
  const { t, farmName, fmtDate } = useI18n();
  const [code, setCode] = useState(state?.code ?? '');
  const [phone, setPhone] = useState('');
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const find = async (e) => {
    e.preventDefault();
    setError(null); setNotice(null); setBooking(null);
    try { setBooking(await api('/api/bookings/lookup', { method: 'POST', body: { code, phone } })); } catch (err) { setError(err.code); }
  };

  const cancel = async () => {
    if (!window.confirm(t('confirm_cancel'))) return;
    setError(null);
    try {
      setBooking(await api('/api/bookings/cancel', { method: 'POST', body: { code, phone } }));
      setNotice(t('cancelled_ok'));
    } catch (err) { setError(err.code); }
  };

  const slotStarted = booking && new Date(`${booking.date}T${booking.start}:00`) <= new Date();
  const canCancel = booking && ['pending', 'confirmed'].includes(booking.status) && !slotStarted;

  return (
    <div className="narrow">
      <form className="card form" onSubmit={find}>
        <h1>{t('my_booking_title')}</h1>
        <p className="muted">{t('my_booking_sub')}</p>
        <div className="row-2">
          <Field label={t('booking_code')}>
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="GE-1234" dir="ltr" required />
          </Field>
          <Field label={t('your_phone')}>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="050-1234567" inputMode="tel" dir="ltr" required />
          </Field>
        </div>
        <button className="btn btn-primary">{t('find')}</button>
      </form>

      <ErrorBox code={error} />
      {notice && <div className="alert alert-ok">{notice}</div>}

      {booking && (
        <div className="card">
          <div className="booking-head">
            <h2 dir="ltr">{booking.code}</h2>
            <StatusBadge status={booking.status} />
          </div>
          <dl className="facts">
            <dt>🍒</dt><dd>{farmName(booking.farm)}</dd>
            <dt>{t('when')}</dt><dd>{fmtDate(booking.date)} · <b dir="ltr">{booking.start}–{booking.end}</b></dd>
            <dt>{t('people')}</dt><dd>{booking.people} · {t(`gt_${booking.groupType}`)}</dd>
            {booking.notes && <><dt>{t('notes')}</dt><dd>{booking.notes}</dd></>}
          </dl>
          {booking.farmerMessage && <div className="alert alert-info"><b>{t('farmer_message')}:</b> {booking.farmerMessage}</div>}
          <div className="actions">
            <a className="btn btn-ghost" href={waLink(booking.farm.phone)} target="_blank" rel="noreferrer">💬 {t('contact_whatsapp')}</a>
            {canCancel && <button className="btn btn-danger" onClick={cancel}>{t('cancel_booking')}</button>}
          </div>
        </div>
      )}
    </div>
  );
}
