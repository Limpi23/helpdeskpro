import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Loader2, MonitorSmartphone, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useRemoteSession } from './RemoteSessionProvider';
import { cx } from './parts';

export interface RemoteConnectButtonProps {
  ticketId: string;
  disabled?: boolean;
  className?: string;
}

/** For operators/admins: requests a remote session for the ticket and opens the viewer on accept. */
export function RemoteConnectButton({ ticketId, disabled, className }: RemoteConnectButtonProps) {
  const { user } = useAuth();
  const { requestSession, cancelRequest, outgoing, connected } = useRemoteSession();
  const navigate = useNavigate();
  const [localBusy, setLocalBusy] = useState(false);

  if (!user || (user.role !== 'operador' && user.role !== 'admin')) return null;

  const mine = outgoing?.ticketId === ticketId;
  const waiting = mine || localBusy;
  const otherPending = !!outgoing && !mine;

  const onClick = async () => {
    setLocalBusy(true);
    const outcome = await requestSession(ticketId);
    setLocalBusy(false);
    switch (outcome.status) {
      case 'accepted':
        toast.success('Acceso remoto aceptado', {
          description: outcome.allowControl ? 'Con control de mouse y teclado' : 'Modo solo lectura',
        });
        navigate(`/remote/${outcome.sessionId}`);
        break;
      case 'rejected':
        toast.error('El usuario rechazó la solicitud de acceso remoto');
        break;
      case 'timeout':
        toast.warning('La solicitud expiró sin respuesta', { description: 'El usuario no respondió en 60 segundos.' });
        break;
      case 'ended':
        toast.info('La solicitud se cerró antes de ser aceptada');
        break;
      case 'error':
        toast.error('No se pudo solicitar el acceso remoto', { description: outcome.error });
        break;
      case 'cancelled':
        break;
    }
  };

  return (
    <div className={cx('inline-flex items-center gap-1.5', className)}>
      <button
        type="button"
        onClick={() => void onClick()}
        disabled={disabled || waiting || otherPending || !connected}
        title={!connected ? 'Sin conexión con el servidor en tiempo real' : undefined}
        aria-busy={waiting}
        className={cx(
          'relative inline-flex h-9 items-center gap-2 overflow-hidden rounded-xl px-3.5 text-sm font-semibold transition-all',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
          waiting
            ? 'cursor-default border border-accent/40 bg-accent/10 text-accent'
            : 'bg-accent text-accent-fg shadow-glow hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none',
        )}
      >
        <AnimatePresence mode="wait" initial={false}>
          {waiting ? (
            <motion.span
              key="wait"
              className="inline-flex items-center gap-2"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
            >
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              {outgoing?.status === 'waiting' ? 'Esperando aprobación…' : 'Solicitando…'}
            </motion.span>
          ) : (
            <motion.span
              key="idle"
              className="inline-flex items-center gap-2"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
            >
              <MonitorSmartphone className="h-4 w-4" aria-hidden />
              Conectar remotamente
            </motion.span>
          )}
        </AnimatePresence>
        {waiting && (
          <span className="pointer-events-none absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-accent/10 to-transparent" />
        )}
      </button>
      {mine && (
        <button
          type="button"
          onClick={() => void cancelRequest()}
          aria-label="Cancelar solicitud"
          title="Cancelar solicitud"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface-2 text-fg-muted transition-colors hover:border-danger/40 hover:text-danger"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export default RemoteConnectButton;
