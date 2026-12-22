import React, { useState } from 'react';
import {
  Download,
  Printer,
  Save,
  Plus,
  Bell,
  Check,
  Shield,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  ROLE_LABELS,
  type AuditLogRecord,
  type DistributionRequestRecord,
  type InventoryItemRecord,
  type MasterRefRecord,
  type NotificationRecord,
  type OutgoingPackageRecord,
  type PackageRecord,
  type PolicyRecord,
  type PurchaseOrderRecord,
  type RoleInviteRecord,
  type UserProfile,
  type UserRole,
  formatCurrency,
  formatDateTime,
} from '../../types/simlog';
import {
  type MasterCollection,
  deleteRoleInvite,
  exportToCsv,
  markNotificationRead,
  saveMaster,
  saveRoleInvite,
  saveSystemPolicy,
  seedRoleInvitesTemplate,
  updateUserRole,
} from '../../services/simlogDb';
import {
  EmptyState,
  Modal,
  StatusBadge,
  btnGoldCls,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
  labelCls,
} from '../ui/Primitives';

export function ReportsView({
  packages,
  outgoing,
  inventory,
  requests,
  purchaseOrders,
}: {
  packages: PackageRecord[];
  outgoing: OutgoingPackageRecord[];
  inventory: InventoryItemRecord[];
  requests: DistributionRequestRecord[];
  purchaseOrders: PurchaseOrderRecord[];
}) {
  const [reportTab, setReportTab] = useState<'masuk' | 'keluar' | 'logistik' | 'kinerja'>('masuk');

  const totalShippingCost = outgoing.reduce((s, o) => s + (o.shippingCost || 0), 0);
  const totalProcurementCost = purchaseOrders.reduce((s, p) => s + (p.totalCost || 0), 0);
  const totalInventoryVal = inventory.reduce((s, i) => s + i.stockQty * i.unitPrice, 0);

  // Officer performance aggregation
  const perfMap = new Map<string, { name: string; received: number; handedOver: number }>();
  packages.forEach((p) => {
    const cur = perfMap.get(p.receivedByName) || { name: p.receivedByName, received: 0, handedOver: 0 };
    cur.received += 1;
    perfMap.set(p.receivedByName, cur);
    if (p.handoverByName) {
      const h = perfMap.get(p.handoverByName) || { name: p.handoverByName, received: 0, handedOver: 0 };
      h.handedOver += 1;
      perfMap.set(p.handoverByName, h);
    }
  });
  const perfRows = Array.from(perfMap.values());

  const handleExport = () => {
    if (reportTab === 'masuk') {
      exportToCsv(
        'laporan-paket-masuk.csv',
        ['Nomor Paket', 'Santri', 'Asrama', 'Ekspedisi', 'Resi', 'Rak', 'Kondisi', 'Status', 'Petugas'],
        packages.map((p) => [p.packageNumber, p.studentName, p.dormitoryName, p.courierName, p.trackingNumber, p.storageLocationCode, p.condition, p.status, p.receivedByName]),
      );
    } else if (reportTab === 'keluar') {
      exportToCsv(
        'laporan-paket-keluar.csv',
        ['Nomor', 'Pengirim', 'Penerima', 'Tujuan', 'Ekspedisi', 'Resi', 'Biaya', 'Status'],
        outgoing.map((o) => [o.packageNumber, o.senderName, o.recipientName, o.destinationAddress, o.courierName, o.trackingNumber, o.shippingCost, o.status]),
      );
    } else if (reportTab === 'logistik') {
      exportToCsv(
        'laporan-logistik-gudang.csv',
        ['Kode', 'Nama Barang', 'Kategori', 'Stok', 'Min', 'Satuan', 'Harga Satuan', 'Nilai Persediaan'],
        inventory.map((i) => [i.code, i.name, i.category, i.stockQty, i.minStock, i.unit, i.unitPrice, i.stockQty * i.unitPrice]),
      );
    } else {
      exportToCsv(
        'laporan-kinerja-petugas.csv',
        ['Petugas', 'Paket Diterima', 'Paket Diserahkan'],
        perfRows.map((r) => [r.name, r.received, r.handedOver]),
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E3DDD0] rounded-xl p-4">
          <p className="text-xs text-[#646B75]">Total Nilai Persediaan Gudang</p>
          <p className="text-xl font-heading font-semibold text-[#243B64] mt-1 tabular-nums">{formatCurrency(totalInventoryVal)}</p>
        </div>
        <div className="bg-white border border-[#E3DDD0] rounded-xl p-4">
          <p className="text-xs text-[#646B75]">Total Biaya Pengadaan (PO)</p>
          <p className="text-xl font-heading font-semibold text-[#243B64] mt-1 tabular-nums">{formatCurrency(totalProcurementCost)}</p>
        </div>
        <div className="bg-white border border-[#E3DDD0] rounded-xl p-4">
          <p className="text-xs text-[#646B75]">Total Biaya Paket Keluar</p>
          <p className="text-xl font-heading font-semibold text-[#243B64] mt-1 tabular-nums">{formatCurrency(totalShippingCost)}</p>
        </div>
      </div>

      <div className="bg-white border border-[#E3DDD0] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F2F3F5] rounded-lg">
          {[
            { k: 'masuk', l: 'Paket Masuk' },
            { k: 'keluar', l: 'Paket Keluar' },
            { k: 'logistik', l: 'Logistik & Stok' },
            { k: 'kinerja', l: 'Kinerja Petugas' },
          ].map((t) => (
            <button
              key={t.k}
              type="button"
              onClick={() => setReportTab(t.k as typeof reportTab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                reportTab === t.k ? 'bg-white text-[#243B64] shadow-sm' : 'text-[#646B75] hover:text-[#30343B]'
              }`}
            >
              {t.l}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 no-print">
          <button type="button" onClick={() => window.print()} className={btnSecondaryCls}>
            <Printer className="w-4 h-4" />
            <span>Cetak / PDF</span>
          </button>
          <button type="button" onClick={handleExport} className={btnGoldCls}>
            <Download className="w-4 h-4" />
            <span>Ekspor CSV / Excel</span>
          </button>
        </div>
      </div>

      <div className="print-area bg-white border border-[#E3DDD0] rounded-xl overflow-hidden">
        {reportTab === 'masuk' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F2F3F5] text-[#646B75] font-medium">
                <tr>
                  <th className="px-4 py-3">Nomor Paket</th>
                  <th className="px-4 py-3">Santri</th>
                  <th className="px-4 py-3">Ekspedisi</th>
                  <th className="px-4 py-3">Rak</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Tanggal Masuk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE2D3]">
                {packages.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono text-[#243B64]">{p.packageNumber}</td>
                    <td className="px-4 py-3">{p.studentName}</td>
                    <td className="px-4 py-3">{p.courierName}</td>
                    <td className="px-4 py-3 font-mono">{p.storageLocationCode}</td>
                    <td className="px-4 py-3"><StatusBadge status={p.status} /></td>
                    <td className="px-4 py-3 tabular-nums">{formatDateTime(p.receivedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {packages.length === 0 && <EmptyState title="Belum ada data laporan paket masuk" description="Data tampil otomatis saat paket masuk dicatat." />}
          </div>
        )}

        {reportTab === 'keluar' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F2F3F5] text-[#646B75] font-medium">
                <tr>
                  <th className="px-4 py-3">Nomor</th>
                  <th className="px-4 py-3">Pengirim</th>
                  <th className="px-4 py-3">Penerima</th>
                  <th className="px-4 py-3">Ekspedisi</th>
                  <th className="px-4 py-3 text-right">Biaya</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE2D3]">
                {outgoing.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-3 font-mono text-[#243B64]">{o.packageNumber}</td>
                    <td className="px-4 py-3">{o.senderName}</td>
                    <td className="px-4 py-3">{o.recipientName}</td>
                    <td className="px-4 py-3">{o.courierName}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatCurrency(o.shippingCost)}</td>
                    <td className="px-4 py-3"><StatusBadge status={o.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {outgoing.length === 0 && <EmptyState title="Belum ada data paket keluar" description="Catat pengiriman keluar pada modul Paket Keluar." />}
          </div>
        )}

        {reportTab === 'logistik' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F2F3F5] text-[#646B75] font-medium">
                <tr>
                  <th className="px-4 py-3">Kode</th>
                  <th className="px-4 py-3">Nama Barang</th>
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3 text-right">Stok</th>
                  <th className="px-4 py-3 text-right">Nilai</th>
                  <th className="px-4 py-3">Permintaan Unit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE2D3]">
                {inventory.map((i) => {
                  const reqCnt = requests.filter((r) => r.itemId === i.id).length;
                  return (
                    <tr key={i.id}>
                      <td className="px-4 py-3 font-mono text-[#243B64]">{i.code}</td>
                      <td className="px-4 py-3 font-medium">{i.name}</td>
                      <td className="px-4 py-3 text-[#646B75]">{i.category}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{i.stockQty} {i.unit}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{formatCurrency(i.stockQty * i.unitPrice)}</td>
                      <td className="px-4 py-3 tabular-nums">{reqCnt} pengajuan</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {inventory.length === 0 && <EmptyState title="Belum ada data inventaris" description="Data logistik tampil setelah barang gudang ditambahkan." />}
          </div>
        )}

        {reportTab === 'kinerja' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F2F3F5] text-[#646B75] font-medium">
                <tr>
                  <th className="px-4 py-3">Nama Petugas</th>
                  <th className="px-4 py-3 text-right">Paket Diterima</th>
                  <th className="px-4 py-3 text-right">Paket Diserahkan</th>
                  <th className="px-4 py-3 text-right">Total Aktivitas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE2D3]">
                {perfRows.map((r) => (
                  <tr key={r.name}>
                    <td className="px-4 py-3 font-medium text-[#30343B]">{r.name}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{r.received}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{r.handedOver}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#243B64] tabular-nums">{r.received + r.handedOver}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {perfRows.length === 0 && <EmptyState title="Belum ada data kinerja petugas" description="Aktivitas petugas tercatat otomatis saat menerima dan menyerahkan paket." />}
          </div>
        )}
      </div>
    </div>
  );
}

export function PoliciesView({
  user,
  policy,
  onRefresh,
  notify,
}: {
  user: UserProfile;
  policy: PolicyRecord;
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const canEdit = user.role === 'super_admin' || user.role === 'pimpinan';
  const [form, setForm] = useState(policy);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveSystemPolicy(
        {
          maxPackageSize: form.maxPackageSize,
          maxPackagesPerWeek: Number(form.maxPackagesPerWeek) || 0,
          receivingHours: form.receivingHours,
          pickupSchedule: form.pickupSchedule,
          maxStorageDays: Number(form.maxStorageDays) || 14,
          allowedItems: form.allowedItems,
          prohibitedItems: form.prohibitedItems,
          unknownPackageProcedure: form.unknownPackageProcedure,
          damagedPackageProcedure: form.damagedPackageProcedure,
          perishableProcedure: form.perishableProcedure,
          unclaimedProcedure: form.unclaimedProcedure,
          whatsappConfigured: false,
        },
        user,
      );
      notify('Aturan paket pesantren berhasil disimpan.', 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan aturan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="bg-white border border-[#E3DDD0] rounded-xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#EAE2D3]">
        <div>
          <h3 className="text-base font-heading font-semibold text-[#243B64]">Aturan Penerimaan & Pengambilan Paket</h3>
          <p className="text-xs text-[#646B75]">Diperbarui terakhir oleh {policy.updatedByName} · Integrasi WhatsApp opsional saat ini nonaktif (notifikasi internal tetap berjalan).</p>
        </div>
        {canEdit && (
          <button type="submit" disabled={saving} className={btnPrimaryCls}>
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Aturan'}</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div>
          <label className={labelCls}>Batas Ukuran Paket</label>
          <input disabled={!canEdit} value={form.maxPackageSize} onChange={(e) => setForm({ ...form, maxPackageSize: e.target.value })} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Batas Paket per Minggu / Santri</label>
          <input disabled={!canEdit} type="number" min={0} value={form.maxPackagesPerWeek} onChange={(e) => setForm({ ...form, maxPackagesPerWeek: Number(e.target.value) })} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Jam Penerimaan Paket</label>
          <input disabled={!canEdit} value={form.receivingHours} onChange={(e) => setForm({ ...form, receivingHours: e.target.value })} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Masa Penyimpanan Maksimal (hari)</label>
          <input disabled={!canEdit} type="number" min={1} value={form.maxStorageDays} onChange={(e) => setForm({ ...form, maxStorageDays: Number(e.target.value) })} className={inputCls} />
        </div>
        <div className="md:col-span-2">
          <label className={labelCls}>Jadwal Pengambilan Paket</label>
          <input disabled={!canEdit} value={form.pickupSchedule} onChange={(e) => setForm({ ...form, pickupSchedule: e.target.value })} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Barang yang Diperbolehkan</label>
          <textarea disabled={!canEdit} rows={3} value={form.allowedItems} onChange={(e) => setForm({ ...form, allowedItems: e.target.value })} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Barang yang Dilarang</label>
          <textarea disabled={!canEdit} rows={3} value={form.prohibitedItems} onChange={(e) => setForm({ ...form, prohibitedItems: e.target.value })} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Prosedur Paket Tidak Dikenal</label>
          <textarea disabled={!canEdit} rows={2} value={form.unknownPackageProcedure} onChange={(e) => setForm({ ...form, unknownPackageProcedure: e.target.value })} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Prosedur Paket Rusak</label>
          <textarea disabled={!canEdit} rows={2} value={form.damagedPackageProcedure} onChange={(e) => setForm({ ...form, damagedPackageProcedure: e.target.value })} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Prosedur Barang Mudah Rusak</label>
          <textarea disabled={!canEdit} rows={2} value={form.perishableProcedure} onChange={(e) => setForm({ ...form, perishableProcedure: e.target.value })} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Prosedur Paket Tidak Diambil</label>
          <textarea disabled={!canEdit} rows={2} value={form.unclaimedProcedure} onChange={(e) => setForm({ ...form, unclaimedProcedure: e.target.value })} className={inputCls} />
        </div>
      </div>
    </form>
  );
}

export function MasterDataView({
  user,
  dormitories,
  units,
  couriers,
  racks,
  suppliers,
  onRefresh,
  notify,
}: {
  user: UserProfile;
  dormitories: MasterRefRecord[];
  units: MasterRefRecord[];
  couriers: MasterRefRecord[];
  racks: MasterRefRecord[];
  suppliers: MasterRefRecord[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [col, setCol] = useState<MasterCollection>('dormitories');
  const [showAdd, setShowAdd] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [meta1, setMeta1] = useState('');
  const [saving, setSaving] = useState(false);

  const map: Record<MasterCollection, { label: string; rows: MasterRefRecord[] }> = {
    dormitories: { label: 'Asrama', rows: dormitories },
    rooms: { label: 'Kamar', rows: [] },
    units: { label: 'Unit', rows: units },
    couriers: { label: 'Ekspedisi', rows: couriers },
    storageLocations: { label: 'Lokasi Rak', rows: racks },
    suppliers: { label: 'Supplier', rows: suppliers },
  };
  const tabs: MasterCollection[] = ['dormitories', 'units', 'couriers', 'storageLocations', 'suppliers'];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveMaster(col, { code: code.trim(), name: name.trim(), description: desc.trim(), meta1: meta1.trim(), isActive: true }, user);
      notify(`Data master ${map[col].label} ditambahkan.`, 'success');
      setShowAdd(false);
      setCode('');
      setName('');
      setDesc('');
      setMeta1('');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menambah data master.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E3DDD0] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 p-1 bg-[#F2F3F5] rounded-lg">
          {tabs.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setCol(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                col === t ? 'bg-white text-[#243B64] shadow-sm' : 'text-[#646B75]'
              }`}
            >
              {map[t].label}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setShowAdd(true)} className={btnPrimaryCls}>
          <Plus className="w-4 h-4" />
          <span>Tambah {map[col].label}</span>
        </button>
      </div>

      <div className="bg-white border border-[#E3DDD0] rounded-xl overflow-hidden">
        {map[col].rows.length === 0 ? (
          <EmptyState title={`Belum ada data ${map[col].label}`} description="Tambahkan referensi master untuk digunakan di seluruh modul SIMLOG." />
        ) : (
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F2F3F5] text-[#646B75] font-medium">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Nama</th>
                <th className="px-4 py-3">Keterangan / Tipe</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE2D3]">
              {map[col].rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-mono font-semibold text-[#243B64]">{r.code}</td>
                  <td className="px-4 py-3 font-medium text-[#30343B]">{r.name}</td>
                  <td className="px-4 py-3 text-[#646B75]">{r.meta1 ? `${r.meta1} · ` : ''}{r.description || '—'}</td>
                  <td className="px-4 py-3"><StatusBadge status={r.isActive ? 'Aktif' : 'Nonaktif'} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal open={showAdd} title={`Tambah ${map[col].label}`} onClose={() => setShowAdd(false)} maxWidth="max-w-md">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className={labelCls}>Kode *</label>
            <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder={col === 'storageLocations' ? 'G1-R03-S01' : 'KODE-01'} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Nama *</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          </div>
          {col === 'storageLocations' && (
            <div>
              <label className={labelCls}>Tipe Lokasi (Paket / Gudang)</label>
              <select value={meta1 || 'Paket'} onChange={(e) => setMeta1(e.target.value)} className={inputCls}>
                <option value="Paket">Paket</option>
                <option value="Gudang">Gudang</option>
              </select>
            </div>
          )}
          <div>
            <label className={labelCls}>Keterangan</label>
            <input value={desc} onChange={(e) => setDesc(e.target.value)} className={inputCls} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className={btnSecondaryCls}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>Simpan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function NotificationsView({
  notifications,
  onRefresh,
}: {
  notifications: NotificationRecord[];
  onRefresh: () => Promise<void>;
}) {
  return (
    <div className="bg-white border border-[#E3DDD0] rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-[#EAE2D3] flex items-center justify-between">
        <div>
          <h3 className="text-sm font-heading font-semibold text-[#243B64]">Pusat Notifikasi SIMLOG</h3>
          <p className="text-[11px] text-[#646B75]">Notifikasi internal aktif · Pengiriman WhatsApp opsional otomatis nonaktif bila API belum diatur.</p>
        </div>
        <Bell className="w-4 h-4 text-[#C6A66B]" />
      </div>
      {notifications.length === 0 ? (
        <EmptyState title="Belum ada notifikasi" description="Pemberitahuan paket masuk, stok menipis, pengadaan, dan pengaduan akan tampil di sini." />
      ) : (
        <div className="divide-y divide-[#EAE2D3]">
          {notifications.map((n) => (
            <div key={n.id} className={`px-5 py-4 flex items-start justify-between gap-4 ${n.isRead ? 'opacity-75' : 'bg-[#F5F0E6]/45'}`}>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-heading font-semibold text-[#243B64]">{n.title}</span>
                  <span className="text-[#8E959F]">·</span>
                  <span className="text-[11px] text-[#646B75] tabular-nums">{formatDateTime(n.createdAt)}</span>
                </div>
                <p className="text-xs text-[#30343B]">{n.message}</p>
                <p className="text-[11px] text-[#646B75]">
                  Kanal: Internal {n.whatsappStatus === 'disabled_unconfigured' ? '(WhatsApp nonaktif)' : ''}
                </p>
              </div>
              {!n.isRead && (
                <button
                  type="button"
                  onClick={() => markNotificationRead(n.id).then(onRefresh)}
                  className={btnSecondaryCls}
                >
                  <Check className="w-3.5 h-3.5" /> Tandai Dibaca
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function UsersAndAuditView({
  actor,
  users,
  invites,
  auditLogs,
  onRefresh,
  notify,
}: {
  actor: UserProfile;
  users: UserProfile[];
  invites: RoleInviteRecord[];
  auditLogs: AuditLogRecord[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [tab, setTab] = useState<'invites' | 'users' | 'audit'>('invites');
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [invEmail, setInvEmail] = useState('');
  const [invName, setInvName] = useState('');
  const [invRole, setInvRole] = useState<UserRole>('petugas_paket');
  const [invNote, setInvNote] = useState('');
  const [saving, setSaving] = useState(false);

  const handleRoleChange = async (u: UserProfile, role: UserRole) => {
    try {
      await updateUserRole(u.uid, role, u.isActive, actor);
      notify(`Peran ${u.fullName} diubah menjadi ${ROLE_LABELS[role]}.`, 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mengubah peran.', 'error');
    }
  };

  const handleSaveInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveRoleInvite(
        { email: invEmail, fullName: invName, role: invRole, note: invNote },
        actor,
      );
      notify(`Akun ${invEmail} dipetakan ke peran ${ROLE_LABELS[invRole]}.`, 'success');
      setShowInviteModal(false);
      setInvEmail('');
      setInvName('');
      setInvNote('');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan pemetaan akun.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSeedInvites = async () => {
    setSaving(true);
    try {
      await seedRoleInvitesTemplate(actor);
      notify('Template pemetaan 7 peran berhasil dibuat. Ganti email dengan akun asli tiap petugas bila diperlukan.', 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat template 7 peran.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E3DDD0] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F2F3F5] rounded-lg">
          <button
            type="button"
            onClick={() => setTab('invites')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              tab === 'invites' ? 'bg-white text-[#243B64] shadow-sm' : 'text-[#646B75]'
            }`}
          >
            Pre-Daftar Akun (7 Role) · {invites.length}
          </button>
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              tab === 'users' ? 'bg-white text-[#243B64] shadow-sm' : 'text-[#646B75]'
            }`}
          >
            Akun Terdaftar ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              tab === 'audit' ? 'bg-white text-[#243B64] shadow-sm' : 'text-[#646B75]'
            }`}
          >
            Audit Log ({auditLogs.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          {tab === 'invites' && (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={handleSeedInvites}
                className={btnGoldCls}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Buat Template 7 Role</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setInvEmail('');
                  setInvName('');
                  setInvRole('petugas_paket');
                  setInvNote('');
                  setShowInviteModal(true);
                }}
                className={btnPrimaryCls}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Tambah Akun</span>
              </button>
            </>
          )}
        </div>
      </div>

      {tab === 'invites' && (
        <div className="bg-white border border-[#E3DDD0] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#F5F0E6]/60 border-b border-[#EAE2D3] text-xs text-[#646B75] leading-relaxed">
            Daftarkan alamat email asli untuk masing-masing peran (login Email & Sandi terverifikasi).
            Saat pengguna tersebut masuk pertama kali, sistem otomatis memberikan peran sesuai tabel di bawah.
          </div>
          {invites.length === 0 ? (
            <EmptyState
              title="Belum ada pemetaan akun per peran"
              description="Klik 'Buat Template 7 Role' untuk menyiapkan seluruh slot peran sekaligus, lalu sesuaikan dengan email asli masing-masing petugas."
              actionLabel="Buat Template 7 Role"
              onAction={handleSeedInvites}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F2F3F5] text-[#646B75] font-medium">
                  <tr>
                    <th className="px-4 py-3">Peran</th>
                    <th className="px-4 py-3">Nama / Jabatan</th>
                    <th className="px-4 py-3">Email Login</th>
                    <th className="px-4 py-3">Keterangan Akses</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE2D3]">
                  {invites.map((inv) => (
                    <tr key={inv.id} className="hover:bg-[#F5F0E6]/40">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge status={ROLE_LABELS[inv.role]} />
                      </td>
                      <td className="px-4 py-3 font-medium text-[#30343B]">{inv.fullName}</td>
                      <td className="px-4 py-3 font-mono text-[#243B64] whitespace-nowrap">{inv.email}</td>
                      <td className="px-4 py-3 text-[#646B75]">{inv.note || '—'}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setInvEmail(inv.email);
                              setInvName(inv.fullName);
                              setInvRole(inv.role);
                              setInvNote(inv.note || '');
                              setShowInviteModal(true);
                            }}
                            className={btnSecondaryCls}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteRoleInvite(inv, actor).then(onRefresh)}
                            className="p-2 rounded-lg border border-[#D8DCE2] text-[#9E3A3A] hover:bg-[#F9EFEF] cursor-pointer"
                            title="Hapus"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'users' && (
        <div className="bg-white border border-[#E3DDD0] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F2F3F5] text-[#646B75] font-medium">
                <tr>
                  <th className="px-4 py-3">Pengguna</th>
                  <th className="px-4 py-3">UID</th>
                  <th className="px-4 py-3">Peran (7 Role RBAC)</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE2D3]">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#30343B]">{u.fullName}</p>
                      <p className="text-[11px] text-[#646B75]">{u.email}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#646B75]">{u.uid.slice(0, 12)}…</td>
                    <td className="px-4 py-3">
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                        className={`${inputCls} w-56`}
                      >
                        {Object.entries(ROLE_LABELS).map(([val, label]) => (
                          <option key={val} value={val}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={u.isActive ? 'Aktif' : 'Nonaktif'} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-white border border-[#E3DDD0] rounded-xl overflow-hidden">
          {auditLogs.length === 0 ? (
            <EmptyState title="Belum ada aktivitas audit" description="Setiap aksi sensitif tercatat otomatis secara permanen." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F2F3F5] text-[#646B75] font-medium">
                  <tr>
                    <th className="px-4 py-3">Waktu</th>
                    <th className="px-4 py-3">Aktor</th>
                    <th className="px-4 py-3">Aksi & Modul</th>
                    <th className="px-4 py-3">Ringkasan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE2D3]">
                  {auditLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-3 text-[#646B75] tabular-nums whitespace-nowrap">{formatDateTime(l.createdAt)}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#30343B]">{l.actorName}</p>
                        <p className="text-[11px] text-[#646B75]">{l.actorRole}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[#243B64] whitespace-nowrap">{l.action} · {l.module}</td>
                      <td className="px-4 py-3 text-[#30343B]">{l.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal
        open={showInviteModal}
        title="Atur Pemetaan Email ke Peran"
        subtitle="Pengguna dengan email terverifikasi ini otomatis menerima peran yang dipilih saat pertama kali login."
        onClose={() => setShowInviteModal(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveInvite} className="space-y-4">
          <div>
            <label className={labelCls}>Email Akun *</label>
            <input
              required
              type="email"
              value={invEmail}
              onChange={(e) => setInvEmail(e.target.value)}
              placeholder="petugas@gmail.com atau @pesantren.sch.id"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Nama Lengkap / Jabatan *</label>
            <input
              required
              type="text"
              value={invName}
              onChange={(e) => setInvName(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Peran (RBAC) *</label>
            <select
              value={invRole}
              onChange={(e) => setInvRole(e.target.value as UserRole)}
              className={inputCls}
            >
              {Object.entries(ROLE_LABELS).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Catatan Tugas (Opsional)</label>
            <input
              type="text"
              value={invNote}
              onChange={(e) => setInvNote(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowInviteModal(false)} className={btnSecondaryCls}>
              Batal
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Menyimpan...' : 'Simpan Akun Role'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
