import type { Timestamp } from 'firebase/firestore';

export const ADMIN_EMAIL = 'vianaismaa@gmail.com';

export const POSISI_PENEMPATAN_OPTIONS = [
  'Desain Grafis & Konten',
  'Pengelolaan Media Sosial',
  'Jurnalistik & Copywriting',
  'Videografi & Editing',
  'Dokumentasi & Publikasi',
  'Hubungan Masyarakat & Protokol',
] as const;

export const KATEGORI_TUGAS_OPTIONS = [
  'Desain Infografis',
  'Konten Media Sosial / Reels',
  'Rilis Berita & Artikel',
  'Materi Publikasi Acara',
  'Video Dokumentasi & Motion',
  'Administrasi & Layanan Informasi',
] as const;

export const VALIDATION_LIMITS = {
  NAMA_MIN: 2,
  NAMA_MAX: 120,
  EMAIL_MAX: 160,
  SEKOLAH_MIN: 2,
  SEKOLAH_MAX: 160,
  POSISI_MIN: 2,
  POSISI_MAX: 100,
  JUDUL_MIN: 2,
  JUDUL_MAX: 180,
  DESKRIPSI_MAX: 1000,
  KATEGORI_MIN: 2,
  KATEGORI_MAX: 80,
  LINK_MAX: 500,
  CATATAN_ADMIN_MAX: 500,
  CATATAN_ABSEN_MAX: 400,
  NO_HP_MAX: 25,
  NIM_MAX: 40,
  JURUSAN_MAX: 120,
  ALAMAT_MAX: 250,
  DATE_REGEX: /^\d{4}-\d{2}-\d{2}$/,
  HTTP_URL_REGEX: /^https?:\/\/.+/,
} as const;

export type TaskStatus = 'proses' | 'selesai' | 'revisi' | 'disetujui';
export type AttendanceStatus = 'Hadir' | 'Izin' | 'Sakit';

export interface InternProfile {
  id: string;
  uid: string;
  nama: string;
  email: string;
  asalSekolah: string;
  posisiPenempatan: string;
  noHp?: string;
  nimNis?: string;
  jurusan?: string;
  periodeMulai?: string;
  periodeSelesai?: string;
  alamat?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TaskItem {
  id: string;
  internUid: string;
  internNama: string;
  asalSekolah: string;
  posisiPenempatan: string;
  judulTugas: string;
  deskripsi: string;
  kategori: string;
  linkCanva: string;
  status: TaskStatus;
  tanggalTugas: string;
  catatanAdmin: string;
  emailNotified: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AttendanceRecord {
  id: string;
  internUid: string;
  internNama: string;
  asalSekolah: string;
  posisiPenempatan: string;
  tanggal: string;
  statusKehadiran: AttendanceStatus;
  jamMasuk: string;
  jamPulang: string;
  catatan: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface EmailNotificationLog {
  id: string;
  taskId: string;
  internUid: string;
  internNama: string;
  judulTugas: string;
  recipientEmail: string;
  deliveryStatus: 'sent' | 'simulated';
  providerMessage: string;
  sentAt?: Timestamp | null;
}
