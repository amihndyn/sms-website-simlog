import React, { useState } from 'react';
import { Plus, ShoppingCart, MessageSquareWarning } from 'lucide-react';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  type ComplaintCategory,
  type ComplaintRecord,
  type ComplaintStatus,
  type InventoryItemRecord,
  type MasterRefRecord,
  type PurchaseOrderRecord,
  type UserProfile,
  formatCurrency,
  formatDateTime,
} from '../../types/simlog';
import {
  createComplaint,
  createPurchaseOrder,
  receivePurchaseOrderGoods,
  updateComplaint,
  updatePOStatus,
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

export function ProcurementView({
  user,
  purchaseOrders,
  inventory,
  suppliers,
  onRefresh,
  notify,
}: {
  user: UserProfile;
  purchaseOrders: PurchaseOrderRecord[];
  inventory: InventoryItemRecord[];
  suppliers: MasterRefRecord[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const canCreate = ['super_admin', 'petugas_gudang', 'pimpinan'].includes(user.role);
  const canApprove = user.role === 'super_admin' || user.role === 'pimpinan';
  const canReceive = user.role === 'super_admin' || user.role === 'petugas_gudang';

  const [showCreate, setShowCreate] = useState(false);
  const [receivePO, setReceivePO] = useState<PurchaseOrderRecord | null>(null);
  const [actualQty, setActualQty] = useState('1');
  const [recvCond, setRecvCond] = useState('Baik & Sesuai PO');
  const [recvNote, setRecvNote] = useState('');
  const [saving, setSaving] = useState(false);

  const [supplierName, setSupplierName] = useState(suppliers[0]?.name || '');
  const [itemId, setItemId] = useState(inventory[0]?.id || '');
  const [orderedQty, setOrderedQty] = useState('10');
  const [unitPrice, setUnitPrice] = useState('0');
  const [notes, setNotes] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const item = inventory.find((i) => i.id === itemId);
    if (!item) {
      notify('Pilih barang yang akan diadakan.', 'error');
      return;
    }
    setSaving(true);
    try {
      await createPurchaseOrder(
        {
          supplierName: supplierName.trim() || item.supplierName || 'Supplier Umum',
          item,
          orderedQty: Number(orderedQty) || 1,
          unitPrice: Number(unitPrice) || item.unitPrice || 0,
          notes: notes.trim(),
        },
        user,
      );
      notify('Purchase Order berhasil dibuat.', 'success');
      setShowCreate(false);
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat PO.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receivePO) return;
    setSaving(true);
    try {
      await receivePurchaseOrderGoods(receivePO, Number(actualQty) || 0, recvCond, recvNote, user);
      notify(`Penerimaan ${receivePO.poNumber} berhasil dicatat & stok bertambah.`, 'success');
      setReceivePO(null);
      setRecvNote('');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menerima barang PO.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E3DDD0] rounded-xl p-4 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-heading font-semibold text-[#243B64]">Pengadaan Barang & Purchase Order</h3>
          <p className="text-xs text-[#646B75]">Stok gudang hanya bertambah setelah penerimaan barang PO dikonfirmasi.</p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => {
              if (!itemId && inventory[0]) {
                setItemId(inventory[0].id);
                setUnitPrice(String(inventory[0].unitPrice || 0));
              }
              setShowCreate(true);
            }}
            className={btnPrimaryCls}
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Buat PO Baru</span>
          </button>
        )}
      </div>

      <div className="bg-white border border-[#E3DDD0] rounded-xl overflow-hidden">
        {purchaseOrders.length === 0 ? (
          <EmptyState title="Belum ada pesanan pembelian" description="Buat Purchase Order untuk pengadaan stok gudang dari supplier terdaftar." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F2F3F5] text-[#646B75] font-medium">
                <tr>
                  <th className="px-4 py-3">Nomor PO</th>
                  <th className="px-4 py-3">Supplier & Barang</th>
                  <th className="px-4 py-3 text-right">Dipesan / Diterima</th>
                  <th className="px-4 py-3 text-right">Total Biaya</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE2D3]">
                {purchaseOrders.map((po) => (
                  <tr key={po.id} className="hover:bg-[#F5F0E6]/45">
                    <td className="px-4 py-3 font-mono font-semibold text-[#243B64] whitespace-nowrap">{po.poNumber}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#30343B]">{po.itemName}</p>
                      <p className="text-[11px] text-[#646B75]">{po.supplierName}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {po.orderedQty} / <strong>{po.receivedQty}</strong> {po.unit}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">{formatCurrency(po.totalCost)}</td>
                    <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={po.status} /></td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {canApprove && po.status === 'Menunggu Persetujuan' && (
                          <>
                            <button type="button" onClick={() => updatePOStatus(po, 'Disetujui', user).then(() => onRefresh())} className={btnPrimaryCls}>Setujui</button>
                            <button type="button" onClick={() => updatePOStatus(po, 'Ditolak', user).then(() => onRefresh())} className={btnSecondaryCls}>Tolak</button>
                          </>
                        )}
                        {canReceive && ['Disetujui', 'Dipesan', 'Diterima Sebagian'].includes(po.status) && (
                          <button
                            type="button"
                            onClick={() => {
                              setReceivePO(po);
                              setActualQty(String(Math.max(1, po.orderedQty - po.receivedQty)));
                            }}
                            className={btnGoldCls}
                          >
                            Terima Barang
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={showCreate} title="Buat Purchase Order" onClose={() => setShowCreate(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className={labelCls}>Barang *</label>
              <select
                required
                value={itemId}
                onChange={(e) => {
                  setItemId(e.target.value);
                  const it = inventory.find((x) => x.id === e.target.value);
                  if (it) setUnitPrice(String(it.unitPrice || 0));
                }}
                className={inputCls}
              >
                <option value="">-- Pilih barang inventaris --</option>
                {inventory.map((i) => <option key={i.id} value={i.id}>{i.code} — {i.name}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Nama Supplier *</label>
              <input required type="text" value={supplierName} onChange={(e) => setSupplierName(e.target.value)} list="supplier-list" className={inputCls} />
              <datalist id="supplier-list">{suppliers.map((s) => <option key={s.id} value={s.name} />)}</datalist>
            </div>
            <div>
              <label className={labelCls}>Jumlah Pesanan *</label>
              <input required type="number" min={1} value={orderedQty} onChange={(e) => setOrderedQty(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Harga Satuan (IDR) *</label>
              <input required type="number" min={0} value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} className={inputCls} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Catatan PO</label>
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} />
            </div>
          </div>
          <p className="text-xs font-mono text-[#243B64] text-right">
            Estimasi Total: <strong>{formatCurrency((Number(orderedQty) || 0) * (Number(unitPrice) || 0))}</strong>
          </p>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#EAE2D3]">
            <button type="button" onClick={() => setShowCreate(false)} className={btnSecondaryCls}>Batal</button>
            <button type="submit" disabled={saving || inventory.length === 0} className={btnPrimaryCls}>Simpan PO</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!receivePO} title={receivePO ? `Penerimaan Barang · ${receivePO.poNumber}` : ''} onClose={() => setReceivePO(null)} maxWidth="max-w-md">
        <form onSubmit={handleReceive} className="space-y-4">
          <div>
            <label className={labelCls}>Jumlah Diterima Aktual *</label>
            <input required type="number" min={1} value={actualQty} onChange={(e) => setActualQty(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Kondisi Barang</label>
            <input type="text" value={recvCond} onChange={(e) => setRecvCond(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Catatan Penerimaan</label>
            <textarea rows={2} value={recvNote} onChange={(e) => setRecvNote(e.target.value)} className={inputCls} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReceivePO(null)} className={btnSecondaryCls}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>Konfirmasi Masuk Stok</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function ComplaintsView({
  user,
  complaints,
  onRefresh,
  notify,
}: {
  user: UserProfile;
  complaints: ComplaintRecord[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const canHandle = ['super_admin', 'petugas_paket', 'kurir', 'pengurus_asrama', 'pimpinan'].includes(user.role);
  const [showCreate, setShowCreate] = useState(false);
  const [selected, setSelected] = useState<ComplaintRecord | null>(null);
  const [pkgNo, setPkgNo] = useState('');
  const [category, setCategory] = useState<ComplaintCategory>(COMPLAINT_CATEGORIES[0]);
  const [desc, setDesc] = useState('');
  const [updStatus, setUpdStatus] = useState<ComplaintStatus>('Sedang Ditinjau');
  const [respNote, setRespNote] = useState('');
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await createComplaint({ packageNumber: pkgNo.trim(), category, description: desc.trim() }, user);
      notify('Pengaduan berhasil dikirim dan dicatat.', 'success');
      setShowCreate(false);
      setPkgNo('');
      setDesc('');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mengirim pengaduan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      await updateComplaint(selected.id, updStatus, respNote.trim(), user);
      notify(`Pengaduan ${selected.ticketNumber} diperbarui.`, 'success');
      setSelected(null);
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memperbarui pengaduan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E3DDD0] rounded-xl p-4 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-heading font-semibold text-[#243B64]">Pengaduan Paket & Logistik</h3>
          <p className="text-xs text-[#646B75]">Laporkan paket rusak, tertukar, terlambat, atau kendala distribusi.</p>
        </div>
        <button type="button" onClick={() => setShowCreate(true)} className={btnPrimaryCls}>
          <Plus className="w-4 h-4" />
          <span>Buat Pengaduan</span>
        </button>
      </div>

      <div className="bg-white border border-[#E3DDD0] rounded-xl overflow-hidden">
        {complaints.length === 0 ? (
          <EmptyState title="Tidak ada pengaduan aktif" description="Seluruh layanan paket dan distribusi saat ini berjalan tanpa tiket pengaduan." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F2F3F5] text-[#646B75] font-medium">
                <tr>
                  <th className="px-4 py-3">Tiket</th>
                  <th className="px-4 py-3">Nomor Paket</th>
                  <th className="px-4 py-3">Pelapor & Kategori</th>
                  <th className="px-4 py-3">Deskripsi & Tanggapan</th>
                  <th className="px-4 py-3">Status</th>
                  {canHandle && <th className="px-4 py-3 text-right">Tindak</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE2D3]">
                {complaints.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F5F0E6]/45">
                    <td className="px-4 py-3 font-mono font-semibold text-[#243B64] whitespace-nowrap">
                      {c.ticketNumber}
                      <div className="text-[11px] font-sans font-normal text-[#646B75] tabular-nums">{formatDateTime(c.createdAt)}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[#30343B] whitespace-nowrap">{c.packageNumber}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#30343B]">{c.reporterName}</p>
                      <p className="text-[11px] text-[#9E3A3A]">{c.category}</p>
                    </td>
                    <td className="px-4 py-3 max-w-sm">
                      <p className="text-[#30343B]">{c.description}</p>
                      {c.responseNote && (
                        <p className="text-[11px] text-[#243B64] mt-1">Tanggapan: {c.responseNote}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={c.status} /></td>
                    {canHandle && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setSelected(c);
                            setUpdStatus(c.status);
                            setRespNote(c.responseNote || '');
                          }}
                          className={btnSecondaryCls}
                        >
                          <MessageSquareWarning className="w-3.5 h-3.5" /> Tindak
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

      <Modal open={showCreate} title="Buat Tiket Pengaduan" onClose={() => setShowCreate(false)} maxWidth="max-w-md">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className={labelCls}>Nomor Paket *</label>
            <input required type="text" value={pkgNo} onChange={(e) => setPkgNo(e.target.value)} placeholder="PKT-2026-xxxxxx" className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Kategori Keluhan *</label>
            <select value={category} onChange={(e) => setCategory(e.target.value as ComplaintCategory)} className={inputCls}>
              {COMPLAINT_CATEGORIES.map((k) => <option key={k}>{k}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Deskripsi Lengkap *</label>
            <textarea required rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} className={inputCls} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className={btnSecondaryCls}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>Kirim Pengaduan</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!selected} title={selected ? `Tindak Lanjut · ${selected.ticketNumber}` : ''} onClose={() => setSelected(null)} maxWidth="max-w-md">
        <div className="space-y-4">
          <div>
            <label className={labelCls}>Status Penanganan</label>
            <select value={updStatus} onChange={(e) => setUpdStatus(e.target.value as ComplaintStatus)} className={inputCls}>
              {COMPLAINT_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Tanggapan Petugas</label>
            <textarea rows={3} value={respNote} onChange={(e) => setRespNote(e.target.value)} className={inputCls} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSelected(null)} className={btnSecondaryCls}>Batal</button>
            <button type="button" disabled={saving} onClick={handleUpdate} className={btnPrimaryCls}>Simpan Tanggapan</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
