import React, { useState } from 'react';
import {
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  ClipboardCheck,
  AlertTriangle,
  History,
} from 'lucide-react';
import {
  INVENTORY_CATEGORIES,
  type DistributionRequestRecord,
  type InventoryItemRecord,
  type InventoryTxRecord,
  type MasterRefRecord,
  type UserProfile,
  formatCurrency,
  formatDateTime,
} from '../../types/simlog';
import {
  createDistributionRequest,
  createInventoryItem,
  recordInventoryTransaction,
  updateDistributionRequestStatus,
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

export function InventoryView({
  user,
  inventory,
  transactions,
  suppliers,
  racks,
  onRefresh,
  notify,
}: {
  user: UserProfile;
  inventory: InventoryItemRecord[];
  transactions: InventoryTxRecord[];
  suppliers: MasterRefRecord[];
  racks: MasterRefRecord[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const canManage = user.role === 'super_admin' || user.role === 'petugas_gudang';
  const [tab, setTab] = useState<'items' | 'ledger'>('items');
  const [showAdd, setShowAdd] = useState(false);
  const [txItem, setTxItem] = useState<InventoryItemRecord | null>(null);
  const [txType, setTxType] = useState<InventoryTxRecord['type']>('MASUK');
  const [txQty, setTxQty] = useState('1');
  const [txRef, setTxRef] = useState('');
  const [txNote, setTxNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Add item form
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>(INVENTORY_CATEGORIES[0]);
  const [unit, setUnit] = useState('Pcs');
  const [initialStock, setInitialStock] = useState('0');
  const [minStock, setMinStock] = useState('5');
  const [loc, setLoc] = useState(racks.find((r) => r.meta1 === 'Gudang')?.code || 'G2-LOG-A01');
  const [unitPrice, setUnitPrice] = useState('0');
  const [supplierName, setSupplierName] = useState(suppliers[0]?.name || '');

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSaving(true);
    try {
      await createInventoryItem(
        {
          code: code.trim(),
          name: name.trim(),
          category,
          unit: unit.trim(),
          initialStock: Number(initialStock) || 0,
          minStock: Number(minStock) || 0,
          warehouseLocationCode: loc.trim() || 'G2-LOG-A01',
          unitPrice: Number(unitPrice) || 0,
          supplierName: supplierName.trim(),
        },
        user,
      );
      notify(`Barang ${name} berhasil ditambahkan ke inventaris.`, 'success');
      setShowAdd(false);
      setCode('');
      setName('');
      await onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Gagal menambah barang.');
    } finally {
      setSaving(false);
    }
  };

  const handleTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txItem) return;
    setErr(null);
    setSaving(true);
    try {
      await recordInventoryTransaction(
        {
          itemId: txItem.id,
          type: txType,
          qtyInput: Number(txQty),
          referenceCode: txRef.trim() || `${txType}-${Date.now().toString().slice(-5)}`,
          note: txNote.trim() || `Mutasi ${txType} oleh ${user.fullName}`,
        },
        user,
      );
      notify(`Transaksi ${txType} untuk ${txItem.name} berhasil dicatat.`, 'success');
      setTxItem(null);
      setTxQty('1');
      setTxRef('');
      setTxNote('');
      await onRefresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Transaksi stok gagal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E3DDD0] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#F2F3F5] rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setTab('items')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              tab === 'items' ? 'bg-white text-[#243B64] shadow-sm' : 'text-[#646B75] hover:text-[#30343B]'
            }`}
          >
            Stok Barang Gudang ({inventory.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('ledger')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              tab === 'ledger' ? 'bg-white text-[#243B64] shadow-sm' : 'text-[#646B75] hover:text-[#30343B]'
            }`}
          >
            Riwayat Mutasi Stok ({transactions.length})
          </button>
        </div>

        {canManage && (
          <button type="button" onClick={() => setShowAdd(true)} className={btnPrimaryCls}>
            <Plus className="w-4 h-4" />
            <span>Tambah Barang</span>
          </button>
        )}
      </div>

      {tab === 'items' ? (
        <div className="bg-white border border-[#E3DDD0] rounded-xl overflow-hidden">
          {inventory.length === 0 ? (
            <EmptyState
              title="Belum ada barang inventaris"
              description="Modul gudang terpisah dari paket pribadi santri. Tambahkan barang operasional pesantren di sini."
              actionLabel={canManage ? 'Tambah Barang Pertama' : undefined}
              onAction={canManage ? () => setShowAdd(true) : undefined}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F2F3F5] text-[#646B75] font-medium">
                  <tr>
                    <th className="px-4 py-3">Kode</th>
                    <th className="px-4 py-3">Nama Barang & Kategori</th>
                    <th className="px-4 py-3">Lokasi</th>
                    <th className="px-4 py-3 text-right">Stok</th>
                    <th className="px-4 py-3 text-right">Min</th>
                    <th className="px-4 py-3 text-right">Harga Satuan</th>
                    {canManage && <th className="px-4 py-3 text-right">Mutasi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE2D3]">
                  {inventory.map((item) => {
                    const isLow = item.stockQty <= item.minStock;
                    return (
                      <tr key={item.id} className="hover:bg-[#F5F0E6]/45">
                        <td className="px-4 py-3 font-mono font-medium text-[#243B64] whitespace-nowrap">
                          {item.code}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-[#30343B]">{item.name}</span>
                            {isLow && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#9E3A3A]">
                                <AlertTriangle className="w-3 h-3" /> Menipis
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#646B75]">{item.category} · {item.supplierName || 'Tanpa supplier'}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-[#30343B] whitespace-nowrap">
                          {item.warehouseLocationCode}
                        </td>
                        <td className={`px-4 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${isLow ? 'text-[#9E3A3A]' : 'text-[#243B64]'}`}>
                          {item.stockQty} {item.unit}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[#646B75] tabular-nums whitespace-nowrap">
                          {item.minStock}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[#30343B] tabular-nums whitespace-nowrap">
                          {formatCurrency(item.unitPrice)}
                        </td>
                        {canManage && (
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => { setTxItem(item); setTxType('MASUK'); setErr(null); }}
                                className="px-2 py-1 text-[11px] font-medium rounded-md border border-[#243B64]/30 text-[#243B64] hover:bg-[#243B64] hover:text-white transition-colors cursor-pointer"
                                title="Barang Masuk"
                              >
                                <ArrowDownLeft className="w-3.5 h-3.5 inline" /> Masuk
                              </button>
                              <button
                                type="button"
                                onClick={() => { setTxItem(item); setTxType('KELUAR'); setErr(null); }}
                                className="px-2 py-1 text-[11px] font-medium rounded-md border border-[#C6A66B]/60 text-[#7C602B] hover:bg-[#C6A66B] hover:text-[#1A2B49] transition-colors cursor-pointer"
                                title="Barang Keluar"
                              >
                                <ArrowUpRight className="w-3.5 h-3.5 inline" /> Keluar
                              </button>
                              <button
                                type="button"
                                onClick={() => { setTxItem(item); setTxType('OPNAME'); setTxQty(String(item.stockQty)); setErr(null); }}
                                className="px-2 py-1 text-[11px] font-medium rounded-md border border-[#D8DCE2] text-[#30343B] hover:bg-[#F2F3F5] transition-colors cursor-pointer"
                                title="Stok Opname"
                              >
                                <ClipboardCheck className="w-3.5 h-3.5 inline" /> Opname
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-[#E3DDD0] rounded-xl overflow-hidden">
          {transactions.length === 0 ? (
            <EmptyState
              title="Belum ada transaksi stok"
              description="Setiap barang masuk, barang keluar, dan stok opname tercatat permanen di sini."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F2F3F5] text-[#646B75] font-medium">
                  <tr>
                    <th className="px-4 py-3">Waktu</th>
                    <th className="px-4 py-3">Jenis</th>
                    <th className="px-4 py-3">Barang</th>
                    <th className="px-4 py-3 text-right">Perubahan</th>
                    <th className="px-4 py-3 text-right">Saldo</th>
                    <th className="px-4 py-3">Referensi & Petugas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE2D3]">
                  {transactions.map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-3 text-[#646B75] tabular-nums whitespace-nowrap">{formatDateTime(t.createdAt)}</td>
                      <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={t.type} /></td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#30343B]">{t.itemName}</p>
                        <p className="text-[11px] font-mono text-[#646B75]">{t.itemCode}</p>
                      </td>
                      <td className={`px-4 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${t.qtyDelta < 0 ? 'text-[#9E3A3A]' : 'text-[#243B64]'}`}>
                        {t.qtyDelta > 0 ? `+${t.qtyDelta}` : t.qtyDelta}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[#30343B] tabular-nums whitespace-nowrap">
                        {t.qtyBefore} → <strong>{t.qtyAfter}</strong>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-mono text-[11px] text-[#243B64]">{t.referenceCode}</p>
                        <p className="text-[11px] text-[#646B75]">{t.note} · {t.actorName}</p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Add Item Modal */}
      <Modal open={showAdd} title="Tambah Barang Inventaris" onClose={() => setShowAdd(false)}>
        <form onSubmit={handleAddItem} className="space-y-4">
          {err && <ErrorBanner message={err} onDismiss={() => setErr(null)} />}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Kode Barang *</label>
              <input required type="text" value={code} onChange={(e) => setCode(e.target.value)} placeholder="BRG-ASR-001" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Nama Barang *</label>
              <input required type="text" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Kategori *</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
                {INVENTORY_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Satuan *</label>
              <input required type="text" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="Pcs / Rim / Box / Liter" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Stok Awal</label>
              <input type="number" min={0} value={initialStock} onChange={(e) => setInitialStock(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Stok Minimum</label>
              <input type="number" min={0} value={minStock} onChange={(e) => setMinStock(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Lokasi Gudang</label>
              <input type="text" value={loc} onChange={(e) => setLoc(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Harga Satuan (IDR)</label>
              <input type="number" min={0} value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} className={inputCls} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Supplier Utama</label>
              <input type="text" value={supplierName} onChange={(e) => setSupplierName(e.target.value)} className={inputCls} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#EAE2D3]">
            <button type="button" onClick={() => setShowAdd(false)} className={btnSecondaryCls}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>{saving ? 'Menyimpan...' : 'Simpan Barang'}</button>
          </div>
        </form>
      </Modal>

      {/* Immutable Ledger Transaction Modal */}
      <Modal
        open={!!txItem}
        title={txItem ? `Catat Mutasi ${txType} · ${txItem.code}` : ''}
        subtitle={txItem ? `${txItem.name} (Stok saat ini: ${txItem.stockQty} ${txItem.unit})` : ''}
        onClose={() => setTxItem(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleTx} className="space-y-4">
          {err && <ErrorBanner message={err} onDismiss={() => setErr(null)} />}
          <div>
            <label className={labelCls}>
              {txType === 'OPNAME' ? 'Jumlah Hitung Fisik Aktual *' : 'Jumlah Mutasi *'}
            </label>
            <input
              required
              type="number"
              min={txType === 'OPNAME' ? 0 : 1}
              value={txQty}
              onChange={(e) => setTxQty(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Kode Referensi</label>
            <input type="text" value={txRef} onChange={(e) => setTxRef(e.target.value)} placeholder="Contoh: SJ-001 / OPN-2026" className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Catatan Transaksi *</label>
            <textarea required rows={2} value={txNote} onChange={(e) => setTxNote(e.target.value)} className={inputCls} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTxItem(null)} className={btnSecondaryCls}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              <History className="w-3.5 h-3.5" />
              <span>{saving ? 'Memproses...' : 'Catat Transaksi'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function RequestsView({
  user,
  requests,
  inventory,
  units,
  onRefresh,
  notify,
}: {
  user: UserProfile;
  requests: DistributionRequestRecord[];
  inventory: InventoryItemRecord[];
  units: MasterRefRecord[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const canCreate = ['super_admin', 'pengurus_asrama', 'petugas_paket', 'petugas_gudang', 'pimpinan'].includes(user.role);
  const canApprove = user.role === 'super_admin' || user.role === 'pimpinan';
  const canFulfill = user.role === 'super_admin' || user.role === 'petugas_gudang';

  const [showCreate, setShowCreate] = useState(false);
  const [unitName, setUnitName] = useState(units[0]?.name || 'Asrama Putra');
  const [itemId, setItemId] = useState(inventory[0]?.id || '');
  const [quantity, setQuantity] = useState('1');
  const [priority, setPriority] = useState<DistributionRequestRecord['priority']>('Normal');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<DistributionRequestRecord | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const item = inventory.find((i) => i.id === itemId);
    if (!item) {
      notify('Pilih barang inventaris terlebih dahulu.', 'error');
      return;
    }
    setSaving(true);
    try {
      await createDistributionRequest(
        { unitName, item, quantity: Number(quantity) || 1, priority, reason: reason.trim(), notes: notes.trim() },
        user,
      );
      notify('Permintaan barang berhasil diajukan.', 'success');
      setShowCreate(false);
      setReason('');
      setNotes('');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mengajukan permintaan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAction = async (req: DistributionRequestRecord, next: DistributionRequestRecord['status'], rReason?: string) => {
    setSaving(true);
    try {
      await updateDistributionRequestStatus(req, next, user, rReason ? { rejectionReason: rReason } : undefined);
      notify(`Permintaan ${req.requestNumber} → ${next}`, 'success');
      setRejectTarget(null);
      setRejectReason('');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memperbarui permintaan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E3DDD0] rounded-xl p-4 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-heading font-semibold text-[#243B64]">Permintaan Barang Antarunit</h3>
          <p className="text-xs text-[#646B75]">Stok otomatis berkurang melalui ledger transaksi saat gudang memproses permintaan.</p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => {
              if (!itemId && inventory[0]) setItemId(inventory[0].id);
              setShowCreate(true);
            }}
            className={btnPrimaryCls}
          >
            <Plus className="w-4 h-4" />
            <span>Ajukan Kebutuhan</span>
          </button>
        )}
      </div>

      <div className="bg-white border border-[#E3DDD0] rounded-xl overflow-hidden">
        {requests.length === 0 ? (
          <EmptyState title="Belum ada permintaan logistik" description="Pengurus asrama atau unit pesantren dapat mengajukan kebutuhan barang gudang di sini." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F2F3F5] text-[#646B75] font-medium">
                <tr>
                  <th className="px-4 py-3">Nomor</th>
                  <th className="px-4 py-3">Unit & Pemohon</th>
                  <th className="px-4 py-3">Barang</th>
                  <th className="px-4 py-3 text-right">Jumlah</th>
                  <th className="px-4 py-3">Prioritas</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE2D3]">
                {requests.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F5F0E6]/45">
                    <td className="px-4 py-3 font-mono font-semibold text-[#243B64] whitespace-nowrap">{r.requestNumber}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#30343B]">{r.unitName}</p>
                      <p className="text-[11px] text-[#646B75]">{r.requesterName}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#30343B]">{r.itemName}</p>
                      <p className="text-[11px] text-[#646B75] truncate max-w-xs">{r.reason}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">{r.quantity} {r.unit}</td>
                    <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={r.priority} /></td>
                    <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={r.status} /></td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {canApprove && r.status === 'Menunggu Persetujuan' && (
                          <>
                            <button type="button" disabled={saving} onClick={() => handleAction(r, 'Disetujui')} className={btnPrimaryCls}>Setujui</button>
                            <button type="button" disabled={saving} onClick={() => setRejectTarget(r)} className={btnSecondaryCls}>Tolak</button>
                          </>
                        )}
                        {canFulfill && r.status === 'Disetujui' && (
                          <button type="button" disabled={saving} onClick={() => handleAction(r, 'Diproses Gudang')} className={btnGoldCls}>Keluarkan Stok</button>
                        )}
                        {canFulfill && r.status === 'Diproses Gudang' && (
                          <button type="button" disabled={saving} onClick={() => handleAction(r, 'Siap Didistribusikan')} className={btnPrimaryCls}>Siap Antar</button>
                        )}
                        {r.requesterUid === user.uid && r.status === 'Siap Didistribusikan' && (
                          <button type="button" disabled={saving} onClick={() => handleAction(r, 'Selesai')} className={btnGoldCls}>Konfirmasi Terima</button>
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

      <Modal open={showCreate} title="Ajukan Permintaan Barang Unit" onClose={() => setShowCreate(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Unit Pemohon *</label>
              <select value={unitName} onChange={(e) => setUnitName(e.target.value)} className={inputCls}>
                {(units.length ? units.map((u) => u.name) : ['Asrama Putra', 'Asrama Putri', 'Dapur', 'Kebersihan', 'Pendidikan', 'Tata Usaha', 'UKS', 'Sarpras']).map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Prioritas</label>
              <select value={priority} onChange={(e) => setPriority(e.target.value as DistributionRequestRecord['priority'])} className={inputCls}>
                <option>Rendah</option>
                <option>Normal</option>
                <option>Tinggi</option>
                <option>Mendesak</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Pilih Barang *</label>
              <select required value={itemId} onChange={(e) => setItemId(e.target.value)} className={inputCls}>
                <option value="">-- Pilih barang gudang --</option>
                {inventory.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.code} — {i.name} (tersedia {i.stockQty} {i.unit})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Jumlah *</label>
              <input required type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Catatan Tambahan</label>
              <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Alasan Kebutuhan *</label>
              <textarea required rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#EAE2D3]">
            <button type="button" onClick={() => setShowCreate(false)} className={btnSecondaryCls}>Batal</button>
            <button type="submit" disabled={saving || inventory.length === 0} className={btnPrimaryCls}>Ajukan Permintaan</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!rejectTarget} title="Tolak Permintaan Barang" onClose={() => setRejectTarget(null)} maxWidth="max-w-md">
        <div className="space-y-4">
          <label className={labelCls}>Alasan Penolakan *</label>
          <textarea rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} className={inputCls} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRejectTarget(null)} className={btnSecondaryCls}>Batal</button>
            <button
              type="button"
              disabled={saving || !rejectReason.trim()}
              onClick={() => rejectTarget && handleAction(rejectTarget, 'Ditolak', rejectReason.trim())}
              className="px-4 py-2 text-xs font-medium bg-[#9E3A3A] text-white rounded-lg hover:bg-[#822E2E] cursor-pointer"
            >
              Konfirmasi Tolak
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
