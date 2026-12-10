// F1 — login for farmers and admin (AC-16).
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useI18n } from '../../i18n.jsx';
import { api } from '../../api.js';
import { useAuth } from '../../App.jsx';
import { ErrorBox, Field } from '../../components.jsx';

export default function Login() {
  const { t } = useI18n();
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await api('/api/auth/login', { method: 'POST', body: { email, password } });
      signIn(res);
      navigate(res.user.role === 'admin' ? '/admin' : '/farmer');
    } catch (err) { setError(err.code); }
  };

  return (
    <div className="narrow">
      <form className="card form" onSubmit={submit}>
        <h1>{t('login_title')}</h1>
        <Field label={t('email')}><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" autoComplete="username" required /></Field>
        <Field label={t('password')}><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" autoComplete="current-password" required /></Field>
        <ErrorBox code={error} />
        <button className="btn btn-primary btn-block">{t('login')}</button>
        <Link to="/farmer/register" className="center-link">{t('no_account')}</Link>
      </form>
    </div>
  );
}
