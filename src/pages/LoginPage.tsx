import React, { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, CircleExclamationPoint, KeyRound, Mail, MonitorUp, MessageSquareText } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { authService } from '../services/authService';
import { desktopGoogleLogin } from '../services/desktopOAuth';
import { isNative } from '../services/remote/native';
import { Button, EstadoBadge, FieldError, Input, Label, PriorityMeter, StatusDot } from '../components/ui';
import { LogoMark, Wordmark } from '../components/layout/Logo';
import { ThemeToggle } from '../components/layout/ThemeToggle';
import { errorMessage, type Estado, type Prioridad } from '../lib/ticketMeta';

const loginSchema = z.object({
  email: z.string().min(1, 'Escribe tu correo').email('Ese correo no parece válido'),
  password: z.string().min(1, 'Escribe tu contraseña'),
});
type LoginForm = z.infer<typeof loginSchema>;

const GoogleIcon = () => (
  <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" aria-hidden>
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
  </svg>
);

/* ------------------------------------------------------------------ */
/* Brand panel: an illustrative dispatch queue that keeps moving.      */
/* ------------------------------------------------------------------ */

interface DemoTicket {
  code: string;
  titulo: string;
  prioridad: Prioridad;
  steps: Estado[];
}

const DEMO: DemoTicket[] = [
  { code: '#4F2A1', titulo: 'La VPN se desconecta cada 10 minutos', prioridad: 'alta', steps: ['abierto', 'en_progreso', 'resuelto'] },
  { code: '#4F29C', titulo: 'Impresora del 3.er piso sin cola', prioridad: 'media', steps: ['en_progreso', 'resuelto', 'resuelto'] },
  { code: '#4F2B7', titulo: 'No abre el ERP después de actualizar', prioridad: 'critica', steps: ['abierto', 'abierto', 'en_progreso'] },
  { code: '#4F285', titulo: 'Solicitud de licencia de diseño', prioridad: 'baja', steps: ['resuelto', 'cerrado', 'cerrado'] },
];

const DispatchQueue: React.FC = () => {
  const reduce = useReducedMotion();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setTick((v) => (v + 1) % 3), 2600);
    return () => clearInterval(t);
  }, [reduce]);

  return (
    <div className="relative w-full max-w-[460px]" aria-hidden>
      <div className="rounded-2xl border border-border bg-surface/90 p-2 shadow-[0_40px_80px_-32px_rgb(0_0_0/0.65)]">
        <div className="flex items-center justify-between px-3 pb-2 pt-1.5">
          <span className="text-[12px] font-medium text-fg-muted">Bandeja de soporte</span>
          <span className="flex items-center gap-1.5 text-[11.5px] text-fg-subtle">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            En vivo
          </span>
        </div>
        <ul className="flex flex-col gap-1">
          {DEMO.map((t, i) => {
            const estado = t.steps[tick];
            return (
              <motion.li
                key={t.code}
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 + i * 0.07, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                className="flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-2.5"
              >
                <StatusDot estado={estado} />
                <span className="font-mono text-[11.5px] text-fg-subtle">{t.code}</span>
                <span className="min-w-0 flex-1 truncate text-[13px] text-fg">{t.titulo}</span>
                <PriorityMeter prioridad={t.prioridad} />
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={estado}
                    initial={{ opacity: 0, filter: 'blur(4px)' }}
                    animate={{ opacity: 1, filter: 'blur(0px)' }}
                    exit={{ opacity: 0, filter: 'blur(4px)' }}
                    transition={{ duration: 0.25 }}
                    className="hidden w-[104px] justify-end sm:flex"
                  >
                    <EstadoBadge estado={estado} />
                  </motion.span>
                </AnimatePresence>
              </motion.li>
            );
          })}
        </ul>
      </div>

      {/* Chat bubble + remote session chip floating off the board */}
      <motion.div
        initial={reduce ? false : { opacity: 0, x: 16 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.6, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className="absolute -bottom-10 right-6 flex max-w-[260px] items-start gap-2.5 rounded-2xl rounded-br-md border border-border bg-surface px-3.5 py-2.5 shadow-[0_20px_40px_-20px_rgb(0_0_0/0.6)]"
      >
        <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <p className="text-[12.5px] leading-snug text-fg-muted">
          <span className="font-medium text-fg">Operador:</span> Me conecto a tu equipo para revisarlo, ¿te parece?
        </p>
      </motion.div>
      <motion.div
        initial={reduce ? false : { opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.8, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className="absolute -top-5 left-8 flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-[12px] font-medium text-fg shadow-[0_12px_24px_-12px_rgb(0_0_0/0.6)]"
      >
        <MonitorUp className="h-3.5 w-3.5 text-accent" />
        Sesión remota activa
      </motion.div>
    </div>
  );
};

/* ------------------------------------------------------------------ */

const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const [processingOAuth, setProcessingOAuth] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const handled = useRef(false);
  const [waitingBrowser, setWaitingBrowser] = useState(false);
  const browserAbort = useRef<AbortController | null>(null);

  useEffect(() => () => browserAbort.current?.abort(), []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  // Google OAuth callback: ?token=... or ?error=...
  useEffect(() => {
    if (handled.current) return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    const error = params.get('error');
    if (!token && !error) return;
    handled.current = true;
    window.history.replaceState({}, document.title, window.location.pathname);

    if (error) {
      setAuthError('No pudimos completar el acceso con Google. Inténtalo de nuevo.');
      return;
    }
    setProcessingOAuth(true);
    login(token!).catch(() => {
      setAuthError('Tu sesión de Google no se pudo validar. Vuelve a intentarlo.');
      setProcessingOAuth(false);
    });
  }, [login]);

  const handleGoogleLogin = async () => {
    setAuthError(null);
    if (!isNative()) {
      window.location.href = authService.googleLogin();
      return;
    }
    // Desktop: sign in through the system browser (embedded webviews can't use passkeys).
    const controller = new AbortController();
    browserAbort.current = controller;
    setWaitingBrowser(true);
    try {
      const token = await desktopGoogleLogin(controller.signal);
      setWaitingBrowser(false);
      setProcessingOAuth(true);
      await login(token);
    } catch (e) {
      setProcessingOAuth(false);
      setWaitingBrowser(false);
      const reason = e instanceof Error ? e.message : '';
      if (reason === 'cancelled') return;
      setAuthError(
        reason === 'timeout'
          ? 'Se agotó el tiempo de espera. Vuelve a intentarlo.'
          : 'No pudimos completar el acceso con Google. Inténtalo de nuevo.',
      );
    } finally {
      browserAbort.current = null;
    }
  };

  const onSubmit = async ({ email, password }: LoginForm) => {
    setAuthError(null);
    try {
      const data = await authService.adminLogin(email, password);
      await login(data.access_token);
    } catch (error) {
      setAuthError(errorMessage(error, 'Correo o contraseña incorrectos.'));
    }
  };

  return (
    <div className="grid min-h-screen bg-bg lg:grid-cols-[1.1fr_1fr]">
      {/* Brand side */}
      <section className="relative hidden overflow-hidden border-r border-border bg-surface lg:flex lg:flex-col">
        {/* lamp light from the top-left corner, the board's only light source */}
        <div
          className="pointer-events-none absolute -left-40 -top-40 h-[640px] w-[640px] rounded-full opacity-[0.16]"
          style={{ background: 'radial-gradient(closest-side, rgb(var(--accent)), transparent)' }}
          aria-hidden
        />
        <div className="relative flex items-center gap-2.5 px-10 pt-9">
          <LogoMark />
          <Wordmark />
        </div>
        <div className="relative flex flex-1 flex-col justify-center gap-16 px-10 pb-16 xl:px-16">
          <div className="max-w-[520px]">
            <h1 className="text-[44px] font-semibold leading-[1.04] tracking-[-0.035em] text-fg xl:text-[52px]">
              Del reporte a la solución, sin perder el hilo.
            </h1>
            <p className="mt-5 max-w-[440px] text-[16px] leading-relaxed text-fg-muted">
              Tickets, conversación con tu equipo de soporte y control remoto del equipo en una sola mesa de trabajo.
            </p>
          </div>
          <DispatchQueue />
        </div>
        <p className="relative px-10 pb-7 text-[12px] text-fg-subtle xl:px-16">Vista ilustrativa con datos de ejemplo.</p>
      </section>

      {/* Form side */}
      <section className="relative flex flex-col">
        <div className="flex items-center justify-between px-6 pt-6 sm:px-10">
          <div className="flex items-center gap-2.5 lg:invisible">
            <LogoMark />
            <Wordmark />
          </div>
          <ThemeToggle />
        </div>

        <div className="flex flex-1 items-center justify-center px-6 py-10 sm:px-10">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-[380px]"
          >
            {processingOAuth ? (
              <div className="flex flex-col items-center text-center" role="status" aria-live="polite">
                <div className="relative mb-6">
                  <LogoMark className="h-12 w-12 rounded-[13px]" />
                  <span className="absolute -inset-2.5 rounded-2xl border border-accent/40 motion-safe:animate-ping" style={{ animationDuration: '1.6s' }} />
                </div>
                <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-fg">Validando tu cuenta…</h2>
                <p className="mt-1.5 text-[14px] text-fg-muted">Estamos confirmando tu acceso con Google.</p>
              </div>
            ) : waitingBrowser ? (
              <div className="flex flex-col items-center text-center" role="status" aria-live="polite">
                <div className="relative mb-6">
                  <LogoMark className="h-12 w-12 rounded-[13px]" />
                  <span className="absolute -inset-2.5 rounded-2xl border border-accent/40 motion-safe:animate-ping" style={{ animationDuration: '1.6s' }} />
                </div>
                <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-fg">Continúa en tu navegador</h2>
                <p className="mt-1.5 max-w-[300px] text-[14px] text-fg-muted">
                  Abrimos Google en tu navegador. Inicia sesión allí y volverás aquí automáticamente.
                </p>
                <Button variant="ghost" size="sm" className="mt-6" onClick={() => browserAbort.current?.abort()}>
                  Cancelar
                </Button>
              </div>
            ) : (
              <>
                <h2 className="text-[26px] font-semibold tracking-[-0.03em] text-fg">Inicia sesión</h2>
                <p className="mt-1.5 text-[14px] text-fg-muted">Usa tu cuenta de trabajo para entrar a AppDesk.</p>

                <AnimatePresence>
                  {authError && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div role="alert" className="mt-5 flex items-start gap-2.5 rounded-lg bg-danger/10 px-3.5 py-3 text-[13px] text-danger">
                        <CircleExclamationPoint className="mt-px h-4 w-4 shrink-0" />
                        <span>{authError}</span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  className="group mt-7 flex h-11 w-full items-center gap-3 rounded-lg border border-border-strong bg-surface px-4 text-[14px] font-medium text-fg shadow-[0_1px_2px_rgb(0_0_0/0.15)] transition-colors hover:bg-surface-2"
                >
                  <GoogleIcon />
                  <span className="flex-1 text-left">Continuar con Google</span>
                  <ArrowRight className="h-4 w-4 text-fg-subtle transition-transform group-hover:translate-x-0.5" aria-hidden />
                </button>

                <div className="my-6 flex items-center gap-3 text-[12px] text-fg-subtle">
                  <span className="h-px flex-1 bg-border" />
                  o con correo y contraseña
                  <span className="h-px flex-1 bg-border" />
                </div>

                <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
                  <div>
                    <Label htmlFor="email">Correo</Label>
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder="nombre@empresa.com"
                      leftIcon={<Mail />}
                      invalid={!!errors.email}
                      aria-describedby={errors.email ? 'email-error' : undefined}
                      disabled={isSubmitting}
                      {...register('email')}
                    />
                    <FieldError id="email-error">{errors.email?.message}</FieldError>
                  </div>
                  <div>
                    <Label htmlFor="password">Contraseña</Label>
                    <Input
                      id="password"
                      type="password"
                      autoComplete="current-password"
                      placeholder="••••••••"
                      leftIcon={<KeyRound />}
                      invalid={!!errors.password}
                      aria-describedby={errors.password ? 'password-error' : undefined}
                      disabled={isSubmitting}
                      {...register('password')}
                    />
                    <FieldError id="password-error">{errors.password?.message}</FieldError>
                  </div>
                  <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
                    {isSubmitting ? 'Entrando…' : 'Entrar'}
                  </Button>
                </form>
                <p className="mt-4 text-[12.5px] leading-relaxed text-fg-subtle">
                  El acceso con contraseña es solo para cuentas administrativas. El resto del equipo entra con Google.
                </p>
              </>
            )}
          </motion.div>
        </div>
      </section>
    </div>
  );
};

export default LoginPage;
