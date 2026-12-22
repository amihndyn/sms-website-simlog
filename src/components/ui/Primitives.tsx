import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, Inbox } from 'lucide-react';

// === Strict Zero-Green Status Badge ===
export function StatusBadge({ status }: { status: string }) {
  const s = status.toLowerCase();
  let cls = 'bg-[#F2F3F5] text-[#30343B] border-[#D8DCE2]';

  if (
    s.includes('selesai') ||
    s.includes('diterima santri') ||
    s.includes('diterima penuh') ||
    s.includes('disetujui') ||
    s.includes('terverifikasi') ||
    s === 'aktif' ||
    s === 'baik'
  ) {
    cls = 'bg-[#243B64]/10 text-[#243B64] border-[#243B64]/25';
  } else if (
    s.includes('menunggu') ||
    s.includes('disimpan') ||
    s.includes('siap') ||
    s.includes('diproses') ||
    s.includes('sebagian') ||
    s.includes('sedang') ||
    s.includes('dipesan') ||
    s === 'tinggi' ||
    s === 'normal'
  ) {
    cls = 'bg-[#C6A66B]/18 text-[#7C602B] border-[#C6A66B]/45';
  } else if (
    s.includes('masalah') ||
    s.includes('tolak') ||
    s.includes('rusak') ||
    s.includes('hilang') ||
    s.includes('batal') ||
    s.includes('gagal') ||
    s.includes('basah') ||
    s.includes('tidak diketahui') ||
    s === 'mendesak' ||
    s === 'arsip' ||
    s === 'nonaktif'
  ) {
    cls = 'bg-[#9E3A3A]/10 text-[#862E2E] border-[#9E3A3A]/30';
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 text-[11px] font-medium rounded-md border whitespace-nowrap ${cls}`}
    >
      {status}
    </span>
  );
}

// === Stat Card (Single Elevation, Tabular Numerals, Zero Green) ===
export function StatCard({
  label,
  value,
  sublabel,
  accent = 'navy',
  icon,
  onClick,
}: {
  label: string;
  value: number | string;
  sublabel?: string;
  accent?: 'navy' | 'gold' | 'crimson' | 'charcoal';
  icon?: ReactNode;
  onClick?: () => void;
}) {
  const iconBg =
    accent === 'gold'
      ? 'bg-[#C6A66B]/15 text-[#8A6D36]'
      : accent === 'crimson'
        ? 'bg-[#9E3A3A]/10 text-[#9E3A3A]'
        : accent === 'charcoal'
          ? 'bg-[#F2F3F5] text-[#30343B]'
          : 'bg-[#243B64]/10 text-[#243B64]';

  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`w-full text-left bg-white border border-[#E3DDD0] rounded-xl p-4 flex items-start justify-between gap-3 transition-colors ${
        onClick ? 'hover:border-[#243B64]/40 cursor-pointer' : ''
      }`}
    >
      <div className="min-w-0">
        <p className="text-xs font-medium text-[#646B75] truncate">{label}</p>
        <p className="mt-1.5 text-2xl font-heading font-semibold text-[#243B64] tabular-nums">
          {value}
        </p>
        {sublabel && <p className="mt-1 text-[11px] text-[#646B75] truncate">{sublabel}</p>}
      </div>
      {icon && (
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${iconBg}`}>
          {icon}
        </div>
      )}
    </Tag>
  );
}

// === Modal ===
export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A2B49]/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${maxWidth} bg-white border border-[#E3DDD0] rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#EAE2D3] bg-[#F5F0E6]/60">
          <div>
            <h3 className="text-base font-heading font-semibold text-[#243B64]">{title}</h3>
            {subtitle && <p className="text-xs text-[#646B75] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="p-1.5 rounded-lg text-[#646B75] hover:bg-[#EAE2D3] hover:text-[#30343B] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

// === Empty State ===
export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="py-12 px-6 text-center flex flex-col items-center justify-center">
      <div className="w-12 h-12 rounded-xl bg-[#F5F0E6] border border-[#EAE2D3] flex items-center justify-center text-[#243B64] mb-3">
        <Inbox className="w-6 h-6" />
      </div>
      <h4 className="text-sm font-heading font-semibold text-[#30343B]">{title}</h4>
      <p className="text-xs text-[#646B75] mt-1 max-w-md">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 px-4 py-2 text-xs font-medium bg-[#243B64] text-white rounded-lg hover:bg-[#1A2B49] transition-colors cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

// === Error Banner ===
export function ErrorBanner({ message, onDismiss }: { message: string; onDismiss?: () => void }) {
  return (
    <div className="flex items-start justify-between gap-3 px-4 py-3 rounded-xl bg-[#F9EFEF] border border-[#9E3A3A]/30 text-[#862E2E] text-xs">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} className="hover:opacity-70 cursor-pointer">
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

// === Loading Skeleton ===
export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y divide-[#F2F3F5] p-4 space-y-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-10 rounded-lg bg-[#F2F3F5] animate-pulse" />
      ))}
    </div>
  );
}

// === Toast Notifications ===
export interface ToastItem {
  id: string;
  title: string;
  type: 'info' | 'success' | 'error';
}

export function ToastContainer({
  toasts,
  onRemove,
}: {
  toasts: ToastItem[];
  onRemove: (id: string) => void;
}) {
  if (!toasts.length) return null;
  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((t) => {
        const isErr = t.type === 'error';
        const isOk = t.type === 'success';
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-xl border shadow-lg text-xs ${
              isErr
                ? 'bg-[#F9EFEF] border-[#9E3A3A]/40 text-[#862E2E]'
                : isOk
                  ? 'bg-[#243B64] border-[#1A2B49] text-white'
                  : 'bg-white border-[#C6A66B] text-[#30343B]'
            }`}
          >
            {isErr ? (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            ) : isOk ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#C6A66B]" />
            ) : (
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#243B64]" />
            )}
            <span className="flex-1 leading-relaxed">{t.title}</span>
            <button
              type="button"
              onClick={() => onRemove(t.id)}
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

// === Error Boundary ===
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    let readable = error.message || 'Terjadi gangguan tak terduga.';
    try {
      const parsed = JSON.parse(readable);
      if (parsed?.error) readable = parsed.error;
    } catch {
      // plain error message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('SIMLOG ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F0E6] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E3DDD0] rounded-2xl p-6 text-center">
            <div className="w-12 h-12 mx-auto rounded-xl bg-[#F9EFEF] text-[#9E3A3A] flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-heading font-semibold text-[#243B64]">
              Terjadi Kendala Aplikasi
            </h2>
            <p className="text-xs text-[#646B75] mt-2 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 px-5 py-2.5 text-xs font-medium bg-[#243B64] text-white rounded-lg hover:bg-[#1A2B49] transition-colors cursor-pointer"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// === Shared input/button classes ===
export const inputCls =
  'w-full px-3 py-2 text-xs bg-white border border-[#D8DCE2] rounded-lg text-[#30343B] placeholder:text-[#8E959F] focus:outline-none focus:ring-2 focus:ring-[#243B64]/20 focus:border-[#243B64] transition-colors';
export const labelCls = 'block text-xs font-medium text-[#30343B] mb-1';
export const btnPrimaryCls =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#243B64] text-white rounded-lg hover:bg-[#1A2B49] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50';
export const btnGoldCls =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#C6A66B] text-[#1A2B49] rounded-lg hover:bg-[#B89558] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50';
export const btnSecondaryCls =
  'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-[#D8DCE2] text-[#30343B] rounded-lg hover:bg-[#F2F3F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50';
