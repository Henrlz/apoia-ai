import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { Alert, Field } from '../components/ui';
import { ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';

type Mode = 'login' | 'register';

function validate(mode: Mode, values: { name: string; email: string; password: string }) {
  const errors: Record<string, string> = {};
  if (mode === 'register' && values.name.trim().length < 2) errors.name = 'Informe seu nome';
  if (!/^\S+@\S+\.\S+$/.test(values.email.trim())) errors.email = 'Informe um e-mail válido';
  if (mode === 'register') {
    if (values.password.length < 8) errors.password = 'A senha precisa ter pelo menos 8 caracteres';
    else if (!/[A-Za-z]/.test(values.password) || !/\d/.test(values.password))
      errors.password = 'Use letras e números na senha';
  } else if (!values.password) {
    errors.password = 'Informe a senha';
  }
  return errors;
}

export function AuthPage({ mode }: { mode: Mode }) {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from ?? '/';

  const [values, setValues] = useState({ name: '', email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to={redirectTo} replace />;

  const isRegister = mode === 'register';

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const errors = validate(mode, values);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      if (isRegister) await register(values.name.trim(), values.email.trim(), values.password);
      else await login(values.email.trim(), values.password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setError('Algo deu errado. Tente novamente.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const update = (field: keyof typeof values) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [field]: e.target.value }));

  return (
    <div className="auth-wrap">
      <form className="card form" onSubmit={handleSubmit} noValidate>
        <h1>{isRegister ? 'Criar conta' : 'Entrar'}</h1>
        <p className="muted">
          {isRegister ? 'Crie sua conta para doar e acompanhar suas doações.' : 'Entre para doar e ver seu histórico.'}
        </p>

        {error && <Alert>{error}</Alert>}

        {isRegister && (
          <Field label="Nome" htmlFor="name" error={fieldErrors.name}>
            <input id="name" autoComplete="name" value={values.name} onChange={update('name')} maxLength={80} />
          </Field>
        )}
        <Field label="E-mail" htmlFor="email" error={fieldErrors.email}>
          <input id="email" type="email" autoComplete="email" value={values.email} onChange={update('email')} maxLength={120} />
        </Field>
        <Field
          label="Senha"
          htmlFor="password"
          error={fieldErrors.password}
          hint={isRegister ? 'Mínimo de 8 caracteres, com letras e números.' : undefined}
        >
          <input
            id="password"
            type="password"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            value={values.password}
            onChange={update('password')}
            maxLength={72}
          />
        </Field>

        <button className="btn btn-primary btn-block" disabled={submitting}>
          {submitting ? 'Aguarde…' : isRegister ? 'Criar conta' : 'Entrar'}
        </button>

        <p className="muted small center">
          {isRegister ? (
            <>
              Já tem conta? <Link to="/entrar" state={location.state}>Entrar</Link>
            </>
          ) : (
            <>
              Ainda não tem conta? <Link to="/cadastro" state={location.state}>Criar conta</Link>
            </>
          )}
        </p>
      </form>
    </div>
  );
}
