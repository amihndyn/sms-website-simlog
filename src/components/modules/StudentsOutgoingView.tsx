import React, { useState } from 'react';
import { Plus, Search, Download, Send, Edit3 } from 'lucide-react';
import {
  OUTGOING_STATUSES,
  type MasterRefRecord,
  type OutgoingPackageRecord,
  type OutgoingStatus,
  type StudentRecord,
  type UserProfile,
  formatCurrency,
} from '../../types/simlog';
import {
  createOutgoingPackage,
  exportToCsv,
  saveStudent,
  updateOutgoingStatus,
} from '../../services/simlogDb';
import {
  EmptyState,
  ErrorBanner,
  Modal,
  StatusBadge,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
  labelCls,
} from '../ui/Primitives';

export function StudentsView({
  user,
  students,
  dormitories,
  onRefresh,
  notify,
}: {
  user: UserProfile;
  students: StudentRecord[];
  dormitories: MasterRefRecord[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const canEdit = ['super_admin', 'petugas_paket', 'pengurus_asrama'].includes(user.role);
  const [search, setSearch] = useState('');
  const [dormFilter, setDormFilter] = useState('Semua');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<StudentRecord | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [nis, setNis] = useState('');
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<'Putra' | 'Putri'>('Putra');
  const [grade, setGrade] = useState('');
  const [dormitoryName, setDormitoryName] = useState('');
  const [roomName, setRoomName] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [ownerUid, setOwnerUid] = useState('');
  const [status, setStatus] = useState<StudentRecord['status']>('Aktif');

  const dormOptions = Array.from(
    new Set([
      ...dormitories.map((d) => d.name),
      ...students.map((s) => s.dormitoryName),
    ]),
  ).filter(Boolean);

  const openForm = (s?: StudentRecord) => {
    setErr(null);
    if (s) {
      setEditing(s);
      setNis(s.nis);
      setFullName(s.fullName);
      setGender(s.gender);
      setGrade(s.grade);
      setDormitoryName(s.dormitoryName);
      setRoomName(s.roomName);
      setParentName(s.parentName);
      setParentPhone(s.parentPhone);
      setOwnerUid(s.ownerUid || '');
      setStatus(s.status);
    } else {
      setEditing(null);
      setNis('');
      setFullName('');
      setGender('Putra');
      setGrade('');
      setDormitoryName(dormOptions[0] || '');
      setRoomName('');
      setParentName('');
      setParentPhone('');
      setOwnerUid('');
      setStatus('Aktif');
    }
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSaving(true);
    try {
      await saveStudent(
        {
          nis: nis.trim(),
          fullName: fullName.trim(),
          gender,
          grade: grade.trim(),
          dormitoryName: dormitoryName.trim(),
          roomName: roomName.trim(),
          parentName: parentName.trim(),
          parentPhone: parentPhone.trim(),
          ownerUid: ownerUid.trim(),
          status,
        },
        user,
        editing?.id,
      );
      notify(editing ? 'Data santri diperbarui.' : 'Data santri baru ditambahkan.', 'success');
      setShowModal(false);
      await onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Gagal menyimpan data santri.');
    } finally {
      setSaving(false);
    }
  };

  const filtered = students.filter((s) => {
    const q = search.toLowerCase().trim();
    const matchText =
      !q ||
      s.nis.toLowerCase().includes(q) ||
      s.fullName.toLowerCase().includes(q) ||
      s.parentName.toLowerCase().includes(q);
    const matchDorm = dormFilter === 'Semua' || s.dormitoryName === dormFilter;
    return matchText && matchDorm;
  });

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E3DDD0] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#8E959F] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari NIS, nama santri, atau orang tua..."
              className={`${inputCls} pl-9`}
            />
          </div>
          <select
            value={dormFilter}
            onChange={(e) => setDormFilter(e.target.value)}
            className={`${inputCls} sm:w-56`}
          >
            <option value="Semua">Semua Asrama</option>
            {dormOptions.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportToCsv(
                'data-santri-simlog.csv',
                ['NIS', 'Nama', 'Gender', 'Jenjang', 'Asrama', 'Kamar', 'Orang Tua', 'Status'],
                filtered.map((s) => [s.nis, s.fullName, s.gender, s.grade, s.dormitoryName, s.roomName, s.parentName, s.status]),
              )
            }
            className={btnSecondaryCls}
          >
            <Download className="w-4 h-4" />
            <span>Ekspor CSV</span>
          </button>
          {canEdit && (
            <button type="button" onClick={() => openForm()} className={btnPrimaryCls}>
              <Plus className="w-4 h-4" />
              <span>Tambah Santri</span>
            </button>
          )}
        </div>
      </div>

      <div className="bg-white border border-[#E3DDD0] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            title="Belum ada data santri"
            description="Tambahkan data santri agar dapat dipilih sebagai penerima paket dan terhubung ke asrama/kamar."
            actionLabel={canEdit ? 'Tambah Santri' : undefined}
            onAction={canEdit ? () => openForm() : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F2F3F5] text-[#646B75] font-medium">
                <tr>
                  <th className="px-4 py-3">NIS</th>
                  <th className="px-4 py-3">Nama Santri</th>
                  <th className="px-4 py-3">Asrama & Kamar</th>
                  <th className="px-4 py-3">Orang Tua / Wali</th>
                  <th className="px-4 py-3">Status</th>
                  {canEdit && <th className="px-4 py-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE2D3]">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F5F0E6]/45">
                    <td className="px-4 py-3 font-mono font-medium text-[#243B64] whitespace-nowrap">{s.nis}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#30343B]">{s.fullName}</p>
                      <p className="text-[11px] text-[#646B75]">{s.gender} · {s.grade}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-[#30343B]">{s.dormitoryName}</p>
                      <p className="text-[11px] text-[#646B75]">{s.roomName}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-[#30343B]">{s.parentName}</p>
                      <p className="text-[11px] font-mono text-[#646B75]">{s.parentPhone}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={s.status} /></td>
                    {canEdit && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openForm(s)}
                          className="p-1.5 rounded-lg border border-[#D8DCE2] text-[#243B64] hover:bg-[#243B64] hover:text-white transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={showModal}
        title={editing ? `Edit Data Santri · ${editing.nis}` : 'Tambah Santri Baru'}
        subtitle="Perubahan asrama/kamar tidak menghapus riwayat paket lama."
        onClose={() => setShowModal(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {err && <ErrorBanner message={err} onDismiss={() => setErr(null)} />}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>NIS *</label>
              <input required type="text" value={nis} onChange={(e) => setNis(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Nama Lengkap *</label>
              <input required type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Jenis Kelamin *</label>
              <select value={gender} onChange={(e) => setGender(e.target.value as 'Putra' | 'Putri')} className={inputCls}>
                <option value="Putra">Putra</option>
                <option value="Putri">Putri</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Kelas / Jenjang *</label>
              <input required type="text" value={grade} onChange={(e) => setGrade(e.target.value)} placeholder="Contoh: Kelas VIII MTs" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Asrama *</label>
              <input required type="text" value={dormitoryName} onChange={(e) => setDormitoryName(e.target.value)} list="dorm-list" className={inputCls} />
              <datalist id="dorm-list">
                {dormOptions.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>
            <div>
              <label className={labelCls}>Kamar *</label>
              <input required type="text" value={roomName} onChange={(e) => setRoomName(e.target.value)} placeholder="Contoh: Kamar 104" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Nama Orang Tua / Wali *</label>
              <input required type="text" value={parentName} onChange={(e) => setParentName(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Nomor WhatsApp Orang Tua *</label>
              <input required type="text" value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Status Santri</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as StudentRecord['status'])} className={inputCls}>
                <option value="Aktif">Aktif</option>
                <option value="Cuti">Cuti</option>
                <option value="Alumni">Alumni</option>
                <option value="Arsip">Arsip</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>UID Akun Portal Santri/Ortu (Opsional)</label>
              <input type="text" value={ownerUid} onChange={(e) => setOwnerUid(e.target.value)} placeholder="Tempel UID untuk akses portal" className={`${inputCls} font-mono`} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#EAE2D3]">
            <button type="button" onClick={() => setShowModal(false)} className={btnSecondaryCls}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>{saving ? 'Menyimpan...' : 'Simpan Data'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function OutgoingView({
  user,
  outgoing,
  couriers,
  onRefresh,
  notify,
}: {
  user: UserProfile;
  outgoing: OutgoingPackageRecord[];
  couriers: MasterRefRecord[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const canCreate = ['super_admin', 'petugas_paket', 'kurir'].includes(user.role);
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<OutgoingPackageRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [senderName, setSenderName] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [courierName, setCourierName] = useState(couriers[0]?.name || 'JNE');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [category, setCategory] = useState('Pengiriman Barang Santri');
  const [shippingDate, setShippingDate] = useState(new Date().toISOString().slice(0, 10));
  const [shippingCost, setShippingCost] = useState('0');
  const [note, setNote] = useState('');

  const [updStatus, setUpdStatus] = useState<OutgoingStatus>('Dalam Pengiriman');
  const [updResi, setUpdResi] = useState('');
  const [updNote, setUpdNote] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await createOutgoingPackage(
        {
          senderName: senderName.trim(),
          recipientName: recipientName.trim(),
          destinationAddress: destinationAddress.trim(),
          recipientPhone: recipientPhone.trim(),
          courierName,
          trackingNumber: trackingNumber.trim(),
          category,
          shippingDate,
          shippingCost: Number(shippingCost) || 0,
          status: 'Menunggu Persetujuan',
          note: note.trim(),
        },
        user,
      );
      notify('Paket keluar berhasil dicatat.', 'success');
      setShowCreate(false);
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan paket keluar.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await updateOutgoingStatus(editing.id, updStatus, updResi, updNote, user);
      notify(`Status paket keluar ${editing.packageNumber} diperbarui.`, 'success');
      setEditing(null);
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memperbarui status.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E3DDD0] rounded-xl p-4 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-heading font-semibold text-[#243B64]">Paket Keluar Pesantren</h3>
          <p className="text-xs text-[#646B75]">Pengiriman barang santri ke rumah, dokumen resmi, dan pengembalian.</p>
        </div>
        {canCreate && (
          <button type="button" onClick={() => setShowCreate(true)} className={btnPrimaryCls}>
            <Send className="w-4 h-4" />
            <span>Catat Paket Keluar</span>
          </button>
        )}
      </div>

      <div className="bg-white border border-[#E3DDD0] rounded-xl overflow-hidden">
        {outgoing.length === 0 ? (
          <EmptyState title="Belum ada pengiriman keluar" description="Catat dokumen atau barang yang dikirim keluar pesantren untuk memantau biaya dan resi." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F2F3F5] text-[#646B75] font-medium">
                <tr>
                  <th className="px-4 py-3">Nomor</th>
                  <th className="px-4 py-3">Pengirim → Penerima</th>
                  <th className="px-4 py-3">Ekspedisi & Resi</th>
                  <th className="px-4 py-3 text-right">Biaya</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE2D3]">
                {outgoing.map((o) => (
                  <tr key={o.id} className="hover:bg-[#F5F0E6]/45">
                    <td className="px-4 py-3 font-mono font-semibold text-[#243B64] whitespace-nowrap">
                      {o.packageNumber}
                      <div className="text-[11px] font-sans font-normal text-[#646B75] tabular-nums">{o.shippingDate}</div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#30343B]">{o.senderName} → {o.recipientName}</p>
                      <p className="text-[11px] text-[#646B75] truncate max-w-xs">{o.destinationAddress}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p>{o.courierName}</p>
                      <p className="text-[11px] font-mono text-[#646B75]">{o.trackingNumber || 'Belum ada resi'}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">{formatCurrency(o.shippingCost)}</td>
                    <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={o.status} /></td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(o);
                          setUpdStatus(o.status);
                          setUpdResi(o.trackingNumber);
                          setUpdNote(o.note || '');
                        }}
                        className={btnSecondaryCls}
                      >
                        Perbarui
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={showCreate} title="Catat Paket Keluar" onClose={() => setShowCreate(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Pengirim *</label>
              <input required type="text" value={senderName} onChange={(e) => setSenderName(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Penerima Tujuan *</label>
              <input required type="text" value={recipientName} onChange={(e) => setRecipientName(e.target.value)} className={inputCls} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Alamat Tujuan *</label>
              <textarea required rows={2} value={destinationAddress} onChange={(e) => setDestinationAddress(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Kontak Penerima *</label>
              <input required type="text" value={recipientPhone} onChange={(e) => setRecipientPhone(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Kategori Kiriman</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
                <option>Pengiriman Barang Santri</option>
                <option>Pengembalian Barang</option>
                <option>Dokumen Resmi</option>
                <option>Barang Operasional</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Ekspedisi</label>
              <select value={courierName} onChange={(e) => setCourierName(e.target.value)} className={inputCls}>
                {(couriers.length ? couriers.map((c) => c.name) : ['JNE', 'J&T Express', 'SiCepat', 'Pos Indonesia']).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Nomor Resi (Opsional)</label>
              <input type="text" value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Tanggal Kirim</label>
              <input type="date" value={shippingDate} onChange={(e) => setShippingDate(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Biaya Pengiriman (IDR)</label>
              <input type="number" min={0} value={shippingCost} onChange={(e) => setShippingCost(e.target.value)} className={inputCls} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Catatan</label>
              <input type="text" value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#EAE2D3]">
            <button type="button" onClick={() => setShowCreate(false)} className={btnSecondaryCls}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>{saving ? 'Menyimpan...' : 'Simpan Pengiriman'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!editing} title={editing ? `Perbarui · ${editing.packageNumber}` : ''} onClose={() => setEditing(null)} maxWidth="max-w-md">
        <div className="space-y-4">
          <div>
            <label className={labelCls}>Status</label>
            <select value={updStatus} onChange={(e) => setUpdStatus(e.target.value as OutgoingStatus)} className={inputCls}>
              {OUTGOING_STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Nomor Resi</label>
            <input type="text" value={updResi} onChange={(e) => setUpdResi(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Catatan</label>
            <textarea rows={2} value={updNote} onChange={(e) => setUpdNote(e.target.value)} className={inputCls} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className={btnSecondaryCls}>Batal</button>
            <button type="button" disabled={saving} onClick={handleUpdate} className={btnPrimaryCls}>Simpan</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
