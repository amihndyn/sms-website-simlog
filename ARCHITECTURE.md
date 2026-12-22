# Arsitektur Sistem SIMLOG Pesantren

Dokumen ini mendefinisikan arsitektur sistem, Entity Relationship Diagram (ERD), matriks hak akses (RBAC), dan alur operasional SIMLOG Pesantren.

## 1. Arsitektur Tingkat Tinggi

- **Frontend**: React 19 + TypeScript + Tailwind CSS v4 + Recharts + Lucide Icons + QR Code generator/scanner.
- **Database & Autentikasi**: Firebase Cloud Firestore (Enterprise) + Firebase Authentication (Google Sign-In).
- **Keamanan & Validasi**: Aturan keamanan Firestore (`firestore.rules`) dengan validasi skema ketat, pemisahan PII, transaksi atomik untuk mutasi stok dan serah terima paket, serta audit log immutable.
- **Integrasi Opsional**: Service abstraction WhatsApp (`src/services/whatsapp.ts`) yang berjalan aman tanpa dependensi wajib saat `WHATSAPP_API_URL` / `WHATSAPP_API_TOKEN` belum dikonfigurasi.

## 2. Entity Relationship Diagram (Ringkas)

```text
users (uid PK, role, dormitoryId, unitId)
   ├── 1:N → packages.receivedByUid
   ├── 1:N → distributionRequests.requesterUid
   ├── 1:N → purchaseOrders.requestedByUid
   ├── 1:N → complaints.reporterUid
   └── 1:N → auditLogs.actorUid

students (studentId PK, nis, dormitoryName, roomName, ownerUid)
   └── 1:N → packages (packageId PK, packageNumber, qrToken, storageLocationCode, status, isTerminal)
                 └── 1:N → packages/{packageId}/history (immutable timeline)

inventoryItems (itemId PK, code, stockQty, minStock)
   ├── 1:N → inventoryTransactions (immutable ledger)
   ├── 1:N → distributionRequests
   └── 1:N → purchaseOrders

dormitories / rooms / units / couriers / storageLocations / suppliers (Master Data)
outgoingPackages (Paket Keluar Pesantren)
notifications (Notifikasi Internal + Status WhatsApp Opsional)
policies (Aturan Paket & Kebijakan Pesantren)
```

## 3. Matriks Hak Akses (7 Role)

| Modul | Super Admin | Petugas Paket | Petugas Gudang | Kurir | Pengurus Asrama | Santri / Ortu | Pimpinan |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Dashboard | Penuh | Operasional | Gudang | Pengantaran | Asrama | Pribadi | Eksekutif |
| Data Santri | Penuh | Baca/Catat | — | — | Baca/Catat | Milik Sendiri | Baca |
| Paket Masuk & QR | Penuh | Penuh | — | Baca/Scan | Baca/Asrama | Milik Sendiri | Baca |
| Penyimpanan Rak | Penuh | Penuh | Baca/Atur | Baca | Baca | — | Baca |
| Serah Terima | Penuh | Penuh | — | Penuh | Penuh | Konfirmasi | Baca |
| Paket Keluar | Penuh | Penuh | — | Baca/Update | — | — | Persetujuan |
| Inventaris & Mutasi | Penuh | — | Penuh | — | Baca | — | Baca |
| Permintaan Unit | Penuh | Ajukan | Proses | — | Ajukan | — | Setujui/Tolak |
| Pengadaan (PO) | Penuh | — | Buat/Terima | — | — | — | Setujui/Tolak |
| Pengaduan | Penuh | Tindak | — | — | Tindak | Ajukan/Baca | Baca/Tindak |
| Laporan & Export | Penuh | Terbatas | Gudang | — | Asrama | — | Penuh |
| Aturan & Akun | Penuh | Baca | Baca | Baca | Baca | Baca | Aturan |

## 4. Alur Operasional Utama

1. **Paket Masuk**: Penerimaan ekspedisi → Pilih santri (NIS/nama) → Nomor otomatis `PKT-YYYY-XXXXXX` → QR Code acak (tanpa PII) → Tetapkan rak (`G1-R02-S05`) → Catat timeline → Notifikasi internal (dan WhatsApp jika aktif).
2. **Serah Terima**: Scan/cari QR atau nomor paket → Verifikasi identitas & PIN pengambilan → Catat metode penyerahan & bukti penerima → Status berubah `Diterima Santri` / `Paket Selesai` (terkunci dari penyerahan ulang).
3. **Logistik & Stok**: Perubahan stok **hanya** melalui transaksi atomik (`MASUK`, `KELUAR`, `TRANSFER`, `PENYESUAIAN`, `OPNAME`) yang menulis `inventoryTransactions` secara bersamaan.
4. **Permintaan Unit & Pengadaan**: Unit mengajukan → Pimpinan menyetujui/menolak → Gudang memproses (stok berkurang otomatis lewat transaksi keluar) / PO diterima (stok bertambah lewat transaksi masuk).
