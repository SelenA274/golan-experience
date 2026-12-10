// Farm profile fields, shared by Register (F1) and Edit farm (F3).
import { useI18n, VILLAGE_KEYS } from '../../i18n.jsx';
import { Field } from '../../components.jsx';

export default function FarmFields({ farm, onChange, showStatus = false }) {
  const { t, village } = useI18n();
  const upd = (k) => (e) => onChange({ ...farm, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  return (
    <>
      <div className="row-2">
        <Field label={t('farm_name_ar')}><input value={farm.name_ar} onChange={upd('name_ar')} required /></Field>
        <Field label={t('farm_name_he')}><input value={farm.name_he} onChange={upd('name_he')} /></Field>
      </div>
      <div className="row-2">
        <Field label={t('village')}>
          <select value={farm.village} onChange={upd('village')} required>
            <option value="" disabled>—</option>
            {VILLAGE_KEYS.map((v) => <option key={v} value={v}>{village(v)}</option>)}
          </select>
        </Field>
        <Field label={t('farm_phone')}><input value={farm.phone} onChange={upd('phone')} dir="ltr" inputMode="tel" required /></Field>
      </div>
      <div className="row-2">
        <Field label={t('price_per_kg')}><input type="number" min="0" step="1" value={farm.price_per_kg} onChange={upd('price_per_kg')} /></Field>
        <Field label={t('entry_fee')}><input type="number" min="0" step="1" value={farm.entry_fee} onChange={upd('entry_fee')} /></Field>
      </div>
      {showStatus && (
        <div className="row-2">
          <Field label={t('filter_cherry')}>
            <div className="segmented">
              {['available', 'limited', 'finished'].map((c) => (
                <button type="button" key={c} className={farm.cherry_status === c ? 'active' : ''} onClick={() => onChange({ ...farm, cherry_status: c })}>
                  {t(`cherry_${c}`)}
                </button>
              ))}
            </div>
          </Field>
          <label className="check">
            <input type="checkbox" checked={!!farm.is_open} onChange={upd('is_open')} /> {t('farm_open')}
          </label>
        </div>
      )}
      <Field label={t('description_ar')}><textarea rows="2" value={farm.description_ar} onChange={upd('description_ar')} /></Field>
      <Field label={t('description_he')}><textarea rows="2" value={farm.description_he} onChange={upd('description_he')} /></Field>
      <div className="row-2">
        <Field label={t('lat')}><input value={farm.lat ?? ''} onChange={upd('lat')} dir="ltr" inputMode="decimal" /></Field>
        <Field label={t('lng')}><input value={farm.lng ?? ''} onChange={upd('lng')} dir="ltr" inputMode="decimal" /></Field>
      </div>
    </>
  );
}

export const EMPTY_FARM = { name_ar: '', name_he: '', village: '', phone: '', price_per_kg: 30, entry_fee: 10, description_ar: '', description_he: '', lat: '', lng: '', cherry_status: 'available', is_open: true };
