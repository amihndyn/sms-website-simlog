import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Plus,
  Search,
  QrCode,
  Printer,
  History,
  MapPin,
  ScanLine,
  Package,
} from 'lucide-react';
import {
  PACKAGE_CONDITIONS,
  PACKAGE_STATUSES,
  type MasterRefRecord,
  type PackageCondition,
  type PackageHistoryRecord,
  type PackageRecord,
  type PackageStatus,
  type StudentRecord,
  type UserProfile,
  formatDateTime,
} from '../../types/simlog';
import {
  listPackageHistory,
  receivePackage,
  updatePackageStatusOrLocation,
} from '../../services/simlogDb';
import {
  EmptyState,
  ErrorBanner,
  Modal,
  StatusBadge,
  btnGoldCls,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
  labelCls,
} from '../ui/Primitives';

export function PackagesView({
  user,
  packages,
  students,
  couriers,
  racks,
  onRefresh,
  notify,
}: {
  user: UserProfile;
  packages: PackageRecord[];
  students: StudentRecord[];
  couriers: MasterRefRecord[];
  racks: MasterRefRecord[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const canReceive = user.role === 'super_admin' || user.role === 'petugas_paket';
  const canUpdate = ['super_admin', 'petugas_paket', 'kurir', 'pengurus_asrama'].includes(user.role);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Semua');
  const [showCreate, setShowCreate] = useState(false);
  const [showScan, setShowScan] = useState(false);
  const [scanInput, setScanInput] = useState('');

  // Form states
  const [trackingNumber, setTrackingNumber] = useState('');
  const [courierName, setCourierName] = useState('');
  const [senderName, setSenderName] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [studentId, setStudentId] = useState('');
  const [packageType, setPackageType] = useState('Pakaian & Kebutuhan');
  const [contentsNote, setContentsNote] = useState('');
  const [condition, setCondition] = useState<PackageCondition>('Baik');
  const [conditionNotes, setConditionNotes] = useState('');
  const [storageLocationCode, setStorageLocationCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  // Detail / QR / Timeline modal
  const [selectedPkg, setSelectedPkg] = useState<PackageRecord | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [history, setHistory] = useState<PackageHistoryRecord[]>([]);
  const [loadingHist, setLoadingHist] = useState(false);
  const [newStatus, setNewStatus] = useState<PackageStatus>('Terverifikasi');
  const [newLoc, setNewLoc] = useState('');
  const [statusNote, setStatusNote] = useState('');

  useEffect(() => {
    if (!selectedPkg) {
      setQrDataUrl('');
      setHistory([]);
      return;
    }
    // QR contains ONLY opaque reference code & token (NO student PII!)
    const qrPayload = JSON.stringify({
      simlog: 1,
      no: selectedPkg.packageNumber,
      tok: selectedPkg.qrToken,
    });
    QRCode.toDataURL(qrPayload, {
      width: 220,
      margin: 1,
      color: { dark: '#243B64', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));

    setNewStatus(selectedPkg.status);
    setNewLoc(selectedPkg.storageLocationCode);
    setStatusNote('');
    setLoadingHist(true);
    listPackageHistory(selectedPkg.id)
      .then(setHistory)
      .catch(() => setHistory([]))
      .finally(() => setLoadingHist(false));
  }, [selectedPkg]);

  const courierOptions =
    couriers.length > 0
      ? couriers.map((c) => c.name)
      : ['JNE', 'J&T Express', 'SiCepat', 'Pos Indonesia', 'Anteraja', 'Pengiriman Langsung'];
  const rackOptions =
    racks.length > 0
      ? racks.filter((r) => !r.meta1 || r.meta1 === 'Paket').map((r) => r.code)
      : ['G1-R01-S01', 'G1-R01-S02', 'G1-R02-S05'];

  const filtered = packages.filter((p) => {
    const q = search.toLowerCase().trim();
    const matchText =
      !q ||
      p.packageNumber.toLowerCase().includes(q) ||
      p.trackingNumber.toLowerCase().includes(q) ||
      p.studentName.toLowerCase().includes(q) ||
      p.studentNis.toLowerCase().includes(q) ||
      p.qrToken.toLowerCase().includes(q);
    const matchStatus = statusFilter === 'Semua' || p.status === statusFilter;
    return matchText && matchStatus;
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    const student = students.find((s) => s.id === studentId);
    if (!student) {
      setFormErr('Pilih santri penerima terlebih dahulu.');
      return;
    }
    if (condition !== 'Baik' && !conditionNotes.trim()) {
      setFormErr('Catatan kondisi wajib diisi jika kemasan tidak dalam kondisi Baik.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await receivePackage(
        {
          trackingNumber: trackingNumber.trim() || 'LANGSUNG',
          courierName: courierName || courierOptions[0],
          senderName: senderName.trim(),
          senderPhone: senderPhone.trim(),
          student,
          packageType: packageType.trim(),
          contentsNote: contentsNote.trim(),
          condition,
          conditionNotes: conditionNotes.trim(),
          storageLocationCode: storageLocationCode || rackOptions[0],
        },
        user,
      );
      notify(`Paket ${created.packageNumber} berhasil dicatat. PIN Ambil: ${created.pickupPin}`, 'success');
      setShowCreate(false);
      setTrackingNumber('');
      setSenderName('');
      setSenderPhone('');
      setContentsNote('');
      setCondition('Baik');
      setConditionNotes('');
      setStudentId('');
      await onRefresh();
      setSelectedPkg(created);
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Gagal menyimpan paket.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async () => {
    if (!selectedPkg) return;
    setSubmitting(true);
    try {
      await updatePackageStatusOrLocation(
        selectedPkg,
        {
          status: newStatus,
          storageLocationCode: newLoc || selectedPkg.storageLocationCode,
          note: statusNote.trim() || `Pembaruan status ke ${newStatus}`,
          actionType: newLoc !== selectedPkg.storageLocationCode ? 'PINDAH_RAK' : 'UBAH_STATUS',
        },
        user,
      );
      notify(`Status paket ${selectedPkg.packageNumber} diperbarui.`, 'success');
      await onRefresh();
      setSelectedPkg(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memperbarui status.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleScanLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = scanInput.trim();
    if (!raw) return;
    let lookupToken = raw;
    try {
      const parsed = JSON.parse(raw);
      if (parsed.tok) lookupToken = parsed.tok;
      else if (parsed.no) lookupToken = parsed.no;
    } catch {
      // plain code
    }
    const found = packages.find(
      (p) =>
        p.qrToken.toLowerCase() === lookupToken.toLowerCase() ||
        p.packageNumber.toLowerCase() === lookupToken.toLowerCase() ||
        p.trackingNumber.toLowerCase() === lookupToken.toLowerCase(),
    );
    if (!found) {
      notify(`Paket dengan kode "${lookupToken}" tidak ditemukan.`, 'error');
      return;
    }
    setShowScan(false);
    setScanInput('');
    setSelectedPkg(found);
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-[#E3DDD0] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#8E959F] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor paket, resi, NIS, nama santri..."
              className={`${inputCls} pl-9`}
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={`${inputCls} sm:w-56`}
          >
            <option value="Semua">Semua Status</option>
            {PACKAGE_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setShowScan(true)} className={btnSecondaryCls}>
            <ScanLine className="w-4 h-4 text-[#243B64]" />
            <span>Pindai QR</span>
          </button>
          {canReceive && (
            <button
              type="button"
              onClick={() => {
                setCourierName(courierOptions[0]);
                setStorageLocationCode(rackOptions[0]);
                setShowCreate(true);
              }}
              className={btnPrimaryCls}
            >
              <Plus className="w-4 h-4" />
              <span>Terima Paket</span>
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#E3DDD0] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            title="Belum ada paket ditemukan"
            description="Catat paket masuk dari ekspedisi untuk menghasilkan nomor paket otomatis, QR Code label, dan notifikasi penerimaan."
            actionLabel={canReceive ? 'Terima Paket Pertama' : undefined}
            onAction={canReceive ? () => setShowCreate(true) : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F2F3F5] text-[#646B75] font-medium">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Nomor Paket</th>
                  <th className="px-4 py-3 whitespace-nowrap">Santri Penerima</th>
                  <th className="px-4 py-3 whitespace-nowrap">Ekspedisi & Resi</th>
                  <th className="px-4 py-3 whitespace-nowrap">Kondisi</th>
                  <th className="px-4 py-3 whitespace-nowrap">Lokasi Rak</th>
                  <th className="px-4 py-3 whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 whitespace-nowrap text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE2D3]">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F5F0E6]/45 transition-colors">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-mono font-semibold text-[#243B64]">{p.packageNumber}</p>
                      <p className="text-[11px] text-[#646B75] tabular-nums">{formatDateTime(p.receivedAt)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#30343B]">{p.studentName}</p>
                      <p className="text-[11px] text-[#646B75]">
                        NIS {p.studentNis} · {p.dormitoryName} ({p.roomName})
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="text-[#30343B]">{p.courierName}</p>
                      <p className="text-[11px] font-mono text-[#646B75]">{p.trackingNumber}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge status={p.condition} />
                    </td>
                    <td className="px-4 py-3 font-mono text-[#243B64] whitespace-nowrap">
                      {p.storageLocationCode}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedPkg(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-[#D8DCE2] text-[#243B64] hover:bg-[#243B64] hover:text-white transition-colors cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>Detail & QR</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Package Modal */}
      <Modal
        open={showCreate}
        title="Penerimaan Paket Masuk"
        subtitle="Nomor paket unik, token QR tanpa data pribadi, dan PIN pengambilan dibuat otomatis."
        onClose={() => setShowCreate(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formErr && <ErrorBanner message={formErr} onDismiss={() => setFormErr(null)} />}
          {students.length === 0 && (
            <ErrorBanner message="Belum ada data santri. Tambahkan santri terlebih dahulu di modul Data Santri sebelum menerima paket." />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className={labelCls}>Pilih Santri Penerima *</label>
              <select
                required
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className={inputCls}
              >
                <option value="">-- Pilih NIS / Nama Santri --</option>
                {students
                  .filter((s) => s.status === 'Aktif')
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nis} — {s.fullName} ({s.dormitoryName}, {s.roomName})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Ekspedisi / Pengiriman *</label>
              <select
                value={courierName}
                onChange={(e) => setCourierName(e.target.value)}
                className={inputCls}
              >
                {courierOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Nomor Resi Ekspedisi</label>
              <input
                type="text"
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder="Contoh: JNE1234567890"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Nama Pengirim *</label>
              <input
                required
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="Nama orang tua / pengirim"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Kontak Pengirim (Opsional)</label>
              <input
                type="text"
                value={senderPhone}
                onChange={(e) => setSenderPhone(e.target.value)}
                placeholder="08xxxxxxxxxx"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Jenis Paket *</label>
              <input
                required
                type="text"
                value={packageType}
                onChange={(e) => setPackageType(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Lokasi Rak Penyimpanan *</label>
              <select
                value={storageLocationCode}
                onChange={(e) => setStorageLocationCode(e.target.value)}
                className={inputCls}
              >
                {rackOptions.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Kondisi Paket *</label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as PackageCondition)}
                className={inputCls}
              >
                {PACKAGE_CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Keterangan Isi (jika diketahui)</label>
              <input
                type="text"
                value={contentsNote}
                onChange={(e) => setContentsNote(e.target.value)}
                placeholder="Misal: buku pelajaran & seragam"
                className={inputCls}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>
                Catatan Kondisi / Pemeriksaan {condition !== 'Baik' ? '*' : '(Opsional)'}
              </label>
              <textarea
                rows={2}
                value={conditionNotes}
                onChange={(e) => setConditionNotes(e.target.value)}
                placeholder="Dokumentasikan kerusakan atau catatan khusus penerimaan..."
                className={inputCls}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#EAE2D3]">
            <button type="button" onClick={() => setShowCreate(false)} className={btnSecondaryCls}>
              Batal
            </button>
            <button type="submit" disabled={submitting || students.length === 0} className={btnPrimaryCls}>
              <Package className="w-4 h-4" />
              <span>{submitting ? 'Menyimpan...' : 'Simpan & Buat QR Label'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Scan QR Modal */}
      <Modal
        open={showScan}
        title="Pindai QR / Cari Kode Paket"
        subtitle="Arahkan scanner barcode/QR ke kolom di bawah atau masukkan nomor paket / token QR secara manual."
        onClose={() => setShowScan(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleScanLookup} className="space-y-4">
          <div>
            <label className={labelCls}>Kode QR / Nomor Paket / Resi</label>
            <input
              autoFocus
              type="text"
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder="PKT-2026-xxxxxx atau SLG-..."
              className={`${inputCls} font-mono`}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowScan(false)} className={btnSecondaryCls}>
              Batal
            </button>
            <button type="submit" className={btnPrimaryCls}>
              Cari Paket
            </button>
          </div>
        </form>
      </Modal>

      {/* Package Detail, Printable QR Label & Timeline Modal */}
      <Modal
        open={!!selectedPkg}
        title={selectedPkg ? `Detail Paket · ${selectedPkg.packageNumber}` : ''}
        subtitle={selectedPkg ? `${selectedPkg.studentName} · ${selectedPkg.dormitoryName} (${selectedPkg.roomName})` : ''}
        onClose={() => setSelectedPkg(null)}
        maxWidth="max-w-3xl"
      >
        {selectedPkg && (
          <div className="space-y-6">
            {/* Printable QR Label Zone */}
            <div className="print-area bg-[#F5F0E6]/60 border border-[#E3DDD0] rounded-xl p-5 flex flex-col sm:flex-row items-center gap-5">
              <div className="bg-white p-2.5 rounded-xl border border-[#D8DCE2] shrink-0">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt={`QR Paket ${selectedPkg.packageNumber}`} className="w-32 h-32" />
                ) : (
                  <div className="w-32 h-32 flex items-center justify-center text-[11px] text-[#646B75]">
                    Memuat QR...
                  </div>
                )}
              </div>
              <div className="flex-1 text-center sm:text-left space-y-1.5">
                <p className="text-[11px] font-medium text-[#9D7F47]">SIMLOG PESANTREN · LABEL PAKET</p>
                <p className="text-xl font-mono font-bold text-[#243B64]">{selectedPkg.packageNumber}</p>
                <p className="text-xs text-[#30343B]">
                  Penerima: <strong>{selectedPkg.studentName}</strong> ({selectedPkg.dormitoryName} · {selectedPkg.roomName})
                </p>
                <div className="flex flex-wrap justify-center sm:justify-start gap-x-4 gap-y-1 text-[11px] text-[#646B75] pt-1">
                  <span>Rak: <strong className="font-mono text-[#243B64]">{selectedPkg.storageLocationCode}</strong></span>
                  <span>Ekspedisi: <strong>{selectedPkg.courierName}</strong></span>
                  <span>PIN Ambil: <strong className="font-mono text-[#243B64]">{selectedPkg.pickupPin}</strong></span>
                </div>
                <p className="text-[10px] text-[#8E959F] pt-1">
                  Token QR terenkripsi ({selectedPkg.qrToken}) tidak memuat data pribadi santri secara langsung.
                </p>
                <div className="pt-2 no-print">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className={btnGoldCls}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Cetak Label QR</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Metadata summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-[#F2F3F5]/70">
                <p className="text-[11px] text-[#646B75]">Status</p>
                <div className="mt-1"><StatusBadge status={selectedPkg.status} /></div>
              </div>
              <div className="p-3 rounded-lg bg-[#F2F3F5]/70">
                <p className="text-[11px] text-[#646B75]">Kondisi</p>
                <div className="mt-1"><StatusBadge status={selectedPkg.condition} /></div>
              </div>
              <div className="p-3 rounded-lg bg-[#F2F3F5]/70">
                <p className="text-[11px] text-[#646B75]">Pengirim</p>
                <p className="mt-1 font-medium text-[#30343B]">{selectedPkg.senderName}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#F2F3F5]/70">
                <p className="text-[11px] text-[#646B75]">Nomor Resi</p>
                <p className="mt-1 font-mono text-[#30343B] truncate">{selectedPkg.trackingNumber}</p>
              </div>
            </div>

            {/* Update Status / Storage Location */}
            {canUpdate && (!selectedPkg.isTerminal || user.role === 'super_admin') && (
              <div className="border border-[#E3DDD0] rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-heading font-semibold text-[#243B64]">
                  <MapPin className="w-4 h-4 text-[#C6A66B]" />
                  <span>Perbarui Status & Lokasi Penyimpanan</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className={labelCls}>Status Baru</label>
                    <select
                      value={newStatus}
                      onChange={(e) => setNewStatus(e.target.value as PackageStatus)}
                      className={inputCls}
                    >
                      {PACKAGE_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Kode Rak</label>
                    <select
                      value={newLoc}
                      onChange={(e) => setNewLoc(e.target.value)}
                      className={inputCls}
                    >
                      {Array.from(new Set([...rackOptions, selectedPkg.storageLocationCode])).map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Catatan Perubahan</label>
                    <input
                      type="text"
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                      placeholder="Alasan / keterangan"
                      className={inputCls}
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleUpdateStatus}
                    className={btnPrimaryCls}
                  >
                    {submitting ? 'Menyimpan...' : 'Simpan Perubahan'}
                  </button>
                </div>
              </div>
            )}

            {/* Timeline History */}
            <div>
              <div className="flex items-center gap-2 text-xs font-heading font-semibold text-[#243B64] mb-3">
                <History className="w-4 h-4 text-[#C6A66B]" />
                <span>Timeline Perjalanan Paket</span>
              </div>
              {loadingHist ? (
                <p className="text-xs text-[#646B75]">Memuat riwayat...</p>
              ) : history.length === 0 ? (
                <p className="text-xs text-[#646B75]">Belum ada entri riwayat tambahan.</p>
              ) : (
                <div className="space-y-2.5 border-l border-[#E3DDD0] pl-4 ml-2">
                  {history.map((h) => (
                    <div key={h.id} className="relative pb-2 text-xs">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#243B64] border-2 border-[#F5F0E6] absolute -left-[21px] top-1" />
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-semibold text-[#243B64]">{h.newStatus}</span>
                        <span className="text-[#8E959F]">·</span>
                        <span className="font-mono text-[11px] text-[#9D7F47]">{h.locationCode}</span>
                        <span className="text-[#8E959F]">·</span>
                        <span className="text-[11px] text-[#646B75] tabular-nums">{formatDateTime(h.createdAt)}</span>
                      </div>
                      <p className="text-[#30343B] mt-0.5">{h.note}</p>
                      <p className="text-[11px] text-[#646B75]">Petugas: {h.actorName}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
