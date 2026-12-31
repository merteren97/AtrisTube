import * as DialogPrimitive from "@radix-ui/react-dialog";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { X } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border text-[13px] font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)] disabled:pointer-events-none disabled:opacity-45 active:translate-y-px",
  {
    variants: {
      variant: {
        primary: "border-transparent bg-[var(--primary)] text-[var(--primary-foreground)] shadow-[0_8px_24px_-12px_var(--primary)] hover:bg-[var(--primary-hover)]",
        secondary: "border-[var(--border-strong)] bg-[var(--surface-raised)] text-[var(--foreground)] hover:border-[var(--border-hover)] hover:bg-[var(--surface-hover)]",
        ghost: "border-transparent bg-transparent text-[var(--muted-foreground)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]",
        danger: "border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)] hover:bg-[var(--danger-soft-hover)]",
        success: "border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)] hover:bg-[var(--success-soft)] hover:opacity-90",
      },
      size: {
        sm: "h-8 rounded-md px-2.5 text-xs",
        md: "px-3.5",
        lg: "h-10 px-4",
        icon: "h-8 w-8 rounded-md p-0",
      },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants>;
export function Button({ className, variant, size, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)]", className)} {...props} />;
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn("h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--input)] px-3 text-[13px] text-[var(--foreground)] outline-none transition placeholder:text-[var(--muted-foreground)] focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary-soft)] disabled:opacity-55", className)} {...props} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn("w-full resize-none rounded-lg border border-[var(--border-strong)] bg-[var(--input)] px-3 py-2.5 text-[13px] leading-5 text-[var(--foreground)] outline-none transition placeholder:text-[var(--muted-foreground)] focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary-soft)] disabled:opacity-55", className)} {...props} />;
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return <label className={cn("block space-y-1.5", className)}><span className="flex items-center justify-between gap-3 text-xs font-medium text-[var(--foreground)]"><span>{label}</span>{hint && <span className="font-normal text-[var(--muted-foreground)]">{hint}</span>}</span>{children}</label>;
}

export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: "neutral" | "info" | "success" | "warning" | "danger"; className?: string }) {
  return <span className={cn("inline-flex h-6 items-center gap-1.5 rounded-full border px-2 text-[10px] font-semibold", {
    "border-[var(--border)] bg-[var(--surface-raised)] text-[var(--muted-foreground)]": tone === "neutral",
    "border-[var(--info-border)] bg-[var(--info-soft)] text-[var(--info)]": tone === "info",
    "border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]": tone === "success",
    "border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning)]": tone === "warning",
    "border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]": tone === "danger",
  }, className)}>{children}</span>;
}

export function Progress({ value, indeterminate = false, className }: { value: number; indeterminate?: boolean; className?: string }) {
  return <div role="progressbar" aria-label={indeterminate ? "İşlem sürüyor" : "İlerleme"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={indeterminate ? undefined : Math.round(Math.min(100, Math.max(0, value)))} className={cn("h-1.5 overflow-hidden rounded-full bg-[var(--track)]", className)}><span className={cn("block h-full rounded-full bg-[var(--primary)] transition-[width] duration-300", indeterminate && "progress-indeterminate w-2/5")} style={indeterminate ? undefined : { width: `${Math.min(100, Math.max(0, value))}%` }} /></div>;
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)]",
        checked ? "border-[var(--primary)] bg-[var(--primary)]" : "border-[var(--border-strong)] bg-[var(--track)]"
      )}
    >
      <span
        className={cn(
          "pointer-events-none block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform duration-150",
          checked ? "translate-x-4" : "translate-x-0"
        )}
      />
    </button>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center"><div className="mb-4 grid h-12 w-12 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--muted-foreground)]">{icon}</div><h3 className="text-sm font-semibold">{title}</h3><p className="mt-1.5 max-w-md text-xs leading-5 text-[var(--muted-foreground)]">{body}</p>{action && <div className="mt-4">{action}</div>}</div>;
}

export function Tooltip({ content, children }: { content: string; children: ReactNode }) {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content sideOffset={7} className="z-[100] rounded-md border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-1 text-[10px] text-[var(--foreground)] shadow-lg">
          {content}
          <TooltipPrimitive.Arrow className="fill-[var(--surface-raised)]" />
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}

export function Dialog({ open, onOpenChange, title, description, children, footer, maxWidth = "min(560px,calc(100vw-32px))" }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description?: string; children: ReactNode; footer?: ReactNode; maxWidth?: string }) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] data-[state=open]:animate-[fade-in_160ms_ease-out]" />
        <DialogPrimitive.Content
          style={{ width: maxWidth }}
          className="fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)] data-[state=open]:animate-[dialog-in_180ms_cubic-bezier(.2,.8,.2,1)] max-h-[88vh] flex flex-col"
        >
          <div className="border-b border-[var(--border)] px-5 py-4 shrink-0 relative">
            <DialogPrimitive.Title className="text-sm font-semibold">{title}</DialogPrimitive.Title>
            {description && <DialogPrimitive.Description className="mt-1 text-xs leading-5 text-[var(--muted-foreground)]">{description}</DialogPrimitive.Description>}
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" className="absolute right-3 top-3" aria-label="Kapat">
                <X className="h-4 w-4" />
              </Button>
            </DialogPrimitive.Close>
          </div>
          <div className="overflow-y-auto px-5 py-4 flex-1 app-scrollbar">{children}</div>
          {footer && <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] px-5 py-3 shrink-0">{footer}</div>}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
