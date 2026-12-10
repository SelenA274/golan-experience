// V3 — booking form, no visitor account (D4, BR-11, AC-08).
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useI18n } from '../../i18n.jsx';
import { api } from '../../api.js';
import { ErrorBox, Field } from '../../components.jsx';

const GROUP_TYPES = ['family', 'friends', 'couple', 'school', 'organized', 'other'];

export default function BookingForm() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const date = params.get('date');
  const start = params.get('start');
  const navigate = useNavigate();
  const { t, farmName, fmtDate } = useI18n();
  const [farm, setFarm] = useState(null);
  const [slot, setSlot] = useState(null);
  const [form, setForm] = useState({ name: '', phone: '', people: 2, groupType: 'family', notes: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/api/farms/${id}`).then(setFarm).catch((e) => setError(e.code));
    api(`/api/farms/${id}/slots?date=${date}`).then((d) => setSlot(d.slots.find((s) => s.start === start) ?? null)).catch((e) => setError(e.code));
  }, [id, date, start]);

  const upd = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const booking = await api('/api/bookings', { method: 'POST', body: { ...form, people: Number(form.people), farmId: Number(id), date, start } });
      navigate('/booking-done', { state: { booking } });
    } catch (err) {
      setError(err.code);
      setBusy(false);
    }
  };

  if (!farm) return <><ErrorBox code={error} /><p className="muted">{t('loading')}</p></>;

  return (
    <div className="narrow">
      <Link to={`/farms/${id}?date=${date}`} className="back">{t('back')}</Link>
      <form className="card form" onSubmit={submit} noValidate>
        <h1>{t('booking_title')}</h1>
        <div className="summary-box">
          <strong>{farmName(farm)}</strong>
          <span>{fmtDate(date)} · <b dir="ltr">{start}{slot ? `–${slot.end}` : ''}</b></span>
          {slot && slot.state === 'available' && <span className="muted">{t('slot_left', { n: slot.left })}</span>}
        </div>

        <Field label={t('your_name')}>
          <input value={form.name} onChange={upd('name')} autoComplete="name" required />
        </Field>
        <Field label={t('your_phone')} hint={t('phone_hint')}>
          <input value={form.phone} onChange={upd('phone')} inputMode="tel" autoComplete="tel" dir="ltr" required />
        </Field>
        <div className="row-2">
          <Field label={t('people')} hint={slot ? t('max_people', { n: slot.left }) : null}>
            <input type="number" min="1" max={slot?.left ?? 500} value={form.people} onChange={upd('people')} required />
          </Field>
          <Field label={t('group_type')}>
            <select value={form.groupType} onChange={upd('groupType')}>
              {GROUP_TYPES.map((g) => <option key={g} value={g}>{t(`gt_${g}`)}</option>)}
            </select>
          </Field>
        </div>
        <Field label={t('notes')}>
          <textarea rows="2" value={form.notes} onChange={upd('notes')} placeholder={t('notes_hint')} maxLength={500} />
        </Field>

        <p className="muted small">⏱ {t('auto_note')}</p>
        <p className="muted small">💳 {t('pay_at_farm')}</p>
        <ErrorBox code={error} />
        <button className="btn btn-primary btn-block" disabled={busy}>{t('submit_booking')}</button>
      </form>
    </div>
  );
}
