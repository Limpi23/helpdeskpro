import React from 'react';
import { Link } from 'react-router-dom';
import { ChartColumn, Users } from 'lucide-react';
import { Card, EmptyState, buttonVariants } from '../components/ui';
import { PageHeader } from '../components/layout/PageHeader';

const COPY = {
  usuarios: {
    title: 'Usuarios',
    description: 'Gestión de cuentas, roles y accesos.',
    icon: <Users />,
    empty: 'La gestión de usuarios llegará pronto',
    hint: 'Aquí podrás invitar personas, cambiar roles y desactivar cuentas.',
  },
  reportes: {
    title: 'Reportes',
    description: 'Métricas de la operación de soporte.',
    icon: <ChartColumn />,
    empty: 'Los reportes están en camino',
    hint: 'Tiempos de respuesta, volumen por categoría y carga por operador.',
  },
} as const;

const ComingSoonPage: React.FC<{ kind: keyof typeof COPY }> = ({ kind }) => {
  const c = COPY[kind];
  return (
    <div>
      <PageHeader title={c.title} description={c.description} />
      <Card>
        <EmptyState
          icon={c.icon}
          title={c.empty}
          description={c.hint}
          action={<Link to="/dashboard" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>Volver al panel</Link>}
        />
      </Card>
    </div>
  );
};

export default ComingSoonPage;
