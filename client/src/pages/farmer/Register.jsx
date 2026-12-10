// F1 — new farmer registers a farm; it stays hidden until admin approval (J5, AC-17).
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useI18n } from '../../i18n.jsx';
import { api } from '../../api.js';
import { useAuth } from '../../App.jsx';
import { ErrorBox, Field } from '../../components.jsx';
import FarmFields, { EMPTY_FARM } from './FarmFields.jsx';

export default function Register() {
  const { t } = useI18n();
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [acct, setAcct] = useState({ name: '', email: '', password: '' });
  const [farm, setFarm] = useState(EMPTY_FARM);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      signIn(await api('/api/auth/register', { method: 'POST', body: { ...acct, farm } }));
      navigate('/farmer');
    } catch (err) { setError(err.code); }
  };

  return (
    <div className="narrow wide">
      <form className="card form" onSubmit={submit}>
        <h1>{t('register_title')}</h1>
        <div className="alert alert-info">{t('register_note')}</div>
        <Field label={t('your_full_name')}><input value={acct.name} onChange={(e) => setAcct({ ...acct, name: e.target.value })} required /></Field>
        <div className="row-2">
          <Field label={t('email')}><input type="email" dir="ltr" value={acct.email} onChange={(e) => setAcct({ ...acct, email: e.target.value })} required /></Field>
          <Field label={t('password')}><input type="password" dir="ltr" value={acct.password} onChange={(e) => setAcct({ ...acct, password: e.target.value })} required /></Field>
        </div>
        <hr />
        <FarmFields farm={farm} onChange={setFarm} />
        <ErrorBox code={error} />
        <button className="btn btn-primary btn-block">{t('register')}</button>
      </form>
    </div>
  );
}
