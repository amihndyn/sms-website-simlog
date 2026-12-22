import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_ROLE_ACCOUNTS,
  type AuditLogRecord,
  type ComplaintCategory,
  type ComplaintRecord,
  type ComplaintStatus,
  type DistributionRequestRecord,
  type InventoryItemRecord,
  type InventoryTxRecord,
  type MasterRefRecord,
  type NotificationRecord,
  type OutgoingPackageRecord,
  type OutgoingStatus,
  type POStatus,
  type PackageCondition,
  type PackageHistoryRecord,
  type PackageRecord,
  type PackageStatus,
  type PolicyRecord,
  type PurchaseOrderRecord,
  type RequestStatus,
  type RoleInviteRecord,
  type StudentRecord,
  type UserProfile,
  type UserRole,
  emailToInviteId,
  generateNumber,
  generatePin,
  generateQrToken,
  isStaffRole,
} from '../types/simlog';
import { buildPackageReceivedMessage, dispatchWhatsAppNotification } from './whatsapp';

export const DEFAULT_POLICY: Omit<PolicyRecord, 'id' | 'updatedAt'> = {
  maxPackageSize: 'Maksimal 60 × 40 × 40 cm (berat maks. 15 kg)',
  maxPackagesPerWeek: 3,
  receivingHours: 'Senin–Sabtu, 08:00 – 16:30 WIB',
  pickupSchedule: 'Setiap hari setelah Ashar (16:00 – 17:30 WIB) & Ahad pagi (08:00 – 11:00 WIB)',
  maxStorageDays: 14,
  allowedItems: 'Pakaian, buku pelajaran, kitab, alat tulis, perlengkapan ibadah, kebutuhan mandi, makanan kering bersegel.',
  prohibitedItems: 'Benda tajam, elektronik tanpa izin (HP/laptop), rokok/vape, obat terlarang, cairan mudah terbakar, makanan cepat basi tanpa pemberitahuan.',
  unknownPackageProcedure: 'Pisahkan di rak khusus "Tak Bertuan", beri status Paket Tidak Diketahui Penerimanya, umumkan selama 7 hari kerja, lalu konfirmasi ekspedisi.',
  damagedPackageProcedure: 'Wajib dokumentasikan kondisi fisik kemasan, catat kronologi penerimaan, beri status Paket Bermasalah, dan informasikan segera kepada orang tua/wali.',
  perishableProcedure: 'Prioritaskan notifikasi langsung ke pengurus asrama agar diambil pada hari yang sama sebelum melewati batas penyimpanan dingin.',
  unclaimedProcedure: 'Setelah 14 hari kalender, petugas menghubungi orang tua/wali melalui pengurus asrama untuk konfirmasi pengambilan atau pengiriman balik.',
  whatsappConfigured: false,
  updatedByName: 'Sistem SIMLOG',
};

function mapDocs<T>(snap: { docs: Array<{ id: string; data: () => unknown }> }): T[] {
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as T);
}

// === User Profile & Auth Sync ===
export async function ensureUserProfile(
  uid: string,
  email: string,
  displayName: string,
): Promise<UserProfile> {
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return { id: snap.id, ...(snap.data() as Omit<UserProfile, 'id'>) };
    }
    const isAdminEmail = email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
    let role: UserRole = isAdminEmail ? 'super_admin' : 'santri_ortu';
    let resolvedName = displayName || email.split('@')[0] || 'Pengguna SIMLOG';

    if (!isAdminEmail && email) {
      try {
        const inviteSnap = await getDoc(doc(db, 'roleInvites', emailToInviteId(email)));
        if (inviteSnap.exists()) {
          const inv = inviteSnap.data() as Omit<RoleInviteRecord, 'id'>;
          role = inv.role;
          if (!displayName && inv.fullName) resolvedName = inv.fullName;
        }
      } catch {
        // Fallback safely to santri_ortu if no invite exists
      }
    }

    const payload = {
      uid,
      email,
      fullName: resolvedName.slice(0, 120),
      role,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    const created = await getDoc(ref);
    return { id: created.id, ...(created.data() as Omit<UserProfile, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function listRoleInvites(): Promise<RoleInviteRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'roleInvites'), limit(100)));
    return mapDocs<RoleInviteRecord>(snap).sort((a, b) => a.role.localeCompare(b.role));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'roleInvites');
  }
}

export async function saveRoleInvite(
  input: { email: string; fullName: string; role: UserRole; note?: string },
  actor: UserProfile,
): Promise<void> {
  const cleanEmail = input.email.trim().toLowerCase();
  const id = emailToInviteId(cleanEmail);
  try {
    const ref = doc(db, 'roleInvites', id);
    const existingSnap = await getDoc(ref);
    await setDoc(ref, {
      email: cleanEmail.slice(0, 160),
      fullName: input.fullName.trim().slice(0, 120),
      role: input.role,
      note: (input.note || '').slice(0, 240),
      updatedByName: actor.fullName.slice(0, 120),
      createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      'PRE_DAFTAR_AKUN',
      'roleInvites',
      id,
      `Tetapkan peran ${input.role} untuk email ${cleanEmail}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `roleInvites/${id}`);
  }
}

export async function deleteRoleInvite(invite: RoleInviteRecord, actor: UserProfile): Promise<void> {
  try {
    await deleteDoc(doc(db, 'roleInvites', invite.id));
    await writeAuditLog(actor, 'HAPUS_PRE_DAFTAR', 'roleInvites', invite.id, `Hapus pemetaan email ${invite.email}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `roleInvites/${invite.id}`);
  }
}

export async function seedRoleInvitesTemplate(actor: UserProfile): Promise<void> {
  try {
    const batch = writeBatch(db);
    DEFAULT_ROLE_ACCOUNTS.forEach((acc) => {
      const id = emailToInviteId(acc.suggestedEmail);
      batch.set(doc(db, 'roleInvites', id), {
        email: acc.suggestedEmail,
        fullName: acc.fullName,
        role: acc.role,
        note: acc.note,
        updatedByName: actor.fullName.slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
    await writeAuditLog(actor, 'SEED_AKUN_ROLE', 'roleInvites', 'all', 'Membuat template pemetaan akun untuk 7 role');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'roleInvites');
  }
}

export async function listUsers(): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return mapDocs<UserProfile>(snap);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updateUserRole(
  targetUid: string,
  role: UserRole,
  isActive: boolean,
  actor: UserProfile,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      role,
      isActive,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(actor, 'UBAH_PERAN', 'users', targetUid, `Peran diperbarui ke ${role} (aktif: ${isActive})`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

// === Audit Log & Notifications ===
export async function writeAuditLog(
  actor: UserProfile,
  action: string,
  module: string,
  targetId: string,
  summary: string,
): Promise<void> {
  try {
    const ref = doc(collection(db, 'auditLogs'));
    await setDoc(ref, {
      actorUid: actor.uid,
      actorName: actor.fullName.slice(0, 120),
      actorRole: actor.role,
      action: action.slice(0, 80),
      module: module.slice(0, 60),
      targetId: targetId.slice(0, 128),
      summary: summary.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'auditLogs');
  }
}

export async function listAuditLogs(): Promise<AuditLogRecord[]> {
  try {
    const q = query(
      collection(db, 'auditLogs'),
      where('module', '!=', ''),
      limit(100),
    );
    const snap = await getDocs(q);
    const rows = mapDocs<AuditLogRecord>(snap);
    return rows.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auditLogs');
  }
}

export async function createNotification(input: {
  recipientUid: string;
  title: string;
  message: string;
  type: NotificationRecord['type'];
  referenceId?: string;
  whatsappStatus?: NotificationRecord['whatsappStatus'];
}): Promise<void> {
  try {
    const ref = doc(collection(db, 'notifications'));
    await setDoc(ref, {
      recipientUid: input.recipientUid.slice(0, 128),
      title: input.title.slice(0, 120),
      message: input.message.slice(0, 500),
      type: input.type,
      referenceId: (input.referenceId || '').slice(0, 80),
      isRead: false,
      whatsappStatus: input.whatsappStatus || 'disabled_unconfigured',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'notifications');
  }
}

export async function listNotificationsForUser(user: UserProfile): Promise<NotificationRecord[]> {
  try {
    const ownSnap = await getDocs(
      query(collection(db, 'notifications'), where('recipientUid', '==', user.uid), limit(50)),
    );
    let rows = mapDocs<NotificationRecord>(ownSnap);
    if (isStaffRole(user.role)) {
      const staffSnap = await getDocs(
        query(collection(db, 'notifications'), where('recipientUid', '==', 'broadcast_staff'), limit(50)),
      );
      rows = [...rows, ...mapDocs<NotificationRecord>(staffSnap)];
    }
    const dedup = new Map<string, NotificationRecord>();
    rows.forEach((r) => dedup.set(r.id, r));
    return Array.from(dedup.values()).sort(
      (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'notifications');
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

// === Master Data ===
export type MasterCollection =
  | 'dormitories'
  | 'rooms'
  | 'units'
  | 'couriers'
  | 'storageLocations'
  | 'suppliers';

export async function listMaster(col: MasterCollection): Promise<MasterRefRecord[]> {
  try {
    const q = query(collection(db, col), where('isActive', 'in', [true, false]), limit(100));
    const snap = await getDocs(q);
    return mapDocs<MasterRefRecord>(snap).sort((a, b) => a.code.localeCompare(b.code));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, col);
  }
}

export async function saveMaster(
  col: MasterCollection,
  data: { code: string; name: string; description?: string; meta1?: string; meta2?: string; isActive: boolean },
  actor: UserProfile,
  id?: string,
): Promise<void> {
  try {
    if (id) {
      await updateDoc(doc(db, col, id), {
        code: data.code.slice(0, 48),
        name: data.name.slice(0, 120),
        description: (data.description || '').slice(0, 300),
        meta1: (data.meta1 || '').slice(0, 120),
        meta2: (data.meta2 || '').slice(0, 120),
        isActive: data.isActive,
      });
      await writeAuditLog(actor, 'UPDATE_MASTER', col, id, `Perbarui ${col}: ${data.code} - ${data.name}`);
    } else {
      const ref = doc(collection(db, col));
      await setDoc(ref, {
        code: data.code.slice(0, 48),
        name: data.name.slice(0, 120),
        description: (data.description || '').slice(0, 300),
        meta1: (data.meta1 || '').slice(0, 120),
        meta2: (data.meta2 || '').slice(0, 120),
        isActive: data.isActive,
        createdAt: serverTimestamp(),
      });
      await writeAuditLog(actor, 'CREATE_MASTER', col, ref.id, `Tambah ${col}: ${data.code} - ${data.name}`);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, col);
  }
}

// === Students ===
export async function listStudents(user: UserProfile): Promise<StudentRecord[]> {
  try {
    const q = isStaffRole(user.role)
      ? query(collection(db, 'students'), limit(200))
      : query(collection(db, 'students'), where('ownerUid', '==', user.uid), limit(50));
    const snap = await getDocs(q);
    return mapDocs<StudentRecord>(snap).sort((a, b) => a.fullName.localeCompare(b.fullName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'students');
  }
}

export async function saveStudent(
  data: Omit<StudentRecord, 'id' | 'createdAt' | 'updatedAt'>,
  actor: UserProfile,
  id?: string,
): Promise<string> {
  try {
    if (id) {
      await updateDoc(doc(db, 'students', id), {
        nis: data.nis.slice(0, 32),
        fullName: data.fullName.slice(0, 120),
        gender: data.gender,
        grade: data.grade.slice(0, 64),
        dormitoryName: data.dormitoryName.slice(0, 80),
        roomName: data.roomName.slice(0, 80),
        parentName: data.parentName.slice(0, 120),
        parentPhone: data.parentPhone.slice(0, 32),
        ownerUid: (data.ownerUid || '').slice(0, 128),
        status: data.status,
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog(actor, 'UPDATE_SANTRI', 'students', id, `Perbarui data santri ${data.nis} - ${data.fullName}`);
      return id;
    }
    const ref = doc(collection(db, 'students'));
    await setDoc(ref, {
      nis: data.nis.slice(0, 32),
      fullName: data.fullName.slice(0, 120),
      gender: data.gender,
      grade: data.grade.slice(0, 64),
      dormitoryName: data.dormitoryName.slice(0, 80),
      roomName: data.roomName.slice(0, 80),
      parentName: data.parentName.slice(0, 120),
      parentPhone: data.parentPhone.slice(0, 32),
      ownerUid: (data.ownerUid || '').slice(0, 128),
      status: data.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(actor, 'CREATE_SANTRI', 'students', ref.id, `Tambah data santri ${data.nis} - ${data.fullName}`);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'students');
  }
}

// === Packages & History ===
export async function listPackages(user: UserProfile): Promise<PackageRecord[]> {
  try {
    const q = isStaffRole(user.role)
      ? query(collection(db, 'packages'), orderBy('createdAt', 'desc'), limit(150))
      : query(collection(db, 'packages'), where('studentOwnerUid', '==', user.uid), limit(50));
    const snap = await getDocs(q);
    return mapDocs<PackageRecord>(snap).sort(
      (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'packages');
  }
}

export async function listPackageHistory(packageId: string): Promise<PackageHistoryRecord[]> {
  try {
    const q = query(
      collection(db, 'packages', packageId, 'history'),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return mapDocs<PackageHistoryRecord>(snap);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `packages/${packageId}/history`);
  }
}

export async function receivePackage(
  input: {
    trackingNumber: string;
    courierName: string;
    senderName: string;
    senderPhone: string;
    student: StudentRecord;
    packageType: string;
    contentsNote: string;
    condition: PackageCondition;
    conditionNotes: string;
    storageLocationCode: string;
  },
  actor: UserProfile,
): Promise<PackageRecord> {
  const pkgRef = doc(collection(db, 'packages'));
  const histRef = doc(collection(db, 'packages', pkgRef.id, 'history'));
  const packageNumber = generateNumber('PKT');
  const qrToken = generateQrToken();
  const pickupPin = generatePin();
  const initialStatus: PackageStatus =
    input.condition === 'Baik' ? 'Paket Diterima' : 'Paket Bermasalah';

  try {
    const batch = writeBatch(db);
    batch.set(pkgRef, {
      packageNumber,
      qrToken,
      trackingNumber: input.trackingNumber.slice(0, 80),
      courierName: input.courierName.slice(0, 80),
      senderName: input.senderName.slice(0, 120),
      senderPhone: input.senderPhone.slice(0, 32),
      studentId: input.student.id,
      studentNis: input.student.nis.slice(0, 32),
      studentName: input.student.fullName.slice(0, 120),
      studentOwnerUid: (input.student.ownerUid || '').slice(0, 128),
      dormitoryName: input.student.dormitoryName.slice(0, 80),
      roomName: input.student.roomName.slice(0, 80),
      packageType: input.packageType.slice(0, 80),
      contentsNote: input.contentsNote.slice(0, 400),
      condition: input.condition,
      conditionNotes: input.conditionNotes.slice(0, 400),
      storageLocationCode: input.storageLocationCode.slice(0, 48),
      status: initialStatus,
      pickupPin,
      receivedByUid: actor.uid,
      receivedByName: actor.fullName.slice(0, 120),
      receivedAt: serverTimestamp(),
      isTerminal: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(histRef, {
      previousStatus: '—',
      newStatus: initialStatus,
      actionType: 'PENERIMAAN',
      locationCode: input.storageLocationCode.slice(0, 48),
      note: (input.conditionNotes || `Paket diterima dari ${input.courierName}`).slice(0, 400),
      actorUid: actor.uid,
      actorName: actor.fullName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    const waResult = await dispatchWhatsAppNotification({
      recipientPhone: input.student.parentPhone,
      recipientName: input.student.parentName,
      message: buildPackageReceivedMessage(
        input.student.fullName,
        packageNumber,
        new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date()),
      ),
      referenceCode: packageNumber,
    });

    await createNotification({
      recipientUid: input.student.ownerUid || 'broadcast_staff',
      title: initialStatus === 'Paket Bermasalah' ? `Paket Bermasalah: ${packageNumber}` : `Paket Diterima: ${packageNumber}`,
      message: buildPackageReceivedMessage(
        input.student.fullName,
        packageNumber,
        new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date()),
      ),
      type: 'paket',
      referenceId: packageNumber,
      whatsappStatus: waResult.status,
    });

    await writeAuditLog(
      actor,
      'TERIMA_PAKET',
      'packages',
      pkgRef.id,
      `Paket ${packageNumber} untuk ${input.student.fullName} disimpan di ${input.storageLocationCode}`,
    );

    const fresh = await getDoc(pkgRef);
    return { id: fresh.id, ...(fresh.data() as Omit<PackageRecord, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'packages');
  }
}

export async function updatePackageStatusOrLocation(
  pkg: PackageRecord,
  updates: {
    status: PackageStatus;
    storageLocationCode: string;
    note: string;
    actionType: string;
  },
  actor: UserProfile,
): Promise<void> {
  if (pkg.isTerminal && actor.role !== 'super_admin') {
    throw new Error('Paket sudah berada pada status akhir dan tidak dapat diubah.');
  }
  const isTerminal =
    updates.status === 'Paket Selesai' ||
    updates.status === 'Paket Ditolak' ||
    updates.status === 'Paket Dikembalikan';

  const safeLocation = (updates.storageLocationCode || pkg.storageLocationCode || 'G1-R01-S01').slice(0, 48);
  const safeActorName = (actor.fullName || 'Petugas SIMLOG').slice(0, 120);
  const safeNote = (updates.note || `Pembaruan status ke ${updates.status}`).slice(0, 400);
  const safeAction = (updates.actionType || 'UBAH_STATUS').slice(0, 64);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'packages', pkg.id), {
      status: updates.status,
      storageLocationCode: safeLocation,
      isTerminal,
      updatedAt: serverTimestamp(),
    });
    const histRef = doc(collection(db, 'packages', pkg.id, 'history'));
    batch.set(histRef, {
      previousStatus: String(pkg.status || '—').slice(0, 64),
      newStatus: updates.status,
      actionType: safeAction,
      locationCode: safeLocation,
      note: safeNote,
      actorUid: actor.uid,
      actorName: safeActorName,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `packages/${pkg.id}`);
  }

  try {
    await writeAuditLog(
      actor,
      safeAction,
      'packages',
      pkg.id,
      `${pkg.packageNumber}: ${pkg.status} → ${updates.status} (${safeLocation})`,
    );
  } catch (auditErr) {
    console.warn('Audit log write skipped after package update:', auditErr);
  }
}

export async function handoverPackage(
  pkg: PackageRecord,
  input: {
    method: string;
    recipientName: string;
    pinEntered: string;
    note: string;
  },
  actor: UserProfile,
): Promise<void> {
  if (pkg.isTerminal || pkg.status === 'Diterima Santri' || pkg.status === 'Paket Selesai') {
    throw new Error('Paket ini sudah pernah diserahkan dan tidak dapat diserahkan ulang.');
  }
  if (input.pinEntered.trim() !== pkg.pickupPin) {
    throw new Error('PIN pengambilan tidak cocok. Periksa kembali kode verifikasi santri.');
  }

  const safeMethod = (input.method || 'Diambil langsung oleh santri').slice(0, 80);
  const safeRecipient = (input.recipientName || pkg.studentName || 'Santri').slice(0, 120);
  const safeActorName = (actor.fullName || 'Petugas SIMLOG').slice(0, 120);
  const safeNote = (input.note || '').slice(0, 300);

  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'packages', pkg.id);
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Paket tidak ditemukan.');
      const cur = snap.data() as PackageRecord;
      if (cur.isTerminal || cur.status === 'Diterima Santri' || cur.status === 'Paket Selesai') {
        throw new Error('Paket ini sudah diserahkan sebelumnya.');
      }
      tx.update(ref, {
        status: 'Diterima Santri',
        handoverMethod: safeMethod,
        handoverRecipientName: safeRecipient,
        handoverByName: safeActorName,
        handoverNote: safeNote,
        handoverAt: serverTimestamp(),
        isTerminal: true,
        updatedAt: serverTimestamp(),
      });
      const histRef = doc(collection(db, 'packages', pkg.id, 'history'));
      tx.set(histRef, {
        previousStatus: String(cur.status || '—').slice(0, 64),
        newStatus: 'Diterima Santri',
        actionType: 'SERAH_TERIMA',
        locationCode: (cur.storageLocationCode || pkg.storageLocationCode || 'G1-R01-S01').slice(0, 48),
        note: `Diserahkan ke ${safeRecipient} (${safeMethod}). ${safeNote}`.slice(0, 400),
        actorUid: actor.uid,
        actorName: safeActorName,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('PIN') || error.message.includes('sudah') || error.message.includes('ditemukan'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `packages/${pkg.id}`);
  }

  try {
    await createNotification({
      recipientUid: pkg.studentOwnerUid || 'broadcast_staff',
      title: `Paket Diserahkan: ${pkg.packageNumber}`,
      message: `Paket untuk ${pkg.studentName} telah diserahkan kepada ${safeRecipient} melalui ${safeMethod}.`,
      type: 'paket',
      referenceId: pkg.packageNumber,
    });
    await writeAuditLog(
      actor,
      'SERAH_TERIMA',
      'packages',
      pkg.id,
      `Serah terima ${pkg.packageNumber} kepada ${safeRecipient} (${safeMethod})`,
    );
  } catch (postErr) {
    console.warn('Notification/audit write skipped after handover:', postErr);
  }
}

// === Outgoing Packages ===
export async function listOutgoingPackages(): Promise<OutgoingPackageRecord[]> {
  try {
    const q = query(collection(db, 'outgoingPackages'), where('shippingCost', '>=', 0), limit(100));
    const snap = await getDocs(q);
    return mapDocs<OutgoingPackageRecord>(snap).sort(
      (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'outgoingPackages');
  }
}

export async function createOutgoingPackage(
  data: Omit<OutgoingPackageRecord, 'id' | 'packageNumber' | 'createdByUid' | 'officerName' | 'createdAt' | 'updatedAt'>,
  actor: UserProfile,
): Promise<void> {
  try {
    const ref = doc(collection(db, 'outgoingPackages'));
    const packageNumber = generateNumber('PKO');
    await setDoc(ref, {
      packageNumber,
      senderName: data.senderName.slice(0, 120),
      recipientName: data.recipientName.slice(0, 120),
      destinationAddress: data.destinationAddress.slice(0, 300),
      recipientPhone: data.recipientPhone.slice(0, 32),
      courierName: data.courierName.slice(0, 80),
      trackingNumber: (data.trackingNumber || '').slice(0, 80),
      category: data.category.slice(0, 80),
      shippingDate: data.shippingDate.slice(0, 32),
      shippingCost: Math.max(0, Number(data.shippingCost) || 0),
      status: data.status,
      officerName: actor.fullName.slice(0, 120),
      note: (data.note || '').slice(0, 400),
      createdByUid: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(actor, 'PAKET_KELUAR', 'outgoingPackages', ref.id, `Catat paket keluar ${packageNumber} ke ${data.recipientName}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'outgoingPackages');
  }
}

export async function updateOutgoingStatus(
  id: string,
  status: OutgoingStatus,
  trackingNumber: string,
  note: string,
  actor: UserProfile,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'outgoingPackages', id), {
      status,
      trackingNumber: trackingNumber.slice(0, 80),
      note: note.slice(0, 400),
      officerName: actor.fullName.slice(0, 120),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(actor, 'UPDATE_PAKET_KELUAR', 'outgoingPackages', id, `Status diubah ke ${status}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `outgoingPackages/${id}`);
  }
}

// === Inventory & Immutable Ledger Transactions ===
export async function listInventoryItems(): Promise<InventoryItemRecord[]> {
  try {
    const q = query(collection(db, 'inventoryItems'), where('stockQty', '>=', 0), limit(150));
    const snap = await getDocs(q);
    return mapDocs<InventoryItemRecord>(snap).sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'inventoryItems');
  }
}

export async function listInventoryTransactions(): Promise<InventoryTxRecord[]> {
  try {
    const q = query(collection(db, 'inventoryTransactions'), where('qtyBefore', '>=', 0), limit(150));
    const snap = await getDocs(q);
    return mapDocs<InventoryTxRecord>(snap).sort(
      (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'inventoryTransactions');
  }
}

export async function createInventoryItem(
  data: {
    code: string;
    name: string;
    category: string;
    unit: string;
    initialStock: number;
    minStock: number;
    warehouseLocationCode: string;
    unitPrice: number;
    supplierName: string;
  },
  actor: UserProfile,
): Promise<void> {
  try {
    const itemRef = doc(collection(db, 'inventoryItems'));
    const initialStock = Math.max(0, Number(data.initialStock) || 0);
    const batch = writeBatch(db);
    batch.set(itemRef, {
      code: data.code.slice(0, 40),
      name: data.name.slice(0, 120),
      category: data.category.slice(0, 80),
      unit: data.unit.slice(0, 32),
      stockQty: initialStock,
      minStock: Math.max(0, Number(data.minStock) || 0),
      warehouseLocationCode: data.warehouseLocationCode.slice(0, 48),
      unitPrice: Math.max(0, Number(data.unitPrice) || 0),
      supplierName: (data.supplierName || '').slice(0, 120),
      status: 'Aktif',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (initialStock > 0) {
      const txRef = doc(collection(db, 'inventoryTransactions'));
      batch.set(txRef, {
        itemId: itemRef.id,
        itemCode: data.code.slice(0, 40),
        itemName: data.name.slice(0, 120),
        type: 'MASUK',
        qtyDelta: initialStock,
        qtyBefore: 0,
        qtyAfter: initialStock,
        referenceCode: 'SALDO-AWAL',
        note: 'Saldo awal pencatatan inventaris',
        actorUid: actor.uid,
        actorName: actor.fullName.slice(0, 120),
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await writeAuditLog(actor, 'TAMBAH_BARANG', 'inventoryItems', itemRef.id, `Barang baru ${data.code} - ${data.name} (stok awal ${initialStock})`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'inventoryItems');
  }
}

export async function recordInventoryTransaction(
  input: {
    itemId: string;
    type: InventoryTxRecord['type'];
    qtyInput: number; // for MASUK/KELUAR/TRANSFER magnitude; for OPNAME physical count; for PENYESUAIAN signed delta
    referenceCode: string;
    note: string;
  },
  actor: UserProfile,
): Promise<void> {
  try {
    let lowStockItemName = '';
    let lowStockQty = 0;

    await runTransaction(db, async (tx) => {
      const itemRef = doc(db, 'inventoryItems', input.itemId);
      const snap = await tx.get(itemRef);
      if (!snap.exists()) throw new Error('Barang inventaris tidak ditemukan.');
      const item = snap.data() as InventoryItemRecord;
      const before = Number(item.stockQty) || 0;
      let delta = 0;
      let after = before;

      if (input.type === 'MASUK') {
        delta = Math.abs(Number(input.qtyInput) || 0);
        after = before + delta;
      } else if (input.type === 'KELUAR') {
        delta = -Math.abs(Number(input.qtyInput) || 0);
        after = before + delta;
        if (after < 0) throw new Error(`Stok ${item.name} tidak mencukupi (tersedia ${before} ${item.unit}).`);
      } else if (input.type === 'OPNAME') {
        after = Math.max(0, Number(input.qtyInput) || 0);
        delta = after - before;
      } else {
        delta = Number(input.qtyInput) || 0;
        after = before + delta;
        if (after < 0) throw new Error('Penyesuaian menghasilkan stok negatif.');
      }

      tx.update(itemRef, {
        stockQty: after,
        updatedAt: serverTimestamp(),
      });
      const txRef = doc(collection(db, 'inventoryTransactions'));
      tx.set(txRef, {
        itemId: input.itemId,
        itemCode: item.code,
        itemName: item.name,
        type: input.type,
        qtyDelta: delta,
        qtyBefore: before,
        qtyAfter: after,
        referenceCode: input.referenceCode.slice(0, 64),
        note: input.note.slice(0, 300),
        actorUid: actor.uid,
        actorName: actor.fullName.slice(0, 120),
        createdAt: serverTimestamp(),
      });

      if (after <= item.minStock) {
        lowStockItemName = item.name;
        lowStockQty = after;
      }
    });

    if (lowStockItemName) {
      await createNotification({
        recipientUid: 'broadcast_staff',
        title: `Peringatan Stok Menipis: ${lowStockItemName}`,
        message: `Sisa stok ${lowStockItemName} saat ini ${lowStockQty}. Segera pertimbangkan pengadaan ulang.`,
        type: 'stok',
        referenceId: input.referenceCode,
      });
    }
    await writeAuditLog(
      actor,
      `STOK_${input.type}`,
      'inventoryTransactions',
      input.itemId,
      `${input.type} (${input.referenceCode}) - ${input.note}`,
    );
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Stok') || error.message.includes('negatif'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'inventoryTransactions');
  }
}

// === Distribution Requests ===
export async function listDistributionRequests(): Promise<DistributionRequestRecord[]> {
  try {
    const q = query(collection(db, 'distributionRequests'), where('quantity', '>', 0), limit(120));
    const snap = await getDocs(q);
    return mapDocs<DistributionRequestRecord>(snap).sort(
      (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'distributionRequests');
  }
}

export async function createDistributionRequest(
  input: {
    unitName: string;
    item: InventoryItemRecord;
    quantity: number;
    priority: DistributionRequestRecord['priority'];
    reason: string;
    notes: string;
  },
  actor: UserProfile,
): Promise<void> {
  try {
    const ref = doc(collection(db, 'distributionRequests'));
    const requestNumber = generateNumber('PRB');
    await setDoc(ref, {
      requestNumber,
      unitName: input.unitName.slice(0, 80),
      requesterUid: actor.uid,
      requesterName: actor.fullName.slice(0, 120),
      itemId: input.item.id,
      itemCode: input.item.code,
      itemName: input.item.name,
      quantity: Math.max(1, Number(input.quantity) || 1),
      unit: input.item.unit,
      priority: input.priority,
      reason: input.reason.slice(0, 300),
      notes: (input.notes || '').slice(0, 300),
      status: 'Menunggu Persetujuan',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await createNotification({
      recipientUid: 'broadcast_staff',
      title: `Permintaan Logistik Baru: ${requestNumber}`,
      message: `Unit ${input.unitName} mengajukan ${input.quantity} ${input.item.unit} ${input.item.name}.`,
      type: 'logistik',
      referenceId: requestNumber,
    });
    await writeAuditLog(actor, 'AJUKAN_LOGISTIK', 'distributionRequests', ref.id, `${requestNumber} oleh ${input.unitName}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'distributionRequests');
  }
}

export async function updateDistributionRequestStatus(
  req: DistributionRequestRecord,
  newStatus: RequestStatus,
  actor: UserProfile,
  extra?: { rejectionReason?: string; notes?: string },
): Promise<void> {
  try {
    if (newStatus === 'Diproses Gudang') {
      // Automatically record KELUAR transaction atomically before advancing status
      await recordInventoryTransaction(
        {
          itemId: req.itemId,
          type: 'KELUAR',
          qtyInput: req.quantity,
          referenceCode: req.requestNumber,
          note: `Distribusi ke unit ${req.unitName} (${req.reason})`,
        },
        actor,
      );
    }

    const patch: Record<string, unknown> = {
      status: newStatus,
      updatedAt: serverTimestamp(),
    };
    if (newStatus === 'Disetujui' || newStatus === 'Ditolak') {
      patch.approvedByName = actor.fullName.slice(0, 120);
    }
    if (extra?.rejectionReason) {
      patch.rejectionReason = extra.rejectionReason.slice(0, 300);
    }
    if (extra?.notes) {
      patch.notes = extra.notes.slice(0, 300);
    }

    await updateDoc(doc(db, 'distributionRequests', req.id), patch);
    await writeAuditLog(actor, 'STATUS_PERMINTAAN', 'distributionRequests', req.id, `${req.requestNumber} → ${newStatus}`);
  } catch (error) {
    if (error instanceof Error && error.message.includes('Stok')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, `distributionRequests/${req.id}`);
  }
}

// === Purchase Orders ===
export async function listPurchaseOrders(): Promise<PurchaseOrderRecord[]> {
  try {
    const q = query(collection(db, 'purchaseOrders'), where('orderedQty', '>', 0), limit(120));
    const snap = await getDocs(q);
    return mapDocs<PurchaseOrderRecord>(snap).sort(
      (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'purchaseOrders');
  }
}

export async function createPurchaseOrder(
  input: {
    supplierName: string;
    item: InventoryItemRecord;
    orderedQty: number;
    unitPrice: number;
    notes: string;
  },
  actor: UserProfile,
): Promise<void> {
  try {
    const qty = Math.max(1, Number(input.orderedQty) || 1);
    const price = Math.max(0, Number(input.unitPrice) || 0);
    const ref = doc(collection(db, 'purchaseOrders'));
    const poNumber = generateNumber('PO');
    await setDoc(ref, {
      poNumber,
      supplierName: input.supplierName.slice(0, 120),
      itemId: input.item.id,
      itemCode: input.item.code,
      itemName: input.item.name,
      orderedQty: qty,
      receivedQty: 0,
      unit: input.item.unit,
      unitPrice: price,
      totalCost: qty * price,
      status: 'Menunggu Persetujuan',
      notes: (input.notes || '').slice(0, 400),
      requestedByUid: actor.uid,
      requestedByName: actor.fullName.slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await createNotification({
      recipientUid: 'broadcast_staff',
      title: `Purchase Order Baru: ${poNumber}`,
      message: `Pengadaan ${qty} ${input.item.unit} ${input.item.name} dari ${input.supplierName}.`,
      type: 'pengadaan',
      referenceId: poNumber,
    });
    await writeAuditLog(actor, 'BUAT_PO', 'purchaseOrders', ref.id, `${poNumber} - ${input.item.name} (${qty})`);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'purchaseOrders');
  }
}

export async function updatePOStatus(
  po: PurchaseOrderRecord,
  newStatus: POStatus,
  actor: UserProfile,
  notes?: string,
): Promise<void> {
  try {
    const patch: Record<string, unknown> = {
      status: newStatus,
      updatedAt: serverTimestamp(),
    };
    if (newStatus === 'Disetujui' || newStatus === 'Ditolak') {
      patch.approvedByName = actor.fullName.slice(0, 120);
    }
    if (notes) patch.notes = notes.slice(0, 400);
    await updateDoc(doc(db, 'purchaseOrders', po.id), patch);
    await writeAuditLog(actor, 'STATUS_PO', 'purchaseOrders', po.id, `${po.poNumber} → ${newStatus}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `purchaseOrders/${po.id}`);
  }
}

export async function receivePurchaseOrderGoods(
  po: PurchaseOrderRecord,
  actualQty: number,
  condition: string,
  notes: string,
  actor: UserProfile,
): Promise<void> {
  const qty = Math.max(1, Number(actualQty) || 0);
  const totalReceived = (po.receivedQty || 0) + qty;
  const newStatus: POStatus =
    totalReceived >= po.orderedQty ? 'Diterima Penuh' : 'Diterima Sebagian';

  try {
    await recordInventoryTransaction(
      {
        itemId: po.itemId,
        type: 'MASUK',
        qtyInput: qty,
        referenceCode: po.poNumber,
        note: `Penerimaan barang PO (${condition}). ${notes}`,
      },
      actor,
    );
    await updateDoc(doc(db, 'purchaseOrders', po.id), {
      receivedQty: totalReceived,
      receivedCondition: condition.slice(0, 120),
      status: newStatus,
      notes: notes.slice(0, 400),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(actor, 'TERIMA_PO', 'purchaseOrders', po.id, `${po.poNumber} diterima ${qty} ${po.unit}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `purchaseOrders/${po.id}`);
  }
}

// === Complaints ===
export async function listComplaints(user: UserProfile): Promise<ComplaintRecord[]> {
  try {
    const q = isStaffRole(user.role)
      ? query(collection(db, 'complaints'), limit(120))
      : query(collection(db, 'complaints'), where('reporterUid', '==', user.uid), limit(50));
    const snap = await getDocs(q);
    return mapDocs<ComplaintRecord>(snap).sort(
      (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'complaints');
  }
}

export async function createComplaint(
  input: { packageNumber: string; category: ComplaintCategory; description: string },
  actor: UserProfile,
): Promise<void> {
  try {
    const ref = doc(collection(db, 'complaints'));
    const ticketNumber = generateNumber('ADU');
    await setDoc(ref, {
      ticketNumber,
      packageNumber: input.packageNumber.slice(0, 40),
      reporterUid: actor.uid,
      reporterName: actor.fullName.slice(0, 120),
      category: input.category,
      description: input.description.slice(0, 600),
      status: 'Pengaduan Baru',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await createNotification({
      recipientUid: 'broadcast_staff',
      title: `Pengaduan Baru: ${ticketNumber}`,
      message: `${actor.fullName} melaporkan ${input.category} pada paket ${input.packageNumber}.`,
      type: 'pengaduan',
      referenceId: ticketNumber,
    });
    await writeAuditLog(actor, 'BUAT_ADUAN', 'complaints', ref.id, `${ticketNumber} - ${input.category}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'complaints');
  }
}

export async function updateComplaint(
  id: string,
  status: ComplaintStatus,
  responseNote: string,
  actor: UserProfile,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'complaints', id), {
      status,
      responseNote: responseNote.slice(0, 500),
      handledByName: actor.fullName.slice(0, 120),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(actor, 'TINDAK_ADUAN', 'complaints', id, `Status pengaduan → ${status}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `complaints/${id}`);
  }
}

// === Policies ===
export async function getSystemPolicy(): Promise<PolicyRecord> {
  try {
    const ref = doc(db, 'policies', 'default');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      return { id: 'default', ...DEFAULT_POLICY, updatedAt: null };
    }
    return { id: snap.id, ...(snap.data() as Omit<PolicyRecord, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'policies/default');
  }
}

export async function saveSystemPolicy(
  data: Omit<PolicyRecord, 'id' | 'updatedAt' | 'updatedByName'>,
  actor: UserProfile,
): Promise<void> {
  try {
    await setDoc(doc(db, 'policies', 'default'), {
      ...data,
      maxPackagesPerWeek: Math.max(0, Number(data.maxPackagesPerWeek) || 0),
      maxStorageDays: Math.max(1, Number(data.maxStorageDays) || 14),
      updatedByName: actor.fullName.slice(0, 120),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(actor, 'SIMPAN_ATURAN', 'policies', 'default', 'Memperbarui aturan paket pesantren');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'policies/default');
  }
}

// === Explicit One-Time Seed for Super Admin ===
export async function checkSeedStatus(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'meta', 'seed'));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function seedInitialOperationalData(actor: UserProfile): Promise<void> {
  if (actor.role !== 'super_admin') {
    throw new Error('Hanya Super Admin yang dapat memuat data awal operasional.');
  }
  const sentinelRef = doc(db, 'meta', 'seed');
  const sentinelSnap = await getDoc(sentinelRef);
  if (sentinelSnap.exists()) {
    throw new Error('Data awal operasional sudah pernah dimuat sebelumnya.');
  }

  try {
    const batch = writeBatch(db);
    // Dormitories
    const dorms = [
      { code: 'ASR-PA1', name: 'Asrama Putra Al-Farabi', description: 'Asrama jenjang MTs Putra', meta1: 'Putra' },
      { code: 'ASR-PA2', name: 'Asrama Putra Ibnu Sina', description: 'Asrama jenjang MA Putra', meta1: 'Putra' },
      { code: 'ASR-PI1', name: 'Asrama Putri Khadijah', description: 'Asrama jenjang MTs/MA Putri', meta1: 'Putri' },
    ];
    dorms.forEach((d) => batch.set(doc(collection(db, 'dormitories')), { ...d, isActive: true, createdAt: serverTimestamp() }));

    // Units
    const units = [
      { code: 'UNT-ASR', name: 'Asrama Putra & Putri', description: 'Pengelolaan hunian santri' },
      { code: 'UNT-DPR', name: 'Dapur Umum', description: 'Konsumsi harian pesantren' },
      { code: 'UNT-KBR', name: 'Kebersihan & Lingkungan', description: 'Sanitasi dan perawatan' },
      { code: 'UNT-UKS', name: 'Unit Kesehatan Santri (UKS)', description: 'Layanan kesehatan' },
      { code: 'UNT-TU', name: 'Tata Usaha & Pendidikan', description: 'Administrasi madrasah' },
    ];
    units.forEach((u) => batch.set(doc(collection(db, 'units')), { ...u, isActive: true, createdAt: serverTimestamp() }));

    // Couriers
    const couriers = ['JNE', 'J&T Express', 'SiCepat', 'Pos Indonesia', 'Anteraja', 'Pengiriman Langsung'];
    couriers.forEach((name, idx) =>
      batch.set(doc(collection(db, 'couriers')), {
        code: `EXP-0${idx + 1}`,
        name,
        isActive: true,
        createdAt: serverTimestamp(),
      }),
    );

    // Storage Locations
    const racks = [
      { code: 'G1-R01-S01', name: 'Gedung 1 · Rak 01 · Slot 01', meta1: 'Paket' },
      { code: 'G1-R01-S02', name: 'Gedung 1 · Rak 01 · Slot 02', meta1: 'Paket' },
      { code: 'G1-R02-S05', name: 'Gedung 1 · Rak 02 · Slot 05', meta1: 'Paket' },
      { code: 'G2-LOG-A01', name: 'Gudang Utama · Rak A01', meta1: 'Gudang' },
      { code: 'G2-LOG-B02', name: 'Gudang Utama · Rak B02', meta1: 'Gudang' },
    ];
    racks.forEach((r) => batch.set(doc(collection(db, 'storageLocations')), { ...r, isActive: true, createdAt: serverTimestamp() }));

    // Suppliers
    batch.set(doc(collection(db, 'suppliers')), {
      code: 'SUP-001',
      name: 'CV Amanah Logistik Nusantara',
      description: 'Penyedia kebutuhan asrama, kebersihan, dan ATK',
      meta1: '021-8890-1234',
      meta2: 'order@amanahlogistik.co.id',
      isActive: true,
      createdAt: serverTimestamp(),
    });

    // Sample Students (3)
    const studentRefs = [
      {
        nis: '2026001',
        fullName: 'Muhammad Zaidan Hakim',
        gender: 'Putra' as const,
        grade: 'Kelas VIII MTs',
        dormitoryName: 'Asrama Putra Al-Farabi',
        roomName: 'Kamar 104',
        parentName: 'H. Ahmad Fauzi',
        parentPhone: '081234567890',
        status: 'Aktif' as const,
      },
      {
        nis: '2026002',
        fullName: 'Aisyah Rahma Putri',
        gender: 'Putri' as const,
        grade: 'Kelas X MA',
        dormitoryName: 'Asrama Putri Khadijah',
        roomName: 'Kamar 202',
        parentName: 'Hj. Siti Aminah',
        parentPhone: '081345678901',
        status: 'Aktif' as const,
      },
      {
        nis: '2026003',
        fullName: 'Abdullah Fathi Rahman',
        gender: 'Putra' as const,
        grade: 'Kelas XI MA',
        dormitoryName: 'Asrama Putra Ibnu Sina',
        roomName: 'Kamar 301',
        parentName: 'Drs. Ridwan Kamil',
        parentPhone: '081567890123',
        status: 'Aktif' as const,
      },
    ];
    const sIds: string[] = [];
    studentRefs.forEach((s) => {
      const sRef = doc(collection(db, 'students'));
      sIds.push(sRef.id);
      batch.set(sRef, { ...s, ownerUid: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    });

    // Sample Inventory Items (3)
    const invSeeds = [
      {
        code: 'BRG-KBR-001',
        name: 'Sabun Pel Lantai Disinfektan (5L)',
        category: 'Peralatan Kebersihan',
        unit: 'Jerigen',
        stockQty: 18,
        minStock: 10,
        warehouseLocationCode: 'G2-LOG-A01',
        unitPrice: 75000,
        supplierName: 'CV Amanah Logistik Nusantara',
      },
      {
        code: 'BRG-ATK-002',
        name: 'Kertas HVS A4 80gsm',
        category: 'Perlengkapan Kantor',
        unit: 'Rim',
        stockQty: 6,
        minStock: 12,
        warehouseLocationCode: 'G2-LOG-B02',
        unitPrice: 54000,
        supplierName: 'CV Amanah Logistik Nusantara',
      },
      {
        code: 'BRG-ASR-003',
        name: 'Seprei Katun Asrama Standar',
        category: 'Perlengkapan Asrama',
        unit: 'Pcs',
        stockQty: 40,
        minStock: 15,
        warehouseLocationCode: 'G2-LOG-A01',
        unitPrice: 85000,
        supplierName: 'CV Amanah Logistik Nusantara',
      },
    ];
    invSeeds.forEach((item) => {
      const iRef = doc(collection(db, 'inventoryItems'));
      batch.set(iRef, { ...item, status: 'Aktif', createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      const txRef = doc(collection(db, 'inventoryTransactions'));
      batch.set(txRef, {
        itemId: iRef.id,
        itemCode: item.code,
        itemName: item.name,
        type: 'MASUK',
        qtyDelta: item.stockQty,
        qtyBefore: 0,
        qtyAfter: item.stockQty,
        referenceCode: 'INISIALISASI',
        note: 'Saldo awal master data operasional',
        actorUid: actor.uid,
        actorName: actor.fullName.slice(0, 120),
        createdAt: serverTimestamp(),
      });
    });

    // Default policy
    batch.set(doc(db, 'policies', 'default'), {
      ...DEFAULT_POLICY,
      updatedByName: actor.fullName.slice(0, 120),
      updatedAt: serverTimestamp(),
    });

    // Mark sentinel
    batch.set(sentinelRef, { seededBy: actor.uid, seededAt: serverTimestamp() });

    await batch.commit();
    await writeAuditLog(actor, 'SEED_OPERASIONAL', 'meta', 'seed', 'Memuat master data awal SIMLOG (asrama, unit, ekspedisi, rak, santri, inventaris)');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'meta/seed');
  }
}

export function exportToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const esc = (val: string | number) => `"${String(val ?? '').replaceAll('"', '""')}"`;
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
