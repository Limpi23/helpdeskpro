import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, Check, Lightbulb } from 'lucide-react';
import { ticketService } from '../services/ticketService';
import { Button, Card, EstadoBadge, FieldError, Input, Label, PriorityMeter, PrioridadBadge, Textarea } from '../components/ui';
import { PageHeader } from '../components/layout/PageHeader';
import { cn } from '../lib/cn';
import { CATEGORIAS, CATEGORIA_META, PRIORIDADES, PRIORIDAD_HINT, PRIORIDAD_LABEL, errorMessage } from '../lib/ticketMeta';

const createTicketSchema = z.object({
  titulo: z
    .string()
    .trim()
    .min(5, 'El título debe tener al menos 5 caracteres')
    .max(100, 'El título no puede exceder 100 caracteres'),
  descripcion: z
    .string()
    .trim()
    .min(10, 'Cuéntanos un poco más: al menos 10 caracteres')
    .max(1000, 'La descripción no puede exceder 1000 caracteres'),
  categoria: z.enum(['tecnico', 'software', 'hardware', 'red', 'otro'], {
    required_error: 'Elige una categoría',
    invalid_type_error: 'Elige una categoría',
  }),
  prioridad: z.enum(['baja', 'media', 'alta', 'critica'], { required_error: 'Elige una prioridad' }),
});

type CreateTicketForm = z.infer<typeof createTicketSchema>;

const Counter: React.FC<{ value: number; max: number }> = ({ value, max }) => (
  <span className={cn('text-[12px] tabular', value > max ? 'text-danger' : value > max * 0.9 ? 'text-warning' : 'text-fg-subtle')}>
    {value}/{max}
  </span>
);

const CreateTicketPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateTicketForm>({
    resolver: zodResolver(createTicketSchema),
    defaultValues: { titulo: '', descripcion: '', categoria: undefined, prioridad: 'media' },
  });

  const [titulo, descripcion, categoria, prioridad] = useWatch({ control, name: ['titulo', 'descripcion', 'categoria', 'prioridad'] });

  const mutation = useMutation({
    mutationFn: ticketService.createTicket,
    onSuccess: (ticket) => {
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      toast.success('Ticket creado', { description: 'El equipo de soporte ya lo tiene en su bandeja.' });
      navigate(ticket?.id ? `/tickets/${ticket.id}` : '/tickets');
    },
    onError: (error) => {
      toast.error('No se pudo crear el ticket', { description: errorMessage(error, 'Inténtalo de nuevo en unos segundos.') });
    },
  });

  const onSubmit = (data: CreateTicketForm) => mutation.mutate(data);
  const cat = categoria ? CATEGORIA_META[categoria] : null;

  return (
    <div>
      <Link to="/tickets" className="mb-4 inline-flex items-center gap-1.5 rounded-md text-[13px] text-fg-muted transition-colors hover:text-fg">
        <ArrowLeft className="h-3.5 w-3.5" /> Tickets
      </Link>
      <PageHeader title="Nuevo ticket" description="Describe qué pasa y el equipo de soporte se pone en marcha." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
          <Card className="space-y-5 p-5 sm:p-6">
            <div>
              <div className="flex items-baseline justify-between">
                <Label htmlFor="titulo">Título</Label>
                <Counter value={titulo?.length ?? 0} max={100} />
              </div>
              <Input
                id="titulo"
                placeholder="Ej. No puedo conectarme a la VPN desde casa"
                invalid={!!errors.titulo}
                aria-describedby={errors.titulo ? 'titulo-error' : undefined}
                autoFocus
                {...register('titulo')}
              />
              <FieldError id="titulo-error">{errors.titulo?.message}</FieldError>
            </div>

            <div>
              <div className="flex items-baseline justify-between">
                <Label htmlFor="descripcion">Descripción</Label>
                <Counter value={descripcion?.length ?? 0} max={1000} />
              </div>
              <Textarea
                id="descripcion"
                rows={6}
                placeholder="¿Qué intentabas hacer? ¿Qué pasó en su lugar? ¿Ves algún mensaje de error?"
                invalid={!!errors.descripcion}
                aria-describedby={errors.descripcion ? 'descripcion-error' : undefined}
                {...register('descripcion')}
              />
              <FieldError id="descripcion-error">{errors.descripcion?.message}</FieldError>
            </div>
          </Card>

          <Card className="p-5 sm:p-6">
            <Controller
              name="categoria"
              control={control}
              render={({ field }) => (
                <fieldset aria-describedby={errors.categoria ? 'categoria-error' : undefined}>
                  <legend className="mb-3 text-[13px] font-medium text-fg">Categoría</legend>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
                    {CATEGORIAS.map((c) => {
                      const meta = CATEGORIA_META[c];
                      const checked = field.value === c;
                      return (
                        <label
                          key={c}
                          className={cn(
                            'relative flex cursor-pointer flex-col gap-2.5 rounded-xl border p-3.5 transition-[border-color,background-color,box-shadow] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent',
                            checked ? 'border-accent bg-accent-soft/[0.08]' : 'border-border bg-surface-2/40 hover:border-border-strong hover:bg-surface-2',
                          )}
                        >
                          <input
                            type="radio"
                            name={field.name}
                            value={c}
                            checked={checked}
                            onChange={() => field.onChange(c)}
                            onBlur={field.onBlur}
                            className="sr-only"
                          />
                          <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg', checked ? 'bg-accent text-accent-fg' : 'bg-surface-3 text-fg-muted')}>
                            <meta.icon className="h-4 w-4" aria-hidden />
                          </span>
                          <span>
                            <span className="block text-[13.5px] font-medium text-fg">{meta.label}</span>
                            <span className="mt-0.5 block text-[12px] leading-snug text-fg-subtle">{meta.hint}</span>
                          </span>
                          {checked && <Check className="absolute right-3 top-3 h-4 w-4 text-accent" aria-hidden />}
                        </label>
                      );
                    })}
                  </div>
                  <FieldError id="categoria-error">{errors.categoria?.message}</FieldError>
                </fieldset>
              )}
            />

            <div className="my-6 h-px bg-border" />

            <Controller
              name="prioridad"
              control={control}
              render={({ field }) => (
                <fieldset>
                  <legend className="mb-3 text-[13px] font-medium text-fg">¿Qué tan urgente es?</legend>
                  <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
                    {PRIORIDADES.map((p) => {
                      const checked = field.value === p;
                      return (
                        <label
                          key={p}
                          className={cn(
                            'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-[border-color,background-color] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent',
                            checked
                              ? p === 'critica'
                                ? 'border-danger bg-danger/[0.07]'
                                : 'border-accent bg-accent-soft/[0.08]'
                              : 'border-border bg-surface-2/40 hover:border-border-strong hover:bg-surface-2',
                          )}
                        >
                          <input type="radio" name={field.name} value={p} checked={checked} onChange={() => field.onChange(p)} onBlur={field.onBlur} className="sr-only" />
                          <PriorityMeter prioridad={p} className="mt-1" />
                          <span>
                            <span className="block text-[13.5px] font-medium text-fg">{PRIORIDAD_LABEL[p]}</span>
                            <span className="mt-0.5 block text-[12px] leading-snug text-fg-subtle">{PRIORIDAD_HINT[p]}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  <FieldError>{errors.prioridad?.message}</FieldError>
                </fieldset>
              )}
            />
          </Card>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => navigate('/tickets')} disabled={mutation.isPending}>
              Cancelar
            </Button>
            <Button type="submit" size="lg" loading={mutation.isPending}>
              {mutation.isPending ? 'Creando ticket…' : 'Crear ticket'}
            </Button>
          </div>
        </form>

        {/* Live preview */}
        <aside className="space-y-4 lg:sticky lg:top-2 lg:self-start">
          <div>
            <p className="mb-2 text-[12px] font-medium text-fg-subtle">Así lo verá el equipo</p>
            <Card className="p-4">
              <div className="flex items-center gap-2">
                <EstadoBadge estado="abierto" />
                {prioridad && <PrioridadBadge prioridad={prioridad} />}
              </div>
              <p className={cn('mt-3 text-[15px] font-semibold leading-snug tracking-[-0.01em]', titulo ? 'text-fg' : 'text-fg-subtle')}>
                {titulo || 'Título del ticket'}
              </p>
              <p className={cn('mt-1.5 line-clamp-4 whitespace-pre-line text-[13px] leading-relaxed', descripcion ? 'text-fg-muted' : 'text-fg-subtle')}>
                {descripcion || 'La descripción aparecerá aquí mientras escribes.'}
              </p>
              <div className="mt-4 flex items-center gap-1.5 border-t border-border pt-3 text-[12px] text-fg-subtle">
                {cat ? (
                  <>
                    <cat.icon className="h-3.5 w-3.5" aria-hidden /> {cat.label}
                  </>
                ) : (
                  'Sin categoría'
                )}
              </div>
            </Card>
          </div>
          <Card className="p-4">
            <p className="flex items-center gap-2 text-[13px] font-medium text-fg">
              <Lightbulb className="h-4 w-4 text-accent" aria-hidden /> Para resolverlo más rápido
            </p>
            <ul className="mt-2.5 space-y-2 text-[12.5px] leading-relaxed text-fg-muted">
              <li>Copia el mensaje de error exacto, si aparece uno.</li>
              <li>Indica desde cuándo ocurre y si afecta a más personas.</li>
              <li>Si el operador necesita ver tu pantalla, te pedirá permiso antes de conectarse.</li>
            </ul>
          </Card>
        </aside>
      </div>
    </div>
  );
};

export default CreateTicketPage;
