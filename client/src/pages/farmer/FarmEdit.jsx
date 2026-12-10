// F3 — farmer edits own farm profile; saving refreshes "last updated" (J4, BR-12).
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../../i18n.jsx';
import { api } from '../../api.js';
import { ErrorBox, Freshness } from '../../components.jsx';
import FarmFields from './FarmFields.jsx';

export default function FarmEdit() {
  const { t } = useI18n();
  const [farm, setFarm] = useState(null);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);

  const load = () => api('/api/my/farm').then(setFarm).catch((e) => setError(e.code));
  useEffect(() => { load(); }, []);

  const save = async (e) => {
    e.preventDefault();
    setError(null); setSaved(false);
    try {
      await api('/api/my/farm', { method: 'PUT', body: farm });
      setSaved(true);
      load();
    } catch (err) { setError(err.code); }
  };

  if (!farm) return <><ErrorBox code={error} /><p className="muted">{t('loading')}</p></>;
  return (
    <div className="narrow wide">
      <Link to="/farmer" className="back">{t('back')}</Link>
      <form className="card form" onSubmit={save}>
        <h1>{t('go_farm')}</h1>
        <Freshness updatedAt={farm.updated_at} stale={farm.stale} />
        <FarmFields farm={farm} onChange={(f) => { setFarm(f); setSaved(false); }} showStatus />
        <ErrorBox code={error} />
        {saved && <div className="alert alert-ok">{t('saved')}</div>}
        <button className="btn btn-primary btn-block">{t('save')}</button>
      </form>
    </div>
  );
}
