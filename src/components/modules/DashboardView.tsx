import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  Package,
  PackageCheck,
  Clock,
  Truck,
  AlertTriangle,
  Boxes,
  ClipboardList,
  ShoppingCart,
  ArrowUpRight,
  Database,
  CheckSquare,
} from 'lucide-react';
import {
  type DistributionRequestRecord,
  type InventoryItemRecord,
  type ModuleKey,
  type PackageRecord,
  type PurchaseOrderRecord,
  type UserProfile,
  formatDateTime,
  isStaffRole,
} from '../../types/simlog';
import { StatCard, StatusBadge, btnGoldCls, btnPrimaryCls } from '../ui/Primitives';

const CHART_COLORS = ['#243B64', '#C6A66B', '#4B638C', '#8C703B', '#646B75', '#9E3A3A'];

export function DashboardView({
  user,
  packages,
  inventory,
  requests,
  purchaseOrders,
  onNavigate,
  isSeeded,
  seeding,
  onSeedData,
}: {
  user: UserProfile;
  packages: PackageRecord[];
  inventory: InventoryItemRecord[];
  requests: DistributionRequestRecord[];
  purchaseOrders: PurchaseOrderRecord[];
  onNavigate: (mod: ModuleKey) => void;
  isSeeded: boolean;
  seeding: boolean;
  onSeedData: () => void;
}) {
  const isStaff = isStaffRole(user.role);
  const todayStr = new Date().toISOString().slice(0, 10);

  const isToday = (ts?: { toDate?: () => Date; seconds?: number } | null) => {
    if (!ts) return false;
    const d = typeof ts.toDate === 'function' ? ts.toDate() : ts.seconds ? new Date(ts.seconds * 1000) : null;
    if (!d) return false;
    return d.toISOString().slice(0, 10) === todayStr;
  };

  // Package KPIs from real Firestore records
  const totalToday = packages.filter((p) => isToday(p.receivedAt || p.createdAt)).length;
  const newlyReceived = packages.filter((p) => p.status === 'Paket Diterima' || p.status === 'Menunggu Identifikasi').length;
  const waitingPickup = packages.filter((p) =>
    ['Terverifikasi', 'Disimpan di Gudang Paket', 'Menunggu Pengambilan', 'Siap Diserahkan'].includes(p.status),
  ).length;
  const delivered = packages.filter((p) => p.status === 'Diterima Santri' || p.status === 'Paket Selesai').length;
  const inTransit = packages.filter((p) => p.status === 'Sedang Didistribusikan').length;
  const problematic = packages.filter((p) =>
    ['Paket Bermasalah', 'Paket Ditolak', 'Paket Dikembalikan', 'Paket Tidak Diketahui Penerimanya'].includes(p.status),
  ).length;

  // Logistics KPIs from real Firestore records
  const totalItemTypes = inventory.length;
  const totalStock = inventory.reduce((sum, i) => sum + (Number(i.stockQty) || 0), 0);
  const pendingRequests = requests.filter((r) => r.status === 'Menunggu Persetujuan').length;
  const activeProcurement = purchaseOrders.filter((po) =>
    ['Menunggu Persetujuan', 'Disetujui', 'Dipesan', 'Diterima Sebagian'].includes(po.status),
  ).length;
  const lowStockItems = inventory.filter((i) => Number(i.stockQty) <= Number(i.minStock)).length;
  const distToday = requests.filter((r) => r.status === 'Diproses Gudang' || r.status === 'Selesai').length;

  // Chart data: Courier distribution
  const courierMap = new Map<string, number>();
  packages.forEach((p) => {
    courierMap.set(p.courierName, (courierMap.get(p.courierName) || 0) + 1);
  });
  const courierData = Array.from(courierMap.entries()).map(([name, jumlah]) => ({ name, jumlah }));

  // Chart data: Package status breakdown
  const statusData = [
    { name: 'Baru / Identifikasi', value: newlyReceived },
    { name: 'Menunggu Ambil', value: waitingPickup },
    { name: 'Distribusi', value: inTransit },
    { name: 'Diserahkan', value: delivered },
    { name: 'Bermasalah', value: problematic },
  ].filter((d) => d.value > 0);

  // Chart data: Requests per unit
  const unitMap = new Map<string, number>();
  requests.forEach((r) => {
    unitMap.set(r.unitName, (unitMap.get(r.unitName) || 0) + r.quantity);
  });
  const unitData = Array.from(unitMap.entries()).map(([unit, qty]) => ({ unit, qty }));

  // Chart data: Low stock vs current stock
  const stockChartData = inventory.slice(0, 6).map((i) => ({
    name: i.code,
    stok: i.stockQty,
    minimum: i.minStock,
  }));

  const recentPackages = packages.slice(0, 8);

  return (
    <div className="space-y-6">
      {/* First-run operational data setup banner (only for Super Admin when unseeded) */}
      {user.role === 'super_admin' && !isSeeded && packages.length === 0 && inventory.length === 0 && (
        <div className="bg-white border border-[#C6A66B]/60 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#C6A66B]/20 text-[#243B64] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-heading font-semibold text-[#243B64]">
                Siapkan Master Data Awal Pesantren
              </h3>
              <p className="text-xs text-[#646B75] mt-0.5 max-w-2xl">
                Database saat ini masih kosong (tanpa data fiktif). Anda dapat menambahkan data
                secara manual di masing-masing modul, atau memuat satu set master data operasional
                awal (asrama, unit, ekspedisi, kode rak, 3 santri contoh, 3 barang inventaris, dan
                kebijakan paket) sekali klik.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSeedData}
            disabled={seeding}
            className={btnGoldCls}
          >
            <Database className="w-4 h-4" />
            <span>{seeding ? 'Memuat...' : 'Muat Master Data Awal'}</span>
          </button>
        </div>
      )}

      {/* Package Statistics */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-heading font-semibold text-[#243B64]">
            {isStaff ? 'Statistik Paket Santri' : 'Ringkasan Paket Saya / Anak'}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('packages')}
            className="text-xs font-medium text-[#243B64] hover:text-[#9D7F47] inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Lihat Paket</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          <StatCard label="Total Hari Ini" value={totalToday} accent="navy" icon={<Package className="w-4 h-4" />} onClick={() => onNavigate('packages')} />
          <StatCard label="Baru Diterima" value={newlyReceived} accent="gold" icon={<Clock className="w-4 h-4" />} onClick={() => onNavigate('packages')} />
          <StatCard label="Menunggu Ambil" value={waitingPickup} accent="gold" icon={<CheckSquare className="w-4 h-4" />} onClick={() => onNavigate('handover')} />
          <StatCard label="Sudah Diserahkan" value={delivered} accent="navy" icon={<PackageCheck className="w-4 h-4" />} onClick={() => onNavigate('packages')} />
          <StatCard label="Dalam Pengiriman" value={inTransit} accent="charcoal" icon={<Truck className="w-4 h-4" />} onClick={() => onNavigate('handover')} />
          <StatCard label="Bermasalah" value={problematic} accent="crimson" icon={<AlertTriangle className="w-4 h-4" />} onClick={() => onNavigate('complaints')} />
        </div>
      </section>

      {/* Logistics Statistics (Staff Only) */}
      {isStaff && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-heading font-semibold text-[#243B64]">
              Statistik Logistik & Gudang
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-medium text-[#243B64] hover:text-[#9D7F47] inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Kelola Gudang</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
            <StatCard label="Jenis Barang" value={totalItemTypes} accent="navy" icon={<Boxes className="w-4 h-4" />} onClick={() => onNavigate('inventory')} />
            <StatCard label="Total Stok Unit" value={totalStock} accent="charcoal" icon={<Boxes className="w-4 h-4" />} onClick={() => onNavigate('inventory')} />
            <StatCard label="Menunggu Setuju" value={pendingRequests} accent="gold" icon={<ClipboardList className="w-4 h-4" />} onClick={() => onNavigate('requests')} />
            <StatCard label="Pengadaan Aktif" value={activeProcurement} accent="navy" icon={<ShoppingCart className="w-4 h-4" />} onClick={() => onNavigate('procurement')} />
            <StatCard label="Stok Menipis" value={lowStockItems} accent="crimson" icon={<AlertTriangle className="w-4 h-4" />} onClick={() => onNavigate('inventory')} />
            <StatCard label="Distribusi Diproses" value={distToday} accent="gold" icon={<Truck className="w-4 h-4" />} onClick={() => onNavigate('requests')} />
          </div>
        </section>
      )}

      {/* Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E3DDD0] rounded-xl p-5">
          <h3 className="text-sm font-heading font-semibold text-[#243B64] mb-1">
            Distribusi Paket per Ekspedisi
          </h3>
          <p className="text-[11px] text-[#646B75] mb-4">Data aktual dari pencatatan paket masuk</p>
          {courierData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-[#646B75]">
              Belum ada data paket tercatat untuk ditampilkan.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={courierData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EAE2D3" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#30343B' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#646B75' }} />
                  <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#E3DDD0', fontSize: 12 }} />
                  <Bar dataKey="jumlah" name="Jumlah Paket" fill="#243B64" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E3DDD0] rounded-xl p-5">
          <h3 className="text-sm font-heading font-semibold text-[#243B64] mb-1">
            Komposisi Paket Berdasarkan Status
          </h3>
          <p className="text-[11px] text-[#646B75] mb-4">Ringkasan tahapan seluruh paket aktif</p>
          {statusData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-[#646B75]">
              Belum ada status paket untuk dianalisis.
            </div>
          ) : (
            <div className="h-56 flex flex-col sm:flex-row items-center gap-4">
              <div className="w-full sm:w-1/2 h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={statusData} dataKey="value" nameKey="name" innerRadius={42} outerRadius={72} paddingAngle={2}>
                      {statusData.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#E3DDD0', fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="w-full sm:w-1/2 space-y-2 text-xs">
                {statusData.map((d, idx) => (
                  <div key={d.name} className="flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      <span className="text-[#30343B] truncate">{d.name}</span>
                    </div>
                    <span className="font-mono font-semibold text-[#243B64] tabular-nums">{d.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {isStaff && (
          <>
            <div className="bg-white border border-[#E3DDD0] rounded-xl p-5">
              <h3 className="text-sm font-heading font-semibold text-[#243B64] mb-1">
                Stok Gudang vs Stok Minimum
              </h3>
              <p className="text-[11px] text-[#646B75] mb-4">Perbandingan persediaan aktual 6 barang teratas</p>
              {stockChartData.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-[#646B75]">
                  Belum ada data inventaris gudang.
                </div>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stockChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EAE2D3" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#30343B' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#646B75' }} />
                      <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#E3DDD0', fontSize: 12 }} />
                      <Bar dataKey="stok" name="Stok Aktual" fill="#243B64" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="minimum" name="Batas Minimum" fill="#C6A66B" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white border border-[#E3DDD0] rounded-xl p-5">
              <h3 className="text-sm font-heading font-semibold text-[#243B64] mb-1">
                Permintaan Logistik per Unit
              </h3>
              <p className="text-[11px] text-[#646B75] mb-4">Total kuantitas barang yang diajukan tiap unit</p>
              {unitData.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-[#646B75]">
                  Belum ada pengajuan logistik antarunit.
                </div>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={unitData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EAE2D3" />
                      <XAxis dataKey="unit" tick={{ fontSize: 11, fill: '#30343B' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#646B75' }} />
                      <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#E3DDD0', fontSize: 12 }} />
                      <Bar dataKey="qty" name="Jumlah Diminta" fill="#C6A66B" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {/* Recent Activity Table */}
      <section className="bg-white border border-[#E3DDD0] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EAE2D3] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-heading font-semibold text-[#243B64]">
              Aktivitas Paket Terbaru
            </h3>
            <p className="text-[11px] text-[#646B75]">Riwayat penerimaan dan pembaruan status terkini</p>
          </div>
          {isStaff && (
            <button type="button" onClick={() => onNavigate('packages')} className={btnPrimaryCls}>
              Catat Paket Masuk
            </button>
          )}
        </div>
        {recentPackages.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#646B75]">
            Belum ada aktivitas paket tercatat. Data akan muncul secara otomatis setelah paket diterima.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F2F3F5] text-[#646B75] font-medium">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Nomor Paket</th>
                  <th className="px-4 py-3 whitespace-nowrap">Santri</th>
                  <th className="px-4 py-3 whitespace-nowrap">Ekspedisi</th>
                  <th className="px-4 py-3 whitespace-nowrap">Lokasi</th>
                  <th className="px-4 py-3 whitespace-nowrap">Petugas</th>
                  <th className="px-4 py-3 whitespace-nowrap">Waktu</th>
                  <th className="px-4 py-3 whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE2D3]">
                {recentPackages.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F5F0E6]/45 transition-colors">
                    <td className="px-4 py-3 font-mono font-medium text-[#243B64] whitespace-nowrap">
                      {p.packageNumber}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#30343B]">{p.studentName}</p>
                      <p className="text-[11px] text-[#646B75]">{p.dormitoryName} · {p.roomName}</p>
                    </td>
                    <td className="px-4 py-3 text-[#30343B] whitespace-nowrap">{p.courierName}</td>
                    <td className="px-4 py-3 font-mono text-[#30343B] whitespace-nowrap">{p.storageLocationCode}</td>
                    <td className="px-4 py-3 text-[#646B75] whitespace-nowrap">{p.receivedByName}</td>
                    <td className="px-4 py-3 text-[#646B75] whitespace-nowrap tabular-nums">
                      {formatDateTime(p.updatedAt || p.createdAt)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge status={p.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
