import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import AdminLogin from './components/AdminLogin.tsx'
import { AuthProvider, useAdminAuth } from './auth/AuthContext.tsx'

function AuthenticatedApp() {
  const { user, loading } = useAdminAuth()
  if (loading) return <div className="gm-session-loading">A validar sessão…</div>
  return user ? <App /> : <AdminLogin />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <AuthenticatedApp />
    </AuthProvider>
  </StrictMode>,
)
