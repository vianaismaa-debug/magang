import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  BarChart3,
  CalendarCheck2,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Link2,
  LogOut,
  Mail,
  MessageSquareWarning,
  Pencil,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { exportToExcel, exportToPdf } from '../lib/exportReports';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  clampText,
  formatIndonesianDate,
  sanitizeExternalUrl,
  todayWibDate,
  validateInternProfileInput,
} from '../lib/validation';
import {
  POSISI_PENEMPATAN_OPTIONS,
  VALIDATION_LIMITS,
  type AttendanceRecord,
  type AttendanceStatus,
  type EmailNotificationLog,
  type InternProfile,
  type TaskItem,
  type TaskStatus,
} from '../types';
import { AttendanceStatusText, TaskStatusText } from './StatusText';
import { BiodataFormFields, type BiodataFormState } from './BiodataFormFields';
import { BrandLogoMark, InitialsAvatar } from './BrandMark';
import { InternTasksBarChart } from './InternTasksBarChart';

interface AdminDashboardProps {
  user: User;
  onSignOut: () => Promise<void>;
}

type AdminTab = 'rekap' | 'absensi' | 'magang' | 'email';
type DatePreset = 'semua' | 'hari_ini' | '7_hari' | 'bulan_ini' | 'kustom';

function shiftDateString(baseDate: string, deltaDays: number): string {
  const [y, m, d] = baseDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function AdminDashboard({ user, onSignOut }: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('rekap');
  const [interns, setInterns] = useState<InternProfile[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [attendances, setAttendances] = useState<AttendanceRecord[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailNotificationLog[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const today = todayWibDate();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedInternUid, setSelectedInternUid] = useState<string>('semua');
  const [selectedPosisi, setSelectedPosisi] = useState<string>('semua');
  const [taskStatusFilter, setTaskStatusFilter] = useState<'semua' | TaskStatus>('semua');
  const [attendanceStatusFilter, setAttendanceStatusFilter] = useState<'semua' | AttendanceStatus>('semua');
  const [datePreset, setDatePreset] = useState<DatePreset>('semua');
  const [customStartDate, setCustomStartDate] = useState(shiftDateString(today, -30));
  const [customEndDate, setCustomEndDate] = useState(today);

  // Admin review / revision modal
  const [revisionTask, setRevisionTask] = useState<TaskItem | null>(null);
  const [revisionNotes, setRevisionNotes] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Email configuration & test state
  const [smtpStatus, setSmtpStatus] = useState<{
    smtpConfigured: boolean;
    recipientEmail: string;
  } | null>(null);
  const [testRecipient, setTestRecipient] = useState(user.email || '');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Admin Biodata Add/Edit Modal
  const [biodataModalOpen, setBiodataModalOpen] = useState(false);
  const [editingIntern, setEditingIntern] = useState<InternProfile | null>(null);
  const [biodataForm, setBiodataForm] = useState<BiodataFormState>({
    nama: '',
    email: '',
    nimNis: '',
    noHp: '',
    asalSekolah: '',
    jurusan: '',
    posisiOption: POSISI_PENEMPATAN_OPTIONS[0],
    posisiCustom: '',
    periodeMulai: '',
    periodeSelesai: '',
    alamat: '',
  });
  const [savingBiodata, setSavingBiodata] = useState(false);

  useEffect(() => {
    setLoading(true);

    const unsubInterns = onSnapshot(
      collection(db, 'interns'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<InternProfile, 'id'>) }))
          .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
        setInterns(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'interns')
    );

    const unsubTasks = onSnapshot(
      query(collection(db, 'tasks'), orderBy('tanggalTugas', 'desc')),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TaskItem, 'id'>),
        }));
        setTasks(list);
        setLoading(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'tasks')
    );

    const unsubAtt = onSnapshot(
      query(collection(db, 'attendances'), orderBy('tanggal', 'desc')),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AttendanceRecord, 'id'>),
        }));
        setAttendances(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'attendances')
    );

    const unsubLogs = onSnapshot(
      query(collection(db, 'emailLogs'), orderBy('sentAt', 'desc')),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<EmailNotificationLog, 'id'>),
        }));
        setEmailLogs(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'emailLogs')
    );

    return () => {
      unsubInterns();
      unsubTasks();
      unsubAtt();
      unsubLogs();
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function loadEmailStatus() {
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/email-status', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok && active) {
          const data = (await res.json()) as {
            smtpConfigured: boolean;
            recipientEmail: string;
          };
          setSmtpStatus(data);
          setTestRecipient(data.recipientEmail || user.email || '');
        }
      } catch {
        // Silent fallback if backend status check is unavailable
      }
    }
    void loadEmailStatus();
    return () => {
      active = false;
    };
  }, [user]);

  const activeDateRange = useMemo(() => {
    switch (datePreset) {
      case 'hari_ini':
        return { start: today, end: today, label: `Hari Ini (${formatIndonesianDate(today)})` };
      case '7_hari': {
        const start = shiftDateString(today, -6);
        return {
          start,
          end: today,
          label: `7 Hari Terakhir (${formatIndonesianDate(start)} – ${formatIndonesianDate(today)})`,
        };
      }
      case 'bulan_ini': {
        const start = `${today.slice(0, 7)}-01`;
        return {
          start,
          end: today,
          label: `Bulan Ini (${formatIndonesianDate(start)} – ${formatIndonesianDate(today)})`,
        };
      }
      case 'kustom':
        return {
          start: customStartDate,
          end: customEndDate,
          label: `${formatIndonesianDate(customStartDate)} – ${formatIndonesianDate(customEndDate)}`,
        };
      case 'semua':
      default:
        return { start: '', end: '', label: 'Semua Periode' };
    }
  }, [datePreset, today, customStartDate, customEndDate]);

  const posisiOptions = useMemo(() => {
    const set = new Set<string>(POSISI_PENEMPATAN_OPTIONS);
    interns.forEach((i) => {
      if (i.posisiPenempatan) set.add(i.posisiPenempatan);
    });
    return Array.from(set);
  }, [interns]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (selectedInternUid !== 'semua' && t.internUid !== selectedInternUid) return false;
      if (selectedPosisi !== 'semua' && t.posisiPenempatan !== selectedPosisi) return false;
      if (taskStatusFilter !== 'semua' && t.status !== taskStatusFilter) return false;
      if (activeDateRange.start && t.tanggalTugas < activeDateRange.start) return false;
      if (activeDateRange.end && t.tanggalTugas > activeDateRange.end) return false;
      if (q) {
        const hay = `${t.internNama} ${t.asalSekolah} ${t.posisiPenempatan} ${t.judulTugas} ${t.kategori}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    tasks,
    selectedInternUid,
    selectedPosisi,
    taskStatusFilter,
    activeDateRange,
    searchQuery,
  ]);

  const filteredAttendances = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return attendances.filter((a) => {
      if (selectedInternUid !== 'semua' && a.internUid !== selectedInternUid) return false;
      if (selectedPosisi !== 'semua' && a.posisiPenempatan !== selectedPosisi) return false;
      if (attendanceStatusFilter !== 'semua' && a.statusKehadiran !== attendanceStatusFilter)
        return false;
      if (activeDateRange.start && a.tanggal < activeDateRange.start) return false;
      if (activeDateRange.end && a.tanggal > activeDateRange.end) return false;
      if (q) {
        const hay = `${a.internNama} ${a.asalSekolah} ${a.posisiPenempatan} ${a.catatan}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    attendances,
    selectedInternUid,
    selectedPosisi,
    attendanceStatusFilter,
    activeDateRange,
    searchQuery,
  ]);

  const kpiStats = useMemo(() => {
    const hadirHariIni = attendances.filter(
      (a) => a.tanggal === today && a.statusKehadiran === 'Hadir'
    ).length;
    const selesaiDisetujui = tasks.filter(
      (t) => t.status === 'selesai' || t.status === 'disetujui'
    ).length;
    const menungguTinjauan = tasks.filter((t) => t.status === 'selesai').length;
    const completionRate =
      tasks.length > 0 ? Math.round((selesaiDisetujui / tasks.length) * 100) : 0;

    return {
      totalMagang: interns.length,
      hadirHariIni,
      totalTugas: tasks.length,
      selesaiDisetujui,
      menungguTinjauan,
      completionRate,
    };
  }, [interns, tasks, attendances, today]);

  // Real-time auto-recap per intern (reflecting active date & search filters)
  const internRecaps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return interns
      .filter((intern) => {
        if (selectedInternUid !== 'semua' && intern.uid !== selectedInternUid) return false;
        if (selectedPosisi !== 'semua' && intern.posisiPenempatan !== selectedPosisi) return false;
        if (q) {
          const hay = `${intern.nama} ${intern.asalSekolah} ${intern.posisiPenempatan}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((intern) => {
        const internTasks = filteredTasks.filter((t) => t.internUid === intern.uid);
        const internAtts = filteredAttendances.filter((a) => a.internUid === intern.uid);

        const totalTugas = internTasks.length;
        const selesai = internTasks.filter(
          (t) => t.status === 'selesai' || t.status === 'disetujui'
        ).length;
        const disetujui = internTasks.filter((t) => t.status === 'disetujui').length;
        const prosesRevisi = totalTugas - selesai;
        const progressPct = totalTugas > 0 ? Math.round((selesai / totalTugas) * 100) : 0;

        const hadir = internAtts.filter((a) => a.statusKehadiran === 'Hadir').length;
        const izin = internAtts.filter((a) => a.statusKehadiran === 'Izin').length;
        const sakit = internAtts.filter((a) => a.statusKehadiran === 'Sakit').length;
        const hadirHariIni = attendances.some(
          (a) => a.internUid === intern.uid && a.tanggal === today && a.statusKehadiran === 'Hadir'
        );

        return {
          intern,
          totalTugas,
          selesai,
          disetujui,
          prosesRevisi,
          progressPct,
          hadir,
          izin,
          sakit,
          hadirHariIni,
        };
      });
  }, [
    interns,
    filteredTasks,
    filteredAttendances,
    attendances,
    selectedInternUid,
    selectedPosisi,
    searchQuery,
    today,
  ]);

  // Statistics for Recharts bar chart (keeps all peer bars visible when filtering a single intern)
  const chartRecaps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return interns
      .filter((intern) => {
        if (selectedPosisi !== 'semua' && intern.posisiPenempatan !== selectedPosisi) return false;
        if (q) {
          const hay = `${intern.nama} ${intern.asalSekolah} ${intern.posisiPenempatan}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((intern) => {
        const internTasks = tasks.filter((t) => {
          if (t.internUid !== intern.uid) return false;
          if (activeDateRange.start && t.tanggalTugas < activeDateRange.start) return false;
          if (activeDateRange.end && t.tanggalTugas > activeDateRange.end) return false;
          return true;
        });

        const totalTugas = internTasks.length;
        const selesai = internTasks.filter(
          (t) => t.status === 'selesai' || t.status === 'disetujui'
        ).length;
        const disetujui = internTasks.filter((t) => t.status === 'disetujui').length;
        const prosesRevisi = totalTugas - selesai;
        const progressPct = totalTugas > 0 ? Math.round((selesai / totalTugas) * 100) : 0;

        return {
          intern,
          totalTugas,
          selesai,
          disetujui,
          prosesRevisi,
          progressPct,
        };
      });
  }, [interns, tasks, selectedPosisi, searchQuery, activeDateRange]);

  async function handleApproveTask(task: TaskItem) {
    setActionLoadingId(task.id);
    setBanner(null);
    try {
      await updateDoc(doc(db, 'tasks', task.id), {
        status: 'disetujui',
        updatedAt: serverTimestamp(),
      });
      setBanner({
        type: 'success',
        text: `Tugas "${task.judulTugas}" milik ${task.internNama} telah disetujui.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tasks/${task.id}`);
    } finally {
      setActionLoadingId(null);
    }
  }

  async function handleSubmitRevision(e: React.FormEvent) {
    e.preventDefault();
    if (!revisionTask) return;
    setActionLoadingId(revisionTask.id);
    setBanner(null);
    try {
      await updateDoc(doc(db, 'tasks', revisionTask.id), {
        status: 'revisi',
        catatanAdmin: clampText(revisionNotes, VALIDATION_LIMITS.CATATAN_ADMIN_MAX),
        updatedAt: serverTimestamp(),
      });
      setBanner({
        type: 'success',
        text: `Permintaan revisi dikirim untuk tugas "${revisionTask.judulTugas}".`,
      });
      setRevisionTask(null);
      setRevisionNotes('');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tasks/${revisionTask.id}`);
    } finally {
      setActionLoadingId(null);
    }
  }

  async function handleDeleteTask(taskId: string) {
    setActionLoadingId(taskId);
    try {
      await deleteDoc(doc(db, 'tasks', taskId));
      setBanner({ type: 'success', text: 'Tugas berhasil dihapus dari rekap.' });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `tasks/${taskId}`);
    } finally {
      setActionLoadingId(null);
    }
  }

  async function handleSendTestEmail(e: React.FormEvent) {
    e.preventDefault();
    setSendingTestEmail(true);
    setBanner(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/test-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ recipientEmail: testRecipient }),
      });
      const data = (await res.json()) as {
        error?: string;
        deliveryStatus?: 'sent' | 'simulated';
        recipientEmail?: string;
        providerMessage?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menjalankan uji coba email.');
      }
      setBanner({
        type: 'success',
        text:
          data.deliveryStatus === 'sent'
            ? `Email uji coba berhasil dikirim ke ${data.recipientEmail}.`
            : `Uji coba selesai (${data.recipientEmail}): ${data.providerMessage}`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengirim email uji coba.',
      });
    } finally {
      setSendingTestEmail(false);
    }
  }

  function openCreateBiodataModal() {
    setEditingIntern(null);
    setBiodataForm({
      nama: '',
      email: '',
      nimNis: '',
      noHp: '',
      asalSekolah: '',
      jurusan: '',
      posisiOption: POSISI_PENEMPATAN_OPTIONS[0],
      posisiCustom: '',
      periodeMulai: '',
      periodeSelesai: '',
      alamat: '',
    });
    setBiodataModalOpen(true);
  }

  function openEditBiodataModal(intern: InternProfile) {
    const isPreset = (POSISI_PENEMPATAN_OPTIONS as readonly string[]).includes(
      intern.posisiPenempatan
    );
    setEditingIntern(intern);
    setBiodataForm({
      nama: intern.nama,
      email: intern.email,
      nimNis: intern.nimNis || '',
      noHp: intern.noHp || '',
      asalSekolah: intern.asalSekolah,
      jurusan: intern.jurusan || '',
      posisiOption: isPreset ? intern.posisiPenempatan : 'Lainnya',
      posisiCustom: isPreset ? '' : intern.posisiPenempatan,
      periodeMulai: intern.periodeMulai || '',
      periodeSelesai: intern.periodeSelesai || '',
      alamat: intern.alamat || '',
    });
    setBiodataModalOpen(true);
  }

  async function handleSaveAdminBiodata(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);

    const resolvedPosisi =
      biodataForm.posisiOption === 'Lainnya'
        ? biodataForm.posisiCustom.trim()
        : biodataForm.posisiOption.trim();

    const err = validateInternProfileInput({
      nama: biodataForm.nama,
      email: biodataForm.email,
      asalSekolah: biodataForm.asalSekolah,
      posisiPenempatan: resolvedPosisi,
      noHp: biodataForm.noHp,
      nimNis: biodataForm.nimNis,
      jurusan: biodataForm.jurusan,
      periodeMulai: biodataForm.periodeMulai,
      periodeSelesai: biodataForm.periodeSelesai,
      alamat: biodataForm.alamat,
    });
    if (err) {
      setBanner({ type: 'error', text: err });
      return;
    }

    setSavingBiodata(true);
    try {
      const fields = {
        nama: clampText(biodataForm.nama, VALIDATION_LIMITS.NAMA_MAX),
        email: clampText(biodataForm.email, VALIDATION_LIMITS.EMAIL_MAX),
        asalSekolah: clampText(biodataForm.asalSekolah, VALIDATION_LIMITS.SEKOLAH_MAX),
        posisiPenempatan: clampText(resolvedPosisi, VALIDATION_LIMITS.POSISI_MAX),
        noHp: clampText(biodataForm.noHp, VALIDATION_LIMITS.NO_HP_MAX),
        nimNis: clampText(biodataForm.nimNis, VALIDATION_LIMITS.NIM_MAX),
        jurusan: clampText(biodataForm.jurusan, VALIDATION_LIMITS.JURUSAN_MAX),
        periodeMulai: biodataForm.periodeMulai.trim(),
        periodeSelesai: biodataForm.periodeSelesai.trim(),
        alamat: clampText(biodataForm.alamat, VALIDATION_LIMITS.ALAMAT_MAX),
      };

      if (editingIntern) {
        await updateDoc(doc(db, 'interns', editingIntern.id), {
          ...fields,
          updatedAt: serverTimestamp(),
        });
        setBanner({
          type: 'success',
          text: `Biodata ${fields.nama} berhasil diperbarui.`,
        });
      } else {
        const newId = `intern_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        await setDoc(doc(db, 'interns', newId), {
          uid: newId,
          ...fields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setBanner({
          type: 'success',
          text: `Biodata adik magang ${fields.nama} berhasil ditambahkan.`,
        });
      }
      setBiodataModalOpen(false);
      setEditingIntern(null);
    } catch (errSave) {
      handleFirestoreError(
        errSave,
        editingIntern ? OperationType.UPDATE : OperationType.CREATE,
        editingIntern ? `interns/${editingIntern.id}` : 'interns'
      );
    } finally {
      setSavingBiodata(false);
    }
  }

  async function handleDeleteIntern(intern: InternProfile) {
    setActionLoadingId(intern.id);
    try {
      await deleteDoc(doc(db, 'interns', intern.id));
      setBanner({
        type: 'success',
        text: `Biodata ${intern.nama} dihapus dari daftar adik magang.`,
      });
    } catch (errDel) {
      handleFirestoreError(errDel, OperationType.DELETE, `interns/${intern.id}`);
    } finally {
      setActionLoadingId(null);
    }
  }

  function handleExportExcel() {
    exportToExcel({
      tasks: filteredTasks,
      attendances: filteredAttendances,
      interns: internRecaps.map((r) => r.intern),
      periodLabel: activeDateRange.label,
    });
    setBanner({ type: 'success', text: 'Laporan format Excel (.xlsx) berhasil diunduh.' });
  }

  function handleExportPdf() {
    exportToPdf({
      tasks: filteredTasks,
      attendances: filteredAttendances,
      interns: internRecaps.map((r) => r.intern),
      periodLabel: activeDateRange.label,
    });
    setBanner({ type: 'success', text: 'Laporan format PDF berhasil diunduh.' });
  }

  async function handleCopyShareLink() {
    const sharedUrl = 'https://ais-pre-ko4gkzviq2fv4ulwpvxesf-1010828338189.asia-southeast1.run.app';
    try {
      await navigator.clipboard.writeText(sharedUrl);
      setBanner({
        type: 'success',
        text: `Link portal adik magang berhasil disalin: ${sharedUrl}`,
      });
    } catch {
      setBanner({
        type: 'success',
        text: `Bagikan link berikut ke adik magang: ${sharedUrl}`,
      });
    }
  }

  const activeBreadcrumbLabel =
    activeTab === 'rekap'
      ? 'Rekap Real-Time'
      : activeTab === 'absensi'
        ? 'Absensi Harian'
        : activeTab === 'magang'
          ? 'Data Adik Magang'
          : 'Notifikasi Email';

  return (
    <div className="min-h-screen bg-[#F6F8FC] flex flex-col lg:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:flex-col lg:w-68 bg-white/90 backdrop-blur-md border-r border-slate-200/80 shrink-0">
        <div className="px-6 py-5 border-b border-slate-200/80 flex items-center gap-3">
          <BrandLogoMark className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <span className="text-base font-bold text-slate-900 font-display tracking-tight block truncate">
              SiMagang IKP
            </span>
            <span className="text-[11px] text-slate-500 block truncate">
              Admin Humas · Kominfo Jatim
            </span>
          </div>
        </div>

        <nav className="flex-1 px-3.5 py-5 space-y-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('rekap')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm rounded-xl transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'rekap'
                ? 'bg-gradient-to-r from-sky-50 to-teal-50/70 text-sky-800 font-semibold ring-1 ring-sky-200/70'
                : 'text-slate-600 font-medium hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <BarChart3 className={`w-4 h-4 shrink-0 ${activeTab === 'rekap' ? 'text-sky-600' : 'text-slate-400'}`} />
            <span>Rekap Real-Time</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('absensi')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm rounded-xl transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'absensi'
                ? 'bg-gradient-to-r from-sky-50 to-teal-50/70 text-sky-800 font-semibold ring-1 ring-sky-200/70'
                : 'text-slate-600 font-medium hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <CalendarDays className={`w-4 h-4 shrink-0 ${activeTab === 'absensi' ? 'text-sky-600' : 'text-slate-400'}`} />
            <span>Absensi Harian</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('magang')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm rounded-xl transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'magang'
                ? 'bg-gradient-to-r from-sky-50 to-teal-50/70 text-sky-800 font-semibold ring-1 ring-sky-200/70'
                : 'text-slate-600 font-medium hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Users className={`w-4 h-4 shrink-0 ${activeTab === 'magang' ? 'text-sky-600' : 'text-slate-400'}`} />
            <span>Data Adik Magang</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('email')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm rounded-xl transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'email'
                ? 'bg-gradient-to-r from-sky-50 to-teal-50/70 text-sky-800 font-semibold ring-1 ring-sky-200/70'
                : 'text-slate-600 font-medium hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Mail className={`w-4 h-4 shrink-0 ${activeTab === 'email' ? 'text-sky-600' : 'text-slate-400'}`} />
            <span>Notifikasi Email</span>
          </button>
        </nav>

        <div className="p-4 border-t border-slate-200/80 space-y-3">
          <div className="flex items-center gap-3">
            <InitialsAvatar name={user.displayName || 'Humas IKP'} size="md" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {user.displayName || 'Humas IKP'}
              </p>
              <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-xl transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar Akun
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,_rgba(14,165,233,0.09),_rgba(20,184,166,0.05)_45%,_transparent_75%)]"
        />

        {/* Top Header */}
        <header className="relative z-10 bg-white/80 backdrop-blur-md border-b border-slate-200/80 px-6 py-4 flex items-center justify-between gap-8">
          <div className="min-w-0 flex items-center gap-3">
            <div className="lg:hidden">
              <BrandLogoMark className="w-7 h-7" />
            </div>
            <p className="text-xs text-slate-500 truncate">
              Bidang IKP Kominfo Jatim / Dashboard Humas /{' '}
              <span className="text-slate-900 font-semibold">{activeBreadcrumbLabel}</span>
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200/90 hover:bg-slate-50 rounded-xl shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Ekspor Excel</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-700 hover:to-teal-700 rounded-xl shadow-sm shadow-sky-600/15 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor PDF</span>
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              aria-label="Keluar"
              className="lg:hidden p-2 text-slate-600 border border-slate-200 rounded-xl bg-white cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Mobile Nav */}
        <div className="lg:hidden relative z-10 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 py-2.5 flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'rekap', label: 'Rekap Real-Time' },
              { id: 'absensi', label: 'Absensi' },
              { id: 'magang', label: 'Adik Magang' },
              { id: 'email', label: 'Notifikasi Email' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 transition-all ${
                activeTab === tab.id
                  ? 'bg-gradient-to-r from-sky-600 to-teal-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <main className="relative z-10 flex-1 p-6 max-w-7xl w-full mx-auto space-y-6">
          {/* Welcome Strip */}
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="surface-card rounded-2xl px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-white via-white to-sky-50/40"
          >
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 font-display tracking-tight">
                Selamat Datang, Tim Humas IKP
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Pantau kehadiran harian, progres tautan Canva, dan rekap kinerja adik magang secara real-time.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopyShareLink()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200/80 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Link2 className="w-4 h-4" />
                <span>Salin Link Magang</span>
              </button>
              <button
                type="button"
                onClick={openCreateBiodataModal}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-700 hover:to-teal-700 rounded-xl shadow-sm shadow-sky-600/15 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Isi Biodata Magang</span>
              </button>
            </div>
          </motion.section>

          {banner && (
            <div
              role="status"
              className={`p-4 rounded-2xl border text-sm flex items-center justify-between gap-4 shadow-2xs ${
                banner.type === 'error'
                  ? 'bg-red-50/90 border-red-200 text-red-700'
                  : 'bg-emerald-50/90 border-emerald-200 text-emerald-800'
              }`}
            >
              <span>{banner.text}</span>
              <button
                type="button"
                onClick={() => setBanner(null)}
                aria-label="Tutup notifikasi"
                className="cursor-pointer opacity-70 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* 4-Column Real-Time KPI Summary */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="surface-card rounded-2xl p-5 hover:-translate-y-0.5 transition-transform duration-200">
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-medium text-slate-500">Adik Magang Terdaftar</p>
                <span className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 inline-flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-bold text-slate-900 font-mono tabular-nums mt-2">
                {kpiStats.totalMagang}
              </p>
              <p className="text-xs text-slate-500 mt-1.5">Bidang IKP Kominfo Jatim</p>
            </div>

            <div className="surface-card rounded-2xl p-5 hover:-translate-y-0.5 transition-transform duration-200">
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-medium text-slate-500">Hadir Hari Ini</p>
                <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 inline-flex items-center justify-center shrink-0">
                  <CalendarCheck2 className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-bold text-emerald-700 font-mono tabular-nums mt-2">
                {kpiStats.hadirHariIni}{' '}
                <span className="text-sm font-normal text-slate-400">
                  / {kpiStats.totalMagang}
                </span>
              </p>
              <p className="text-xs text-slate-500 mt-1.5">{formatIndonesianDate(today)}</p>
            </div>

            <div className="surface-card rounded-2xl p-5 hover:-translate-y-0.5 transition-transform duration-200">
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-medium text-slate-500">Tugas Selesai &amp; Disetujui</p>
                <span className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 inline-flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-bold text-sky-700 font-mono tabular-nums mt-2">
                {kpiStats.selesaiDisetujui}{' '}
                <span className="text-sm font-normal text-slate-400">
                  / {kpiStats.totalTugas}
                </span>
              </p>
              <p className="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
                Tingkat selesai {kpiStats.completionRate}%
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5 hover:-translate-y-0.5 transition-transform duration-200">
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-medium text-slate-500">Menunggu Tinjauan Humas</p>
                <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 inline-flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-bold text-amber-700 font-mono tabular-nums mt-2">
                {kpiStats.menungguTinjauan}
              </p>
              <p className="text-xs text-slate-500 mt-1.5">Tugas selesai belum disetujui</p>
            </div>
          </section>

          {/* Filter Toolbar */}
          {(activeTab === 'rekap' || activeTab === 'absensi' || activeTab === 'magang') && (
            <section className="surface-card rounded-2xl p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama, sekolah, atau tugas..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
                  />
                </div>

                <select
                  aria-label="Filter adik magang"
                  value={selectedInternUid}
                  onChange={(e) => setSelectedInternUid(e.target.value)}
                  className="px-3 py-2 text-xs bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
                >
                  <option value="semua">Semua Adik Magang</option>
                  {interns.map((i) => (
                    <option key={i.uid} value={i.uid}>
                      {i.nama} ({i.asalSekolah})
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter posisi penempatan"
                  value={selectedPosisi}
                  onChange={(e) => setSelectedPosisi(e.target.value)}
                  className="px-3 py-2 text-xs bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
                >
                  <option value="semua">Semua Posisi Penempatan</option>
                  {posisiOptions.map((pos) => (
                    <option key={pos} value={pos}>
                      {pos}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter periode tanggal"
                  value={datePreset}
                  onChange={(e) => setDatePreset(e.target.value as DatePreset)}
                  className="px-3 py-2 text-xs bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
                >
                  <option value="semua">Semua Tanggal</option>
                  <option value="hari_ini">Hari Ini ({formatIndonesianDate(today)})</option>
                  <option value="7_hari">7 Hari Terakhir</option>
                  <option value="bulan_ini">Bulan Ini</option>
                  <option value="kustom">Pilih Rentang Tanggal</option>
                </select>
              </div>

              {datePreset === 'kustom' && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-600">Dari</span>
                    <input
                      type="date"
                      value={customStartDate}
                      onChange={(e) => setCustomStartDate(e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-600">Sampai</span>
                    <input
                      type="date"
                      value={customEndDate}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>
              )}
            </section>
          )}

          {activeTab === 'rekap' && (
            <motion.div
              key="tab-rekap"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <InternTasksBarChart
                recaps={chartRecaps}
                loading={loading}
                periodLabel={activeDateRange.label}
                selectedInternUid={selectedInternUid}
                onSelectIntern={setSelectedInternUid}
              />

              {/* Rekap Progres Otomatis Per Anak Magang */}
              <section className="surface-card rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 font-display">
                      Rekap Otomatis Progres Per Adik Magang
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Periode aktif: {activeDateRange.label} · Klik baris untuk memfilter tugas per magang.
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {selectedInternUid !== 'semua' && (
                      <button
                        type="button"
                        onClick={() => setSelectedInternUid('semua')}
                        className="text-xs font-semibold text-sky-700 hover:underline whitespace-nowrap cursor-pointer"
                      >
                        Tampilkan Semua Magang
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={openCreateBiodataModal}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Isi Biodata Magang</span>
                    </button>
                  </div>
                </div>

                {loading ? (
                  <div className="p-6 space-y-3">
                    <div className="h-10 bg-slate-100 rounded-xl" />
                    <div className="h-10 bg-slate-100 rounded-xl" />
                  </div>
                ) : internRecaps.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    Belum ada adik magang yang sesuai filter saat ini.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4">Nama &amp; Asal Sekolah</th>
                          <th className="py-3 px-4">Posisi Penempatan</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Hadir / Izin / Sakit</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Total Tugas</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Selesai</th>
                          <th className="py-3 px-4 w-48">Progres Pengerjaan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {internRecaps.map((row) => (
                          <tr
                            key={row.intern.uid}
                            onClick={() =>
                              setSelectedInternUid(
                                selectedInternUid === row.intern.uid ? 'semua' : row.intern.uid
                              )
                            }
                            className={`cursor-pointer transition-colors ${
                              selectedInternUid === row.intern.uid
                                ? 'bg-sky-50/70'
                                : 'hover:bg-sky-50/30'
                            }`}
                          >
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-3">
                                <InitialsAvatar name={row.intern.nama} size="sm" />
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900">{row.intern.nama}</p>
                                  <p className="text-xs text-slate-500">
                                    {row.intern.asalSekolah}
                                    {row.hadirHariIni ? ' · Hadir hari ini' : ''}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-slate-700">
                              {row.intern.posisiPenempatan}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                              <span className="text-emerald-700 font-semibold">{row.hadir}</span> /{' '}
                              <span className="text-amber-700">{row.izin}</span> /{' '}
                              <span className="text-red-700">{row.sakit}</span>
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                              {row.totalTugas}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-sky-700">
                              {row.selesai}
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-2.5">
                                <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-gradient-to-r from-sky-500 to-teal-500 rounded-full transition-all"
                                    style={{ width: `${row.progressPct}%` }}
                                  />
                                </div>
                                <span className="text-xs font-mono tabular-nums text-slate-700 w-9 text-right">
                                  {row.progressPct}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Daftar Tugas & Tautan Canva */}
              <section className="surface-card rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 font-display">
                      Daftar Tugas &amp; Tautan Canva
                    </h2>
                    <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      Menampilkan {filteredTasks.length} tugas · Tinjau hasil Canva lalu setujui atau minta revisi.
                    </p>
                  </div>

                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100/90 rounded-xl overflow-x-auto">
                    {(
                      [
                        { key: 'semua', label: 'Semua' },
                        { key: 'selesai', label: 'Menunggu Tinjauan' },
                        { key: 'proses', label: 'Proses' },
                        { key: 'revisi', label: 'Revisi' },
                        { key: 'disetujui', label: 'Disetujui' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.key}
                        type="button"
                        onClick={() => setTaskStatusFilter(st.key)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-all cursor-pointer ${
                          taskStatusFilter === st.key
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredTasks.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    Belum ada tugas yang cocok dengan filter yang dipilih.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4 whitespace-nowrap">Tanggal</th>
                          <th className="py-3 px-4">Adik Magang</th>
                          <th className="py-3 px-4">Tugas &amp; Kategori</th>
                          <th className="py-3 px-4 whitespace-nowrap">Link Canva</th>
                          <th className="py-3 px-4 whitespace-nowrap">Status</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Tindakan Humas</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {filteredTasks.map((task) => {
                          const safeLink = sanitizeExternalUrl(task.linkCanva);
                          return (
                            <tr key={task.id} className="hover:bg-sky-50/30 transition-colors">
                              <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap align-top">
                                {formatIndonesianDate(task.tanggalTugas)}
                              </td>
                              <td className="py-3.5 px-4 align-top">
                                <div className="flex items-start gap-2.5">
                                  <InitialsAvatar name={task.internNama} size="sm" />
                                  <div>
                                    <p className="font-semibold text-slate-900">{task.internNama}</p>
                                    <p className="text-xs text-slate-500">
                                      {task.asalSekolah} · {task.posisiPenempatan}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 align-top">
                                <p className="font-semibold text-slate-900">{task.judulTugas}</p>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  {task.kategori}
                                  {task.deskripsi ? ` · ${task.deskripsi}` : ''}
                                </p>
                                {task.catatanAdmin && (
                                  <p className="text-xs text-red-700 mt-1">
                                    Catatan Humas: {task.catatanAdmin}
                                  </p>
                                )}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap align-top">
                                {safeLink ? (
                                  <a
                                    href={safeLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg transition-colors"
                                  >
                                    <span>Buka Canva</span>
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                ) : (
                                  <span className="text-xs text-slate-400">Tidak ada tautan</span>
                                )}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap align-top">
                                <TaskStatusText status={task.status} />
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap align-top">
                                <div className="inline-flex items-center gap-1.5">
                                  {task.status !== 'disetujui' && (
                                    <button
                                      type="button"
                                      disabled={actionLoadingId === task.id}
                                      onClick={() => void handleApproveTask(task)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      <span>Setujui</span>
                                    </button>
                                  )}
                                  {task.status !== 'disetujui' && (
                                    <button
                                      type="button"
                                      disabled={actionLoadingId === task.id}
                                      onClick={() => {
                                        setRevisionTask(task);
                                        setRevisionNotes(task.catatanAdmin || '');
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200/80 rounded-lg transition-colors cursor-pointer"
                                    >
                                      <MessageSquareWarning className="w-3.5 h-3.5" />
                                      <span>Revisi</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={actionLoadingId === task.id}
                                    onClick={() => void handleDeleteTask(task.id)}
                                    aria-label="Hapus tugas"
                                    className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </motion.div>
          )}

          {activeTab === 'absensi' && (
            <motion.section
              key="tab-absensi"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="surface-card rounded-2xl overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 font-display">
                    Rekap Absensi Harian Adik Magang
                  </h2>
                  <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                    Total {filteredAttendances.length} catatan kehadiran · Periode: {activeDateRange.label}
                  </p>
                </div>

                <div className="inline-flex items-center gap-1 p-1 bg-slate-100/90 rounded-xl">
                  {(['semua', 'Hadir', 'Izin', 'Sakit'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setAttendanceStatusFilter(st)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-all cursor-pointer ${
                        attendanceStatusFilter === st
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {st === 'semua' ? 'Semua' : st}
                    </button>
                  ))}
                </div>
              </div>

              {filteredAttendances.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Belum ada catatan absensi pada filter ini.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4 whitespace-nowrap">Tanggal</th>
                        <th className="py-3 px-4">Nama &amp; Asal Sekolah</th>
                        <th className="py-3 px-4">Posisi</th>
                        <th className="py-3 px-4 whitespace-nowrap">Status</th>
                        <th className="py-3 px-4 whitespace-nowrap">Masuk</th>
                        <th className="py-3 px-4 whitespace-nowrap">Pulang</th>
                        <th className="py-3 px-4">Catatan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredAttendances.map((a) => (
                        <tr key={a.id} className="hover:bg-sky-50/30 transition-colors">
                          <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                            {formatIndonesianDate(a.tanggal)}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <InitialsAvatar name={a.internNama} size="sm" />
                              <div>
                                <p className="font-semibold text-slate-900">{a.internNama}</p>
                                <p className="text-xs text-slate-500">{a.asalSekolah}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-700">
                            {a.posisiPenempatan}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <AttendanceStatusText status={a.statusKehadiran} />
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                            {a.jamMasuk || '-'}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                            {a.jamPulang || '-'}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600">{a.catatan || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </motion.section>
          )}

          {activeTab === 'magang' && (
            <motion.section
              key="tab-magang"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="surface-card rounded-2xl overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 font-display">
                    Direktori Biodata Adik Magang
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Kelola biodata lengkap adik magang (nama, NIM/NIS, sekolah/universitas, jurusan, kontak, periode, dan penempatan).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openCreateBiodataModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-700 hover:to-teal-700 rounded-xl shadow-sm shadow-sky-600/15 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Isi Biodata Magang</span>
                </button>
              </div>
              {internRecaps.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <p className="text-sm text-slate-500">
                    Belum ada adik magang yang mendaftarkan biodata.
                  </p>
                  <button
                    type="button"
                    onClick={openCreateBiodataModal}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-700 hover:to-teal-700 rounded-xl shadow-sm cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Isi Biodata Pertama</span>
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Nama &amp; Identitas</th>
                        <th className="py-3 px-4">Asal Sekolah / Jurusan</th>
                        <th className="py-3 px-4">Posisi &amp; Periode</th>
                        <th className="py-3 px-4">Kontak</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Tugas Selesai</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {internRecaps.map((row) => (
                        <tr key={row.intern.uid} className="hover:bg-sky-50/30 transition-colors">
                          <td className="py-3.5 px-4 align-top">
                            <div className="flex items-start gap-2.5">
                              <InitialsAvatar name={row.intern.nama} size="sm" />
                              <div>
                                <p className="font-semibold text-slate-900">{row.intern.nama}</p>
                                <p className="text-xs text-slate-500">
                                  {row.intern.nimNis ? `NIM/NIS: ${row.intern.nimNis} · ` : ''}
                                  {row.intern.email}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 align-top">
                            <p className="text-xs font-medium text-slate-800">
                              {row.intern.asalSekolah}
                            </p>
                            {row.intern.jurusan && (
                              <p className="text-xs text-slate-500 mt-0.5">{row.intern.jurusan}</p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 align-top">
                            <p className="text-xs font-medium text-slate-800">
                              {row.intern.posisiPenempatan}
                            </p>
                            {(row.intern.periodeMulai || row.intern.periodeSelesai) && (
                              <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                                {row.intern.periodeMulai ? formatIndonesianDate(row.intern.periodeMulai) : '?'} –{' '}
                                {row.intern.periodeSelesai ? formatIndonesianDate(row.intern.periodeSelesai) : '?'}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 align-top text-xs text-slate-600">
                            <p className="font-mono tabular-nums">{row.intern.noHp || '-'}</p>
                            {row.intern.alamat && (
                              <p className="text-slate-500 mt-0.5 max-w-[200px] truncate" title={row.intern.alamat}>
                                {row.intern.alamat}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs font-semibold text-sky-700 align-top">
                            {row.selesai} / {row.totalTugas}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap align-top">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openEditBiodataModal(row.intern)}
                                aria-label="Edit biodata"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedInternUid(row.intern.uid);
                                  setActiveTab('rekap');
                                }}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>Tugas</span>
                              </button>
                              <button
                                type="button"
                                disabled={actionLoadingId === row.intern.id}
                                onClick={() => void handleDeleteIntern(row.intern)}
                                aria-label="Hapus biodata"
                                className="p-1 text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </motion.section>
          )}

          {activeTab === 'email' && (
            <motion.div
              key="tab-email"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <section className="surface-card rounded-2xl p-6">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 space-y-3">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 inline-flex items-center justify-center shrink-0">
                        <Mail className="w-4 h-4" />
                      </span>
                      <h2 className="text-base font-bold text-slate-900 font-display">
                        Sistem Notifikasi Email Pengajuan Tugas Selesai
                      </h2>
                    </div>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Setiap kali adik magang menandai tugas sebagai <strong>Selesai</strong>, sistem secara otomatis memanggil layanan pengiriman email ke alamat Admin Humas IKP beserta detail nama, asal sekolah, judul tugas, dan tautan Canva.
                    </p>
                    <div className="border border-slate-200/80 rounded-xl p-4 bg-slate-50/70 text-xs text-slate-700 space-y-1.5">
                      <p>
                        <strong>Status SMTP Server:</strong>{' '}
                        {smtpStatus?.smtpConfigured ? (
                          <span className="text-emerald-700 font-semibold">
                            Aktif (SMTP Terkonfigurasi)
                          </span>
                        ) : (
                          <span className="text-amber-700 font-semibold">
                            Mode Simulasi (SMTP Secrets Belum Diatur)
                          </span>
                        )}
                      </p>
                      <p>
                        <strong>Email Tujuan Utama:</strong>{' '}
                        <span className="font-mono">{smtpStatus?.recipientEmail || user.email}</span>
                      </p>
                      <p className="text-slate-500 pt-1">
                        Untuk mengaktifkan pengiriman email masuk ke kotak masuk Gmail secara langsung, atur variabel{' '}
                        <span className="font-mono">SMTP_HOST</span>,{' '}
                        <span className="font-mono">SMTP_PORT</span>,{' '}
                        <span className="font-mono">SMTP_USER</span>,{' '}
                        <span className="font-mono">SMTP_PASS</span> (App Password Gmail), dan{' '}
                        <span className="font-mono">ADMIN_NOTIFICATION_EMAIL</span> pada panel Secrets.
                      </p>
                    </div>
                  </div>

                  <div className="lg:col-span-5 border border-slate-200/80 bg-slate-50/50 rounded-2xl p-5">
                    <h3 className="text-sm font-bold text-slate-900 font-display mb-1">
                      Kirim Email Uji Coba
                    </h3>
                    <p className="text-xs text-slate-500 mb-4">
                      Verifikasi format dan koneksi pengiriman notifikasi ke email tujuan.
                    </p>
                    <form onSubmit={(e) => void handleSendTestEmail(e)} className="space-y-3">
                      <div>
                        <label htmlFor="test-email" className="block text-xs font-semibold text-slate-700 mb-1">
                          Email Penerima Uji Coba
                        </label>
                        <input
                          id="test-email"
                          type="email"
                          required
                          value={testRecipient}
                          onChange={(e) => setTestRecipient(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={sendingTestEmail}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-700 hover:to-teal-700 disabled:opacity-60 rounded-xl shadow-sm shadow-sky-600/15 transition-all cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{sendingTestEmail ? 'Mengirim Uji Coba...' : 'Kirim Email Uji Coba'}</span>
                      </button>
                    </form>
                  </div>
                </div>
              </section>

              <section className="surface-card rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200/80">
                  <h3 className="text-base font-bold text-slate-900 font-display">
                    Riwayat Notifikasi Email Tugas Selesai
                  </h3>
                  <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                    {emailLogs.length} notifikasi tercatat secara real-time
                  </p>
                </div>
                {emailLogs.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    Belum ada notifikasi email pengajuan tugas selesai yang tercatat.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4">Adik Magang</th>
                          <th className="py-3 px-4">Judul Tugas</th>
                          <th className="py-3 px-4">Tujuan Email</th>
                          <th className="py-3 px-4">Status Pengiriman</th>
                          <th className="py-3 px-4">Keterangan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {emailLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-sky-50/30 transition-colors">
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-2.5">
                                <InitialsAvatar name={log.internNama} size="sm" />
                                <span className="font-semibold text-slate-900">{log.internNama}</span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-slate-700">{log.judulTugas}</td>
                            <td className="py-3.5 px-4 font-mono text-xs text-slate-600">
                              {log.recipientEmail}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap text-xs font-medium">
                              {log.deliveryStatus === 'sent' ? (
                                <span className="text-emerald-700">Terkirim via SMTP</span>
                              ) : (
                                <span className="text-amber-700">Tercatat (Simulasi)</span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-xs text-slate-500">
                              {log.providerMessage}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </motion.div>
          )}
        </main>
      </div>

      {/* Modal Catatan Revisi */}
      {revisionTask && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-xs flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="surface-card rounded-2xl max-w-md w-full p-6 shadow-xl"
          >
            <div className="flex items-center justify-between gap-4 mb-3">
              <h3 className="text-base font-bold text-slate-900 font-display">
                Minta Revisi Tugas
              </h3>
              <button
                type="button"
                onClick={() => setRevisionTask(null)}
                aria-label="Tutup modal revisi"
                className="p-1 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 mb-4">
              {revisionTask.judulTugas} · {revisionTask.internNama}
            </p>
            <form onSubmit={(e) => void handleSubmitRevision(e)} className="space-y-4">
              <div>
                <label htmlFor="catatan-revisi" className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan Perbaikan untuk Adik Magang
                </label>
                <textarea
                  id="catatan-revisi"
                  rows={3}
                  required
                  maxLength={VALIDATION_LIMITS.CATATAN_ADMIN_MAX}
                  value={revisionNotes}
                  onChange={(e) => setRevisionNotes(e.target.value)}
                  placeholder="Contoh: Mohon sesuaikan font judul agar kontras lebih jelas dan perbaiki logo Kominfo Jatim di pojok kanan."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRevisionTask(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={actionLoadingId === revisionTask.id}
                  className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-60 rounded-xl cursor-pointer"
                >
                  {actionLoadingId === revisionTask.id ? 'Menyimpan...' : 'Kirim Permintaan Revisi'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* Modal Isi / Edit Biodata Magang */}
      {biodataModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="surface-card rounded-2xl max-w-2xl w-full p-6 my-8 shadow-xl"
          >
            <div className="flex items-center justify-between gap-4 mb-2">
              <h3 className="text-base font-bold text-slate-900 font-display">
                {editingIntern ? 'Perbarui Biodata Adik Magang' : 'Isi Biodata Adik Magang Baru'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setBiodataModalOpen(false);
                  setEditingIntern(null);
                }}
                aria-label="Tutup modal biodata"
                className="p-1 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-5">
              Lengkapi identitas, asal sekolah/universitas, posisi penempatan, serta kontak adik magang Bidang IKP.
            </p>

            <form onSubmit={(e) => void handleSaveAdminBiodata(e)} className="space-y-6">
              <BiodataFormFields
                value={biodataForm}
                onChange={setBiodataForm}
                emailEditable={true}
                idPrefix="admin-bio"
              />

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200/80">
                <button
                  type="button"
                  onClick={() => {
                    setBiodataModalOpen(false);
                    setEditingIntern(null);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingBiodata}
                  className="px-5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-700 hover:to-teal-700 disabled:opacity-60 rounded-xl shadow-sm shadow-sky-600/15 cursor-pointer"
                >
                  {savingBiodata
                    ? 'Menyimpan...'
                    : editingIntern
                      ? 'Simpan Perubahan Biodata'
                      : 'Simpan Biodata Magang'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}
