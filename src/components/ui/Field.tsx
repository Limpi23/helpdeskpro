import React from 'react';
import { CircleExclamationPoint } from 'lucide-react';
import { cn } from '../../lib/cn';

const control =
  'w-full rounded-lg border border-border bg-surface-2 text-fg placeholder:text-fg-subtle transition-[border-color,box-shadow,background-color] duration-150 hover:border-border-strong focus:border-accent focus:bg-surface focus:outline-none focus:ring-[3px] focus:ring-accent/20 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/20';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
  leftIcon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, invalid, leftIcon, ...props }, ref) => (
  <div className="relative">
    {leftIcon && (
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle [&>svg]:h-4 [&>svg]:w-4">
        {leftIcon}
      </span>
    )}
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(control, 'h-10 px-3 text-sm', leftIcon && 'pl-9', className)}
      {...props}
    />
  </div>
));
Input.displayName = 'Input';

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }>(
  ({ className, invalid, ...props }, ref) => (
    <textarea
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(control, 'min-h-[120px] resize-y px-3 py-2.5 text-sm leading-relaxed', className)}
      {...props}
    />
  ),
);
Textarea.displayName = 'Textarea';

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }>(
  ({ className, invalid, children, ...props }, ref) => (
    <select
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(
        control,
        'form-select h-10 bg-[length:16px] bg-[right_0.6rem_center] pl-3 pr-9 text-sm',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  ),
);
Select.displayName = 'Select';

export const Label: React.FC<React.LabelHTMLAttributes<HTMLLabelElement> & { optional?: boolean }> = ({
  className,
  children,
  optional,
  ...props
}) => (
  <label className={cn('mb-1.5 flex items-baseline justify-between text-[13px] font-medium text-fg', className)} {...props}>
    <span>{children}</span>
    {optional && <span className="text-[12px] font-normal text-fg-subtle">Opcional</span>}
  </label>
);

export const FieldError: React.FC<{ id?: string; children?: React.ReactNode }> = ({ id, children }) =>
  children ? (
    <p id={id} role="alert" className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-danger">
      <CircleExclamationPoint className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {children}
    </p>
  ) : null;

export const FieldHint: React.FC<{ id?: string; children?: React.ReactNode; className?: string }> = ({ id, children, className }) => (
  <p id={id} className={cn('mt-1.5 text-[12.5px] text-fg-subtle', className)}>
    {children}
  </p>
);
