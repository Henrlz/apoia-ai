import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../lib/auth';

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <>
      <header className="topbar">
        <div className="container topbar-inner">
          <Link to="/" className="brand">
            <span className="brand-mark" aria-hidden="true">♥</span> Apoia Aí
          </Link>
          <nav className="nav">
            <NavLink to="/" end>
              Campanhas
            </NavLink>
            {user && <NavLink to="/historico">Minhas doações</NavLink>}
            {user ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  logout();
                  navigate('/');
                }}
              >
                Sair
              </button>
            ) : (
              <NavLink to="/entrar">Entrar</NavLink>
            )}
          </nav>
        </div>
      </header>
      <main className="container main">
        <Outlet />
      </main>
      <footer className="footer">
        <div className="container">
          Projeto de demonstração. Pagamentos processados no ambiente de testes (staging) do gateway Juntos Se Faz.
          Nenhum valor real é cobrado.
        </div>
      </footer>
    </>
  );
}
