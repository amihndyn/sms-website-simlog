import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  LayoutDashboard,
  Package,
  MapPin,
  PackageCheck,
  Send,
  Users,
  Boxes,
  ClipboardList,
  ShoppingCart,
  MessageSquareWarning,
  BarChart3,
  BookOpen,
  Database,
  Shield,
  Bell,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Eye,
} from 'lucide-react';
import { auth, logOut, testConnection } from './lib/firebase';
import {
  ROLE_LABELS,
  ROLE_SHORT_LABELS,
  type AuditLogRecord,
  type ComplaintRecord,
  type DistributionRequestRecord,
  type InventoryItemRecord,
  type InventoryTxRecord,
  type MasterRefRecord,
  type ModuleKey,
  type NotificationRecord,
  type OutgoingPackageRecord,
  type PackageRecord,
  type PolicyRecord,
  type PurchaseOrderRecord,
  type RoleInviteRecord,
  type StudentRecord,
  type UserProfile,
  type UserRole,
  canAccessModule,
  isStaffRole,
} from './types/simlog';
import {
  DEFAULT_POLICY,
  checkSeedStatus,
  ensureUserProfile,
  getSystemPolicy,
  listAuditLogs,
  listComplaints,
  listDistributionRequests,
  listInventoryItems,
  listInventoryTransactions,
  listMaster,
  listNotificationsForUser,
  listOutgoingPackages,
  listPackages,
  listPurchaseOrders,
  listRoleInvites,
  listStudents,
  listUsers,
  seedInitialOperationalData,
} from './services/simlogDb';
import { LoginView } from './components/auth/LoginView';
import { DashboardView } from './components/modules/DashboardView';
import { PackagesView } from './components/modules/PackagesView';
import { HandoverView, StorageView } from './components/modules/HandoverStorageView';
import { OutgoingView, StudentsView } from './components/modules/StudentsOutgoingView';
import { InventoryView, RequestsView } from './components/modules/LogisticsView';
import { ComplaintsView, ProcurementView } from './components/modules/ProcurementComplaintsView';
import {
  MasterDataView,
  NotificationsView,
  PoliciesView,
  ReportsView,
  UsersAndAuditView,
} from './components/modules/ReportsPoliciesAdminView';
import {
  ErrorBanner,
  ErrorBoundary,
  TableSkeleton,
  ToastContainer,
  type ToastItem,
} from './components/ui/Primitives';

interface NavItem {
  key: ModuleKey;
  label: string;
  group: string;
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', group: 'Utama', icon: LayoutDashboard },
  { key: 'packages', label: 'Paket Masuk', group: 'Paket Santri', icon: Package },
  { key: 'storage', label: 'Penyimpanan Rak', group: 'Paket Santri', icon: MapPin },
  { key: 'handover', label: 'Serah Terima', group: 'Paket Santri', icon: PackageCheck },
  { key: 'outgoing', label: 'Paket Keluar', group: 'Paket Santri', icon: Send },
  { key: 'students', label: 'Data Santri', group: 'Paket Santri', icon: Users },
  { key: 'inventory', label: 'Inventaris Gudang', group: 'Logistik Pesantren', icon: Boxes },
  { key: 'requests', label: 'Permintaan Unit', group: 'Logistik Pesantren', icon: ClipboardList },
  { key: 'procurement', label: 'Pengadaan (PO)', group: 'Logistik Pesantren', icon: ShoppingCart },
  { key: 'complaints', label: 'Pengaduan', group: 'Monitoring', icon: MessageSquareWarning },
  { key: 'reports', label: 'Laporan', group: 'Monitoring', icon: BarChart3 },
  { key: 'policies', label: 'Aturan Paket', group: 'Sistem', icon: BookOpen },
  { key: 'master', label: 'Data Master', group: 'Sistem', icon: Database },
  { key: 'users', label: 'Akun & Audit', group: 'Sistem', icon: Shield },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeMod, setActiveMod] = useState<ModuleKey>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isSeeded, setIsSeeded] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Domain state loaded directly from Firestore
  const [packages, setPackages] = useState<PackageRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [outgoing, setOutgoing] = useState<OutgoingPackageRecord[]>([]);
  const [inventory, setInventory] = useState<InventoryItemRecord[]>([]);
  const [transactions, setTransactions] = useState<InventoryTxRecord[]>([]);
  const [requests, setRequests] = useState<DistributionRequestRecord[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderRecord[]>([]);
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [policy, setPolicy] = useState<PolicyRecord>({ id: 'default', ...DEFAULT_POLICY, updatedAt: null });
  const [dormitories, setDormitories] = useState<MasterRefRecord[]>([]);
  const [units, setUnits] = useState<MasterRefRecord[]>([]);
  const [couriers, setCouriers] = useState<MasterRefRecord[]>([]);
  const [racks, setRacks] = useState<MasterRefRecord[]>([]);
  const [suppliers, setSuppliers] = useState<MasterRefRecord[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [roleInvites, setRoleInvites] = useState<RoleInviteRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);

  const notify = useCallback((title: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, title, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const loadAll = useCallback(async (profile: UserProfile) => {
    setLoadingData(true);
    setLoadError(null);
    try {
      const staff = isStaffRole(profile.role);
      const [pkgRows, stuRows, cmpRows, notifRows, pol, dormRows, unitRows, courierRows, seeded] =
        await Promise.all([
          listPackages(profile),
          listStudents(profile),
          listComplaints(profile),
          listNotificationsForUser(profile),
          getSystemPolicy(),
          listMaster('dormitories'),
          listMaster('units'),
          listMaster('couriers'),
          checkSeedStatus(),
        ]);

      setPackages(pkgRows);
      setStudents(stuRows);
      setComplaints(cmpRows);
      setNotifications(notifRows);
      setPolicy(pol);
      setDormitories(dormRows);
      setUnits(unitRows);
      setCouriers(courierRows);
      setIsSeeded(seeded);

      if (staff) {
        const [outRows, invRows, txRows, reqRows, poRows, rackRows, supRows] = await Promise.all([
          listOutgoingPackages(),
          listInventoryItems(),
          listInventoryTransactions(),
          listDistributionRequests(),
          listPurchaseOrders(),
          listMaster('storageLocations'),
          listMaster('suppliers'),
        ]);
        setOutgoing(outRows);
        setInventory(invRows);
        setTransactions(txRows);
        setRequests(reqRows);
        setPurchaseOrders(poRows);
        setRacks(rackRows);
        setSuppliers(supRows);
      }

      if (profile.role === 'super_admin' || profile.role === 'pimpinan') {
        const [logRows] = await Promise.all([listAuditLogs()]);
        setAuditLogs(logRows);
      }
      if (profile.role === 'super_admin') {
        const [uRows, invList] = await Promise.all([listUsers(), listRoleInvites()]);
        setUsers(uRows);
        setRoleInvites(invList);
      }
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Gagal memuat data operasional.';
      try {
        const parsed = JSON.parse(msg);
        if (parsed?.error) msg = parsed.error;
      } catch {
        // plain text
      }
      setLoadError(msg);
    } finally {
      setLoadingData(false);
    }
  }, []);

  const hydrateSignedInUser = useCallback(
    async (fbUser: import('firebase/auth').User) => {
      setAuthError(null);
      try {
        await fbUser.reload();
        await fbUser.getIdToken(true);
      } catch {
        // continue with cached state if reload transiently fails
      }
      if (!fbUser.emailVerified) {
        setUserProfile(null);
        setUnverifiedEmail(fbUser.email || 'email Anda');
        setAuthReady(true);
        return;
      }
      setUnverifiedEmail(null);
      try {
        const profile = await ensureUserProfile(
          fbUser.uid,
          fbUser.email || '',
          fbUser.displayName || '',
        );
        setUserProfile(profile);
        await loadAll(profile);
      } catch (err) {
        console.error('Auth profile init error:', err);
        let readable = 'Gagal menyiapkan profil pengguna di database.';
        if (err instanceof Error) {
          try {
            const parsed = JSON.parse(err.message);
            if (parsed?.error) readable = `Akses database ditolak (${parsed.operationType} ${parsed.path}): ${parsed.error}`;
            else readable = err.message;
          } catch {
            readable = err.message;
          }
        }
        setAuthError(readable);
        setUserProfile(null);
      } finally {
        setAuthReady(true);
      }
    },
    [loadAll],
  );

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUserProfile(null);
        setUnverifiedEmail(null);
        setAuthReady(true);
        return;
      }
      await hydrateSignedInUser(fbUser);
    });
    return () => unsub();
  }, [hydrateSignedInUser]);

  const handleRecheckVerification = async () => {
    const cur = auth.currentUser;
    if (!cur) return;
    await hydrateSignedInUser(cur);
    if (!cur.emailVerified) {
      setAuthError('Email masih terdeteksi belum terverifikasi. Pastikan Anda sudah mengklik tautan dari email.');
    }
  };

  const handleSeedData = async () => {
    if (!userProfile) return;
    setSeeding(true);
    try {
      await seedInitialOperationalData(userProfile);
      notify('Master data awal operasional berhasil dimuat.', 'success');
      await loadAll(userProfile);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memuat master data.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F5F0E6] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 mx-auto rounded-xl bg-[#243B64] text-[#C6A66B] flex items-center justify-center animate-pulse">
            <PackageCheck className="w-5 h-5" />
          </div>
          <p className="text-xs font-medium text-[#243B64]">Menyiapkan ruang kerja SIMLOG…</p>
        </div>
      </div>
    );
  }

  if (!userProfile) {
    return (
      <ErrorBoundary>
        <LoginView
          externalError={authError}
          onClearExternalError={() => setAuthError(null)}
          unverifiedEmail={unverifiedEmail}
          onRecheckVerification={handleRecheckVerification}
        />
      </ErrorBoundary>
    );
  }

  const effectiveProfile: UserProfile =
    userProfile.role === 'super_admin' && previewRole
      ? { ...userProfile, role: previewRole }
      : userProfile;

  const allowedNav = NAV_ITEMS.filter((item) => canAccessModule(effectiveProfile.role, item.key));
  const groupedNav = allowedNav.reduce<Record<string, NavItem[]>>((acc, item) => {
    if (!acc[item.group]) acc[item.group] = [];
    acc[item.group].push(item);
    return acc;
  }, {});

  const currentLabel =
    activeMod === 'notifications'
      ? 'Notifikasi'
      : NAV_ITEMS.find((n) => n.key === activeMod)?.label || 'Dashboard';

  const handleSelectNav = (key: ModuleKey) => {
    setActiveMod(key);
    setMobileMenuOpen(false);
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#F5F0E6] text-[#30343B] flex">
        {/* Desktop Sidebar */}
        <aside
          className={`hidden lg:flex flex-col bg-[#243B64] text-white shrink-0 transition-[width] duration-200 ${
            sidebarCollapsed ? 'w-[72px]' : 'w-64'
          } no-print`}
        >
          <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
            {!sidebarCollapsed && (
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#C6A66B] text-[#1A2B49] flex items-center justify-center shrink-0">
                  <PackageCheck className="w-4 h-4" />
                </div>
                <span className="font-heading font-semibold text-base tracking-wide truncate">
                  SIMLOG
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label="Toggle sidebar"
              className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer mx-auto"
            >
              {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-5">
            {Object.entries(groupedNav).map(([group, items]) => (
              <div key={group}>
                {!sidebarCollapsed && (
                  <p className="px-3 mb-1.5 text-[10px] font-medium tracking-wider text-[#C6A66B]/90">
                    {group}
                  </p>
                )}
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active = activeMod === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => handleSelectNav(item.key)}
                        title={sidebarCollapsed ? item.label : undefined}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-white text-[#243B64]'
                            : 'text-white/80 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#243B64]' : 'text-[#C6A66B]'}`} />
                        {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          <div className="p-3 border-t border-white/10">
            <button
              type="button"
              onClick={() => logOut()}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-white/80 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && <span>Keluar</span>}
            </button>
          </div>
        </aside>

        {/* Mobile Drawer Sidebar */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-[#1A2B49]/50" onClick={() => setMobileMenuOpen(false)} />
            <aside className="relative z-10 w-64 bg-[#243B64] text-white flex flex-col h-full">
              <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
                <span className="font-heading font-semibold text-base">SIMLOG Pesantren</span>
                <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1.5 rounded-lg hover:bg-white/10">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-4">
                {Object.entries(groupedNav).map(([group, items]) => (
                  <div key={group}>
                    <p className="px-3 mb-1.5 text-[10px] font-medium text-[#C6A66B]/90">{group}</p>
                    {items.map((item) => {
                      const Icon = item.icon;
                      const active = activeMod === item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => handleSelectNav(item.key)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium mb-0.5 ${
                            active ? 'bg-white text-[#243B64]' : 'text-white/85 hover:bg-white/10'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </nav>
              <div className="p-3 border-t border-white/10">
                <button type="button" onClick={() => logOut()} className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs bg-white/10 text-white">
                  <LogOut className="w-4 h-4" /> Keluar
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Content */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Topbar */}
          <header className="h-16 bg-white border-b border-[#E3DDD0] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-lg text-[#243B64] hover:bg-[#F2F3F5]"
                aria-label="Buka menu navigasi"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-heading font-semibold text-[#243B64] truncate">
                  {currentLabel}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {userProfile.role === 'super_admin' && (
                <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#C6A66B]/60 bg-[#F5F0E6]/70">
                  <Eye className="w-3.5 h-3.5 text-[#9D7F47] shrink-0" />
                  <select
                    aria-label="Pratinjau Peran"
                    value={previewRole || userProfile.role}
                    onChange={(e) => {
                      const next = e.target.value as UserRole;
                      setPreviewRole(next === userProfile.role ? null : next);
                      if (!canAccessModule(next, activeMod)) setActiveMod('dashboard');
                      notify(`Menampilkan antarmuka sebagai ${ROLE_LABELS[next]}`, 'info');
                    }}
                    className="bg-transparent text-xs font-medium text-[#243B64] focus:outline-none cursor-pointer"
                  >
                    {Object.entries(ROLE_LABELS).map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <button
                type="button"
                onClick={() => userProfile && loadAll(userProfile)}
                disabled={loadingData}
                title="Segarkan Data"
                className="p-2 rounded-lg border border-[#EAE2D3] text-[#243B64] hover:bg-[#F5F0E6] transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => handleSelectNav('notifications')}
                className="relative p-2 rounded-lg border border-[#EAE2D3] text-[#243B64] hover:bg-[#F5F0E6] transition-colors cursor-pointer"
                aria-label="Notifikasi"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#9E3A3A] text-white text-[10px] font-mono font-semibold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
              <div className="hidden sm:flex flex-col text-right pl-2 border-l border-[#EAE2D3]">
                <span className="text-xs font-medium text-[#30343B] leading-tight">
                  {userProfile.fullName}
                </span>
                <span className="text-[11px] text-[#9D7F47] font-medium leading-tight">
                  {ROLE_SHORT_LABELS[effectiveProfile.role]}
                </span>
              </div>
            </div>
          </header>

          {/* Page Body */}
          <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-4">
            {previewRole && userProfile.role === 'super_admin' && (
              <div className="bg-[#243B64] text-white rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs no-print">
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-[#C6A66B] shrink-0" />
                  <span>
                    Mode pratinjau peran aktif: <strong>{ROLE_LABELS[previewRole]}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewRole(null)}
                  className="px-3 py-1 rounded-lg bg-[#C6A66B] text-[#1A2B49] font-medium hover:bg-[#B89558] cursor-pointer"
                >
                  Kembali ke Super Admin
                </button>
              </div>
            )}

            {loadError && (
              <ErrorBanner message={loadError} onDismiss={() => setLoadError(null)} />
            )}

            {loadingData && packages.length === 0 && inventory.length === 0 ? (
              <div className="bg-white border border-[#E3DDD0] rounded-xl">
                <TableSkeleton rows={6} />
              </div>
            ) : (
              <>
                {activeMod === 'dashboard' && (
                  <DashboardView
                    user={effectiveProfile}
                    packages={packages}
                    inventory={inventory}
                    requests={requests}
                    purchaseOrders={purchaseOrders}
                    onNavigate={handleSelectNav}
                    isSeeded={isSeeded}
                    seeding={seeding}
                    onSeedData={handleSeedData}
                  />
                )}
                {activeMod === 'packages' && (
                  <PackagesView
                    user={effectiveProfile}
                    packages={packages}
                    students={students}
                    couriers={couriers}
                    racks={racks}
                    onRefresh={() => loadAll(userProfile)}
                    notify={notify}
                  />
                )}
                {activeMod === 'storage' && (
                  <StorageView
                    user={effectiveProfile}
                    packages={packages}
                    racks={racks}
                    onRefresh={() => loadAll(userProfile)}
                    notify={notify}
                  />
                )}
                {activeMod === 'handover' && (
                  <HandoverView
                    user={effectiveProfile}
                    packages={packages}
                    onRefresh={() => loadAll(userProfile)}
                    notify={notify}
                  />
                )}
                {activeMod === 'outgoing' && (
                  <OutgoingView
                    user={effectiveProfile}
                    outgoing={outgoing}
                    couriers={couriers}
                    onRefresh={() => loadAll(userProfile)}
                    notify={notify}
                  />
                )}
                {activeMod === 'students' && (
                  <StudentsView
                    user={effectiveProfile}
                    students={students}
                    dormitories={dormitories}
                    onRefresh={() => loadAll(userProfile)}
                    notify={notify}
                  />
                )}
                {activeMod === 'inventory' && (
                  <InventoryView
                    user={effectiveProfile}
                    inventory={inventory}
                    transactions={transactions}
                    suppliers={suppliers}
                    racks={racks}
                    onRefresh={() => loadAll(userProfile)}
                    notify={notify}
                  />
                )}
                {activeMod === 'requests' && (
                  <RequestsView
                    user={effectiveProfile}
                    requests={requests}
                    inventory={inventory}
                    units={units}
                    onRefresh={() => loadAll(userProfile)}
                    notify={notify}
                  />
                )}
                {activeMod === 'procurement' && (
                  <ProcurementView
                    user={effectiveProfile}
                    purchaseOrders={purchaseOrders}
                    inventory={inventory}
                    suppliers={suppliers}
                    onRefresh={() => loadAll(userProfile)}
                    notify={notify}
                  />
                )}
                {activeMod === 'complaints' && (
                  <ComplaintsView
                    user={effectiveProfile}
                    complaints={complaints}
                    onRefresh={() => loadAll(userProfile)}
                    notify={notify}
                  />
                )}
                {activeMod === 'reports' && (
                  <ReportsView
                    packages={packages}
                    outgoing={outgoing}
                    inventory={inventory}
                    requests={requests}
                    purchaseOrders={purchaseOrders}
                  />
                )}
                {activeMod === 'policies' && (
                  <PoliciesView
                    user={effectiveProfile}
                    policy={policy}
                    onRefresh={() => loadAll(userProfile)}
                    notify={notify}
                  />
                )}
                {activeMod === 'master' && (
                  <MasterDataView
                    user={effectiveProfile}
                    dormitories={dormitories}
                    units={units}
                    couriers={couriers}
                    racks={racks}
                    suppliers={suppliers}
                    onRefresh={() => loadAll(userProfile)}
                    notify={notify}
                  />
                )}
                {activeMod === 'notifications' && (
                  <NotificationsView
                    notifications={notifications}
                    onRefresh={() => loadAll(userProfile)}
                  />
                )}
                {activeMod === 'users' && (
                  <UsersAndAuditView
                    actor={userProfile}
                    users={users}
                    invites={roleInvites}
                    auditLogs={auditLogs}
                    onRefresh={() => loadAll(userProfile)}
                    notify={notify}
                  />
                )}
              </>
            )}
          </main>
        </div>

        <ToastContainer
          toasts={toasts}
          onRemove={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
      </div>
    </ErrorBoundary>
  );
}
