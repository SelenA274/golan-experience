// Small shared UI pieces used by visitor, farmer and admin screens.
import { useI18n } from './i18n.jsx';

export function CherryBadge({ status, isOpen = true }) {
  const { t } = useI18n();
  if (!isOpen) return <span className="badge badge-muted">{t('closed_now')}</span>;
  const cls = { available: 'badge-green', limited: 'badge-amber', finished: 'badge-muted' }[status];
  return <span className={`badge ${cls}`}>🍒 {t(`cherry_${status}`)}</span>;
}

/** "Last updated" — highlighted when older than 48 h (BR-12, D17). */
export function Freshness({ updatedAt, stale, compact = false }) {
  const { t, ago } = useI18n();
  return (
    <span className={`fresh ${stale ? 'fresh-stale' : ''}`} title={stale ? t('stale_hint') : undefined}>
      {stale ? '⚠️' : '🕒'} {t('updated_ago', { t: ago(updatedAt) })}
      {stale && !compact && <small> — {t('stale_hint')}</small>}
    </span>
  );
}

export function StatusBadge({ status }) {
  const { t } = useI18n();
  const cls = {
    pending: 'badge-amber', confirmed: 'badge-green', attended: 'badge-green',
    rejected: 'badge-red', expired: 'badge-muted', cancelled_visitor: 'badge-muted',
    cancelled_farmer: 'badge-red', no_show: 'badge-red',
  }[status];
  return <span className={`badge ${cls}`}>{t(`st_${status}`)}</span>;
}

export function ErrorBox({ code }) {
  const { err } = useI18n();
  if (!code) return null;
  return <div className="alert alert-error" role="alert">{err(code)}</div>;
}

export function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <small className="field-hint">{hint}</small>}
    </label>
  );
}

export function Stat({ label, value, sub, tone }) {
  return (
    <div className={`stat ${tone ? `stat-${tone}` : ''}`}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

export const pct = (x) => (x === null || x === undefined ? '—' : `${Math.round(x * 100)}%`);
