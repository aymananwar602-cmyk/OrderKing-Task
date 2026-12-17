import { CircleAlert, LoaderCircle, X, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { RESULT_LABELS } from '../lib/format';

const BUTTONS = {
  primary: 'brand-fill',
  glass: 'border border-line bg-field text-ink hover:border-accent',
  quiet: 'text-ink hover:bg-field',
  danger: 'bg-[#96132b] text-white hover:bg-[#7f1024]',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof BUTTONS;
  icon?: LucideIcon;
  busy?: boolean;
}

export const buttonClass = (variant: keyof typeof BUTTONS = 'glass') =>
  `inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${BUTTONS[variant]}`;

export function Button({ variant, icon: Icon, busy, children, className = '', ...props }: ButtonProps) {
  return (
    <button type="button" {...props} disabled={busy || props.disabled} className={`${buttonClass(variant)} ${className}`}>
      {busy ? <LoaderCircle className="size-4.5 animate-spin" /> : Icon && <Icon className="size-4.5 shrink-0" />}
      {children}
    </button>
  );
}

export function IconButton({ icon: Icon, label, ...props }: { icon: LucideIcon; label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className="grid size-11 shrink-0 place-items-center rounded-xl text-muted transition-colors hover:bg-field hover:text-ink"
    >
      <Icon className="size-5" />
    </button>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-sm text-muted">{hint}</span>}
    </label>
  );
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => event.target === ref.current && onClose()}
      className="w-[min(34rem,calc(100vw-2rem))] rounded-3xl bg-solid text-ink shadow-2xl"
    >
      <div className="p-6">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 id={titleId} className="text-2xl">{title}</h2>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </div>
        {children}
      </div>
    </dialog>
  );
}

const RESULT_STYLES: Record<keyof typeof RESULT_LABELS, string> = {
  on_time: 'text-good bg-good/12',
  late: 'text-warn bg-warn/14',
  extra: 'text-muted bg-muted/14',
  missed: 'text-bad bg-bad/12',
  overdue: 'text-bad bg-bad/12',
};

export const ResultBadge = ({ result }: { result: keyof typeof RESULT_LABELS }) => (
  <span className={`inline-block rounded-lg px-2 py-0.5 text-sm font-semibold whitespace-nowrap ${RESULT_STYLES[result]}`}>
    {RESULT_LABELS[result]}
  </span>
);

export const Skeletons = ({ count, className }: { count: number; className: string }) => (
  <div role="status" aria-label="Loading" className="contents">
    {Array.from({ length: count }, (_, i) => <div key={i} className={`skeleton ${className}`} />)}
  </div>
);

export function Message({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-sm justify-items-center px-6 py-14 text-center">
      <Icon className="mb-3 size-9 text-accent" strokeWidth={1.6} />
      <h3 className="text-lg">{title}</h3>
      <p className="mt-1 text-muted">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export const LoadError = ({ error, onRetry }: { error: Error; onRetry: () => void }) => (
  <Message icon={CircleAlert} title="This did not load" text={error.message} action={<Button onClick={onRetry}>Try again</Button>} />
);

export const PageHeader = ({ title, text, children }: { title: string; text?: ReactNode; children?: ReactNode }) => (
  <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1 className="text-[2rem] leading-tight">{title}</h1>
      {text && <p className="mt-1 text-muted">{text}</p>}
    </div>
    {children && <div className="flex flex-wrap gap-2">{children}</div>}
  </header>
);
