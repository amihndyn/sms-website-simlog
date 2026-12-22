import React, { useState } from 'react';
import { MapPin, CheckCircle2, ArrowRightLeft, Lock, Search } from 'lucide-react';
import {
  type MasterRefRecord,
  type PackageRecord,
  type UserProfile,
  formatDateTime,
} from '../../types/simlog';
import { handoverPackage, updatePackageStatusOrLocation } from '../../services/simlogDb';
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

export function StorageView({
  user,
  packages,
  racks,
  onRefresh,
  notify,
}: {
  user: UserProfile;
  packages: PackageRecord[];
  racks: MasterRefRecord[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const activePkgs = packages.filter((p) => !p.isTerminal);
  const allRackCodes = Array.from(
    new Set([
      ...racks.map((r) => r.code),
      ...activePkgs.map((p) => p.storageLocationCode),
    ]),
  ).sort();

  const [movingPkg, setMovingPkg] = useState<PackageRecord | null>(null);
  const [targetRack, setTargetRack] = useState('');
  const [moveNote, setMoveNote] = useState('');
  const [saving, setSaving] = useState(false);

  const canMove = ['super_admin', 'petugas_paket', 'kurir', 'pengurus_asrama'].includes(user.role);

  const handleMove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movingPkg || !targetRack) return;
    setSaving(true);
    try {
      await updatePackageStatusOrLocation(
        movingPkg,
        {
          status: movingPkg.status,
          storageLocationCode: targetRack,
          note: moveNote.trim() || `Dipindahkan dari ${movingPkg.storageLocationCode} ke ${targetRack}`,
          actionType: 'PINDAH_RAK',
        },
        user,
      );
      notify(`Paket ${movingPkg.packageNumber} dipindahkan ke ${targetRack}.`, 'success');
      setMovingPkg(null);
      setMoveNote('');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memindahkan paket.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E3DDD0] rounded-xl p-4 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-heading font-semibold text-[#243B64]">
            Peta Rak & Slot Penyimpanan
          </h3>
          <p className="text-xs text-[#646B75]">
            Setiap perpindahan lokasi otomatis tercatat pada timeline histori paket.
          </p>
        </div>
        <span className="text-xs font-mono text-[#243B64] tabular-nums">
          {activePkgs.length} paket aktif · {allRackCodes.length} lokasi
        </span>
      </div>

      {allRackCodes.length === 0 ? (
        <div className="bg-white border border-[#E3DDD0] rounded-xl">
          <EmptyState
            title="Belum ada lokasi penyimpanan"
            description="Tambahkan kode rak (mis. G1-R02-S05) di menu Data Master atau muat master data awal."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {allRackCodes.map((code) => {
            const refInfo = racks.find((r) => r.code === code);
            const items = activePkgs.filter((p) => p.storageLocationCode === code);
            return (
              <div key={code} className="bg-white border border-[#E3DDD0] rounded-xl overflow-hidden flex flex-col">
                <div className="px-4 py-3 bg-[#F5F0E6]/70 border-b border-[#EAE2D3] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#243B64]" />
                    <span className="font-mono font-semibold text-xs text-[#243B64]">{code}</span>
                  </div>
                  <span className="text-[11px] font-medium text-[#646B75] tabular-nums">
                    {items.length} paket
                  </span>
                </div>
                <div className="p-4 flex-1 space-y-2">
                  {refInfo?.name && (
                    <p className="text-[11px] text-[#646B75] pb-1">{refInfo.name}</p>
                  )}
                  {items.length === 0 ? (
                    <p className="text-xs text-[#8E959F] italic py-3">Slot kosong tersedia.</p>
                  ) : (
                    items.map((p) => (
                      <div
                        key={p.id}
                        className="p-2.5 rounded-lg bg-[#F2F3F5]/75 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-mono font-semibold text-[#243B64] truncate">
                            {p.packageNumber}
                          </p>
                          <p className="text-[11px] text-[#30343B] truncate">{p.studentName}</p>
                        </div>
                        {canMove && (
                          <button
                            type="button"
                            onClick={() => {
                              setMovingPkg(p);
                              setTargetRack(code);
                            }}
                            className="p-1.5 rounded-md border border-[#D8DCE2] bg-white text-[#243B64] hover:bg-[#243B64] hover:text-white transition-colors cursor-pointer shrink-0"
                            title="Pindah Rak"
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={!!movingPkg}
        title="Pindahkan Lokasi Penyimpanan"
        subtitle={movingPkg ? `${movingPkg.packageNumber} · Saat ini di ${movingPkg.storageLocationCode}` : ''}
        onClose={() => setMovingPkg(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleMove} className="space-y-4">
          <div>
            <label className={labelCls}>Pilih Rak Tujuan *</label>
            <select
              value={targetRack}
              onChange={(e) => setTargetRack(e.target.value)}
              className={inputCls}
            >
              {allRackCodes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Catatan Pemindahan</label>
            <textarea
              rows={2}
              value={moveNote}
              onChange={(e) => setMoveNote(e.target.value)}
              placeholder="Alasan pemindahan slot..."
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setMovingPkg(null)} className={btnSecondaryCls}>
              Batal
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Memindahkan...' : 'Simpan Perpindahan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function HandoverView({
  user,
  packages,
  onRefresh,
  notify,
}: {
  user: UserProfile;
  packages: PackageRecord[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<PackageRecord | null>(null);
  const [method, setMethod] = useState('Diambil langsung oleh santri');
  const [recipientName, setRecipientName] = useState('');
  const [pinEntered, setPinEntered] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const readyPackages = packages.filter((p) => {
    const q = search.toLowerCase().trim();
    const match =
      !q ||
      p.packageNumber.toLowerCase().includes(q) ||
      p.studentName.toLowerCase().includes(q) ||
      p.studentNis.toLowerCase().includes(q);
    return !p.isTerminal && match;
  });

  const completedPackages = packages.filter((p) => p.isTerminal).slice(0, 12);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setErr(null);
    setSubmitting(true);
    try {
      await handoverPackage(
        selected,
        {
          method,
          recipientName: recipientName.trim() || selected.studentName,
          pinEntered: pinEntered.trim(),
          note: note.trim(),
        },
        user,
      );
      notify(`Serah terima ${selected.packageNumber} berhasil diselesaikan & dikunci.`, 'success');
      setSelected(null);
      setPinEntered('');
      setNote('');
      await onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Serah terima gagal.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E3DDD0] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EAE2D3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-heading font-semibold text-[#243B64]">
              Antrean Penyerahan & Distribusi Paket
            </h3>
            <p className="text-[11px] text-[#646B75]">
              Wajib verifikasi PIN pengambilan. Paket yang telah diserahkan terkunci otomatis agar
              tidak dapat diserahkan ganda.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#8E959F] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor paket / nama santri..."
              className={`${inputCls} pl-9`}
            />
          </div>
        </div>
        {readyPackages.length === 0 ? (
          <EmptyState
            title="Tidak ada paket menunggu penyerahan"
            description="Semua paket sudah diserahkan atau belum ada paket baru yang dicatat."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F2F3F5] text-[#646B75] font-medium">
                <tr>
                  <th className="px-4 py-3">Nomor Paket</th>
                  <th className="px-4 py-3">Santri</th>
                  <th className="px-4 py-3">Lokasi Rak</th>
                  <th className="px-4 py-3">PIN Ambil</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Proses</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE2D3]">
                {readyPackages.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F5F0E6]/45">
                    <td className="px-4 py-3 font-mono font-semibold text-[#243B64] whitespace-nowrap">
                      {p.packageNumber}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#30343B]">{p.studentName}</p>
                      <p className="text-[11px] text-[#646B75]">{p.dormitoryName} · {p.roomName}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[#30343B] whitespace-nowrap">{p.storageLocationCode}</td>
                    <td className="px-4 py-3 font-mono text-[#9D7F47] whitespace-nowrap">{p.pickupPin}</td>
                    <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={p.status} /></td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setSelected(p);
                          setRecipientName(p.studentName);
                          setErr(null);
                        }}
                        className={btnGoldCls}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Serahkan</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Completed / Locked Handovers */}
      <div className="bg-white border border-[#E3DDD0] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EAE2D3] flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#243B64]" />
          <h3 className="text-sm font-heading font-semibold text-[#243B64]">
            Riwayat Serah Terima Terkunci
          </h3>
        </div>
        {completedPackages.length === 0 ? (
          <p className="text-xs text-[#646B75] p-5">Belum ada bukti serah terima selesai.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F2F3F5] text-[#646B75] font-medium">
                <tr>
                  <th className="px-4 py-3">Nomor Paket</th>
                  <th className="px-4 py-3">Penerima Aktual</th>
                  <th className="px-4 py-3">Metode</th>
                  <th className="px-4 py-3">Petugas Penyerah</th>
                  <th className="px-4 py-3">Waktu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE2D3]">
                {completedPackages.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono font-medium text-[#243B64] whitespace-nowrap">{p.packageNumber}</td>
                    <td className="px-4 py-3 text-[#30343B]">{p.handoverRecipientName || p.studentName}</td>
                    <td className="px-4 py-3 text-[#646B75]">{p.handoverMethod || '—'}</td>
                    <td className="px-4 py-3 text-[#646B75]">{p.handoverByName || '—'}</td>
                    <td className="px-4 py-3 text-[#646B75] tabular-nums whitespace-nowrap">
                      {formatDateTime(p.handoverAt || p.updatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Handover Verification Modal */}
      <Modal
        open={!!selected}
        title={selected ? `Verifikasi Serah Terima · ${selected.packageNumber}` : ''}
        subtitle={selected ? `Santri: ${selected.studentName} · ${selected.dormitoryName}` : ''}
        onClose={() => setSelected(null)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {err && <ErrorBanner message={err} onDismiss={() => setErr(null)} />}
          <div>
            <label className={labelCls}>Metode Penyerahan *</label>
            <select value={method} onChange={(e) => setMethod(e.target.value)} className={inputCls}>
              <option>Diambil langsung oleh santri</option>
              <option>Diserahkan melalui pengurus asrama</option>
              <option>Diantarkan oleh petugas distribusi</option>
              <option>Diserahkan kepada wali terotorisasi</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Nama Penerima Aktual *</label>
            <input
              required
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>PIN / Kode Pengambilan *</label>
            <input
              required
              type="text"
              value={pinEntered}
              onChange={(e) => setPinEntered(e.target.value)}
              placeholder="Masukkan 6 digit PIN verifikasi"
              className={`${inputCls} font-mono tracking-widest`}
            />
          </div>
          <div>
            <label className={labelCls}>Catatan / Konfirmasi Bukti Serah Terima</label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Misal: KTP/Kartu Santri diperiksa, kondisi baik."
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#EAE2D3]">
            <button type="button" onClick={() => setSelected(null)} className={btnSecondaryCls}>
              Batal
            </button>
            <button type="submit" disabled={submitting} className={btnPrimaryCls}>
              {submitting ? 'Memproses...' : 'Konfirmasi & Kunci Serah Terima'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
