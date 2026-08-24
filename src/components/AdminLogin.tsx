import { useState, type FormEvent } from 'react';
import { LockKeyhole } from 'lucide-react';
import { useAdminAuth } from '../auth/AuthContext';
import { GMARKET_LOGO } from '../lib/assets';

export default function AdminLogin() {
  const { login } = useAdminAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email.trim(), password);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Não foi possível iniciar sessão.';
      // TypeError "Failed to fetch" = API inacessível (backend offline, URL errada, CORS, rede).
      if (/failed to fetch|networkerror|load failed|fetch/i.test(message)) {
        setError('Não foi possível contactar o servidor. Confirme que o backend está a correr e que VITE_API_BASE_URL está correcto.');
      } else {
        setError(message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="gm-login-page" style={styles.page}>
      <form className="gm-login-card" style={styles.card} onSubmit={submit}>
        <img src={GMARKET_LOGO} alt="GMarket Marketplace" style={styles.logo} />
        <div style={styles.icon}><LockKeyhole size={24} /></div>
        <div>
          <h1 style={styles.title}>Painel administrativo</h1>
          <p style={styles.subtitle}>Entre com a sua conta de administrador.</p>
        </div>
        <label style={styles.label}>
          E-mail
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            style={styles.input}
          />
        </label>
        <label style={styles.label}>
          Palavra-passe
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            style={styles.input}
          />
        </label>
        {error ? <div role="alert" style={styles.error}>{error}</div> : null}
        <button type="submit" disabled={submitting} style={styles.button}>
          {submitting ? 'A entrar…' : 'Entrar'}
        </button>
      </form>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: { minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 },
  card: {
    width: '100%', maxWidth: 420, background: '#fff', borderRadius: 22, padding: 32,
    display: 'flex', flexDirection: 'column', gap: 18, boxShadow: '0 24px 60px rgba(15,23,42,.14)',
  },
  logo: { width: 130, alignSelf: 'center', borderRadius: 12 },
  icon: {
    width: 48, height: 48, borderRadius: 14, background: '#e0f2fe', color: '#0369a1',
    display: 'grid', placeItems: 'center', alignSelf: 'center',
  },
  title: { fontSize: 26, color: '#0f172a', textAlign: 'center' },
  subtitle: { color: '#64748b', fontSize: 14, textAlign: 'center', marginTop: 6 },
  label: { display: 'flex', flexDirection: 'column', gap: 7, fontWeight: 700, fontSize: 13, color: '#334155' },
  input: { border: '1px solid #cbd5e1', borderRadius: 11, padding: '12px 13px', fontSize: 15, outlineColor: '#0284c7' },
  error: { padding: 11, borderRadius: 10, background: '#fef2f2', color: '#b91c1c', fontSize: 13 },
  button: {
    border: 0, borderRadius: 12, padding: 13, background: 'linear-gradient(135deg,#0369a1,#0c4a6e)',
    color: '#fff', fontWeight: 800, fontSize: 14, cursor: 'pointer',
  },
};
