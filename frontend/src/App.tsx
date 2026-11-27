import { BrowserRouter, Link, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { RequireAuth } from './components/RequireAuth';
import { AuthProvider } from './lib/auth';
import { AuthPage } from './pages/AuthPage';
import { CampaignsPage } from './pages/CampaignsPage';
import { DonatePage } from './pages/DonatePage';
import { HistoryPage } from './pages/HistoryPage';
import { PaymentPage } from './pages/PaymentPage';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<CampaignsPage />} />
            <Route path="entrar" element={<AuthPage mode="login" />} />
            <Route path="cadastro" element={<AuthPage mode="register" />} />
            <Route
              path="campanhas/:id/doar"
              element={
                <RequireAuth>
                  <DonatePage />
                </RequireAuth>
              }
            />
            <Route
              path="pagamentos/:id"
              element={
                <RequireAuth>
                  <PaymentPage />
                </RequireAuth>
              }
            />
            <Route
              path="historico"
              element={
                <RequireAuth>
                  <HistoryPage />
                </RequireAuth>
              }
            />
            <Route
              path="*"
              element={
                <div className="card empty">
                  <h1>Página não encontrada</h1>
                  <Link to="/">Voltar para o início</Link>
                </div>
              }
            />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
