export type UserRole =
  | 'super_admin'
  | 'petugas_paket'
  | 'petugas_gudang'
  | 'kurir'
  | 'pengurus_asrama'
  | 'santri_ortu'
  | 'pimpinan';

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  petugas_paket: 'Petugas Penerimaan Paket',
  petugas_gudang: 'Petugas Gudang',
  kurir: 'Kurir / Petugas Distribusi',
  pengurus_asrama: 'Pengurus Asrama / Unit',
  santri_ortu: 'Santri / Orang Tua',
  pimpinan: 'Kepala Pesantren / Pimpinan',
};

export const ROLE_SHORT_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  petugas_paket: 'Petugas Paket',
  petugas_gudang: 'Petugas Gudang',
  kurir: 'Kurir',
  pengurus_asrama: 'Pengurus Asrama',
  santri_ortu: 'Santri / Ortu',
  pimpinan: 'Pimpinan',
};

export const PACKAGE_CONDITIONS = [
  'Baik',
  'Kemasan Rusak',
  'Kemasan Terbuka',
  'Basah',
  'Penyok',
  'Memerlukan Pemeriksaan',
  'Kondisi Lainnya',
] as const;
export type PackageCondition = (typeof PACKAGE_CONDITIONS)[number];

export const PACKAGE_STATUSES = [
  'Paket Diterima',
  'Menunggu Identifikasi',
  'Terverifikasi',
  'Disimpan di Gudang Paket',
  'Menunggu Pengambilan',
  'Siap Diserahkan',
  'Sedang Didistribusikan',
  'Diterima Santri',
  'Paket Selesai',
  'Paket Bermasalah',
  'Paket Ditolak',
  'Paket Dikembalikan',
  'Paket Tidak Diketahui Penerimanya',
] as const;
export type PackageStatus = (typeof PACKAGE_STATUSES)[number];

export const TERMINAL_PACKAGE_STATUSES: PackageStatus[] = [
  'Paket Selesai',
  'Paket Ditolak',
  'Paket Dikembalikan',
];

export const OUTGOING_STATUSES = [
  'Draft',
  'Menunggu Persetujuan',
  'Siap Dikirim',
  'Dalam Pengiriman',
  'Diterima',
  'Gagal Dikirim',
  'Dibatalkan',
] as const;
export type OutgoingStatus = (typeof OUTGOING_STATUSES)[number];

export const INVENTORY_CATEGORIES = [
  'Perlengkapan Asrama',
  'Peralatan Belajar',
  'Peralatan Kebersihan',
  'Perlengkapan Dapur',
  'Peralatan Kesehatan',
  'Perlengkapan Kantor',
  'Sarana dan Prasarana',
  'Peralatan Ibadah',
  'Barang Operasional Lainnya',
] as const;

export const REQUEST_STATUSES = [
  'Draft',
  'Menunggu Persetujuan',
  'Disetujui',
  'Ditolak',
  'Diproses Gudang',
  'Siap Didistribusikan',
  'Sudah Diterima',
  'Selesai',
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const PO_STATUSES = [
  'Draft',
  'Menunggu Persetujuan',
  'Disetujui',
  'Dipesan',
  'Diterima Sebagian',
  'Diterima Penuh',
  'Ditolak',
] as const;
export type POStatus = (typeof PO_STATUSES)[number];

export const COMPLAINT_CATEGORIES = [
  'Paket hilang',
  'Paket tertukar',
  'Paket rusak',
  'Isi paket tidak sesuai',
  'Paket belum diterima',
  'Paket terlambat',
  'Kesalahan distribusi',
  'Keluhan lainnya',
] as const;
export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];

export const COMPLAINT_STATUSES = [
  'Pengaduan Baru',
  'Sedang Ditinjau',
  'Dalam Penanganan',
  'Selesai',
  'Ditolak',
] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export interface TimestampLike {
  toDate?: () => Date;
  seconds?: number;
}

export interface UserProfile {
  id: string;
  uid: string;
  email: string;
  fullName: string;
  phone?: string;
  role: UserRole;
  dormitoryId?: string;
  unitId?: string;
  isActive: boolean;
  createdAt?: TimestampLike | null;
  updatedAt?: TimestampLike | null;
}

export interface StudentRecord {
  id: string;
  nis: string;
  fullName: string;
  gender: 'Putra' | 'Putri';
  grade: string;
  dormitoryId?: string;
  dormitoryName: string;
  roomId?: string;
  roomName: string;
  parentName: string;
  parentPhone: string;
  ownerUid?: string;
  status: 'Aktif' | 'Cuti' | 'Alumni' | 'Arsip';
  createdAt?: TimestampLike | null;
  updatedAt?: TimestampLike | null;
}

export interface MasterRefRecord {
  id: string;
  code: string;
  name: string;
  description?: string;
  meta1?: string;
  meta2?: string;
  meta3?: string;
  isActive: boolean;
  createdAt?: TimestampLike | null;
}

export interface PackageRecord {
  id: string;
  packageNumber: string;
  qrToken: string;
  trackingNumber: string;
  courierName: string;
  senderName: string;
  senderPhone?: string;
  studentId: string;
  studentNis: string;
  studentName: string;
  studentOwnerUid?: string;
  dormitoryName: string;
  roomName: string;
  packageType: string;
  contentsNote?: string;
  condition: PackageCondition;
  conditionNotes?: string;
  storageLocationCode: string;
  status: PackageStatus;
  pickupPin: string;
  receivedByUid: string;
  receivedByName: string;
  receivedAt?: TimestampLike | null;
  handoverMethod?: string;
  handoverRecipientName?: string;
  handoverByName?: string;
  handoverNote?: string;
  handoverAt?: TimestampLike | null;
  isTerminal: boolean;
  createdAt?: TimestampLike | null;
  updatedAt?: TimestampLike | null;
}

export interface PackageHistoryRecord {
  id: string;
  previousStatus: string;
  newStatus: string;
  actionType: string;
  locationCode: string;
  note: string;
  actorUid: string;
  actorName: string;
  createdAt?: TimestampLike | null;
}

export interface OutgoingPackageRecord {
  id: string;
  packageNumber: string;
  senderName: string;
  recipientName: string;
  destinationAddress: string;
  recipientPhone: string;
  courierName: string;
  trackingNumber: string;
  category: string;
  shippingDate: string;
  shippingCost: number;
  status: OutgoingStatus;
  officerName: string;
  note?: string;
  createdByUid: string;
  createdAt?: TimestampLike | null;
  updatedAt?: TimestampLike | null;
}

export interface InventoryItemRecord {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  stockQty: number;
  minStock: number;
  warehouseLocationCode: string;
  unitPrice: number;
  supplierName: string;
  status: 'Aktif' | 'Nonaktif';
  createdAt?: TimestampLike | null;
  updatedAt?: TimestampLike | null;
}

export interface InventoryTxRecord {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  type: 'MASUK' | 'KELUAR' | 'TRANSFER' | 'PENYESUAIAN' | 'OPNAME';
  qtyDelta: number;
  qtyBefore: number;
  qtyAfter: number;
  referenceCode: string;
  note: string;
  actorUid: string;
  actorName: string;
  createdAt?: TimestampLike | null;
}

export interface DistributionRequestRecord {
  id: string;
  requestNumber: string;
  unitName: string;
  requesterUid: string;
  requesterName: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  quantity: number;
  unit: string;
  priority: 'Rendah' | 'Normal' | 'Tinggi' | 'Mendesak';
  reason: string;
  notes?: string;
  status: RequestStatus;
  rejectionReason?: string;
  approvedByName?: string;
  createdAt?: TimestampLike | null;
  updatedAt?: TimestampLike | null;
}

export interface PurchaseOrderRecord {
  id: string;
  poNumber: string;
  supplierName: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  orderedQty: number;
  receivedQty: number;
  unit: string;
  unitPrice: number;
  totalCost: number;
  status: POStatus;
  notes?: string;
  requestedByUid: string;
  requestedByName: string;
  approvedByName?: string;
  receivedCondition?: string;
  createdAt?: TimestampLike | null;
  updatedAt?: TimestampLike | null;
}

export interface ComplaintRecord {
  id: string;
  ticketNumber: string;
  packageNumber: string;
  reporterUid: string;
  reporterName: string;
  category: ComplaintCategory;
  description: string;
  status: ComplaintStatus;
  responseNote?: string;
  handledByName?: string;
  createdAt?: TimestampLike | null;
  updatedAt?: TimestampLike | null;
}

export interface NotificationRecord {
  id: string;
  recipientUid: string;
  title: string;
  message: string;
  type: 'paket' | 'logistik' | 'pengadaan' | 'stok' | 'pengaduan';
  referenceId?: string;
  isRead: boolean;
  whatsappStatus: 'disabled_unconfigured' | 'internal_only' | 'queued';
  createdAt?: TimestampLike | null;
}

export interface PolicyRecord {
  id: string;
  maxPackageSize: string;
  maxPackagesPerWeek: number;
  receivingHours: string;
  pickupSchedule: string;
  maxStorageDays: number;
  allowedItems: string;
  prohibitedItems: string;
  unknownPackageProcedure: string;
  damagedPackageProcedure: string;
  perishableProcedure: string;
  unclaimedProcedure: string;
  whatsappConfigured: boolean;
  updatedByName: string;
  updatedAt?: TimestampLike | null;
}

export interface AuditLogRecord {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  module: string;
  targetId: string;
  summary: string;
  createdAt?: TimestampLike | null;
}

export interface RoleInviteRecord {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  note?: string;
  updatedByName: string;
  createdAt?: TimestampLike | null;
  updatedAt?: TimestampLike | null;
}

export const BOOTSTRAPPED_ADMIN_EMAIL = 'ami.trpl2025@idn.ac.id';

export const DEFAULT_ROLE_ACCOUNTS: Array<{
  role: UserRole;
  suggestedEmail: string;
  fullName: string;
  note: string;
}> = [
  { role: 'super_admin', suggestedEmail: BOOTSTRAPPED_ADMIN_EMAIL, fullName: 'Administrator Utama', note: 'Akses penuh seluruh sistem' },
  { role: 'petugas_paket', suggestedEmail: 'paket@pesantren.sch.id', fullName: 'Petugas Penerimaan Paket', note: 'Terima paket, QR label, penyimpanan' },
  { role: 'petugas_gudang', suggestedEmail: 'gudang@pesantren.sch.id', fullName: 'Petugas Gudang Logistik', note: 'Stok gudang, mutasi, opname, PO' },
  { role: 'kurir', suggestedEmail: 'kurir@pesantren.sch.id', fullName: 'Kurir / Petugas Distribusi', note: 'Antar & serah terima paket' },
  { role: 'pengurus_asrama', suggestedEmail: 'asrama@pesantren.sch.id', fullName: 'Pengurus Asrama / Unit', note: 'Paket binaan & permintaan barang' },
  { role: 'santri_ortu', suggestedEmail: 'santri@pesantren.sch.id', fullName: 'Santri / Orang Tua', note: 'Portal pribadi & pengaduan' },
  { role: 'pimpinan', suggestedEmail: 'pimpinan@pesantren.sch.id', fullName: 'Kepala Pesantren / Pimpinan', note: 'Monitoring, laporan & persetujuan' },
];

export function emailToInviteId(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 120);
}

export type ModuleKey =
  | 'dashboard'
  | 'packages'
  | 'storage'
  | 'handover'
  | 'outgoing'
  | 'students'
  | 'inventory'
  | 'requests'
  | 'procurement'
  | 'complaints'
  | 'reports'
  | 'policies'
  | 'master'
  | 'users'
  | 'notifications';

export function isStaffRole(role: UserRole): boolean {
  return role !== 'santri_ortu';
}

export function canAccessModule(role: UserRole, mod: ModuleKey): boolean {
  if (role === 'super_admin') return true;
  if (mod === 'dashboard' || mod === 'notifications') return true;
  const map: Record<UserRole, ModuleKey[]> = {
    super_admin: [],
    petugas_paket: ['packages', 'storage', 'handover', 'outgoing', 'students', 'complaints', 'reports', 'policies', 'requests'],
    petugas_gudang: ['inventory', 'storage', 'requests', 'procurement', 'reports', 'policies', 'master'],
    kurir: ['packages', 'handover', 'outgoing', 'storage', 'complaints'],
    pengurus_asrama: ['packages', 'handover', 'students', 'requests', 'complaints', 'reports', 'policies'],
    santri_ortu: ['packages', 'complaints', 'policies'],
    pimpinan: ['packages', 'storage', 'outgoing', 'students', 'inventory', 'requests', 'procurement', 'complaints', 'reports', 'policies'],
  };
  return map[role].includes(mod);
}

export function formatDateTime(ts?: TimestampLike | null): string {
  if (!ts) return '—';
  const d = typeof ts.toDate === 'function' ? ts.toDate() : ts.seconds ? new Date(ts.seconds * 1000) : null;
  if (!d) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatDate(ts?: TimestampLike | null): string {
  if (!ts) return '—';
  const d = typeof ts.toDate === 'function' ? ts.toDate() : ts.seconds ? new Date(ts.seconds * 1000) : null;
  if (!d) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value || 0);
}

export function generateNumber(prefix: string): string {
  const year = new Date().getFullYear();
  const rand = Math.floor(100000 + Math.random() * 899999);
  return `${prefix}-${year}-${rand}`;
}

export function generatePin(): string {
  return String(Math.floor(100000 + Math.random() * 899999));
}

export function generateQrToken(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'SLG-';
  for (let i = 0; i < 16; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}
