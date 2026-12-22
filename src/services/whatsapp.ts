export interface WhatsAppPayload {
  recipientPhone: string;
  recipientName: string;
  message: string;
  referenceCode: string;
}

export interface WhatsAppDispatchResult {
  sent: boolean;
  status: 'disabled_unconfigured' | 'internal_only' | 'queued';
  note: string;
}

/**
 * Optional WhatsApp provider abstraction.
 * In this client environment without a configured provider API, messages safely
 * fall back to internal application notifications without throwing runtime errors.
 */
export async function dispatchWhatsAppNotification(
  payload: WhatsAppPayload,
): Promise<WhatsAppDispatchResult> {
  const apiUrl = (import.meta.env.VITE_WHATSAPP_ENABLED as string | undefined) === 'true';
  if (!apiUrl || !payload.recipientPhone.trim()) {
    return {
      sent: false,
      status: 'disabled_unconfigured',
      note: 'Integrasi WhatsApp belum dikonfigurasi. Notifikasi internal tetap terkirim.',
    };
  }
  return {
    sent: false,
    status: 'internal_only',
    note: 'Pesan dicatat pada antrean notifikasi internal.',
  };
}

export function buildPackageReceivedMessage(
  studentName: string,
  packageNumber: string,
  receivedTimeText: string,
): string {
  return `Assalamu'alaikum, paket ${packageNumber} untuk Ananda ${studentName} telah diterima oleh petugas pesantren pada ${receivedTimeText}. Silakan mengikuti prosedur pengambilan paket.`;
}
