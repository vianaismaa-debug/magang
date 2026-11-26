import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CalendarCheck,
  CalendarOff,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  ExternalLink,
  HeartPulse,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  Send,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { dispatchTaskCompletedEmail } from '../lib/notifications';
import {
  clampText,
  formatIndonesianDate,
  nowWibTime,
  sanitizeExternalUrl,
  todayWibDate,
  validateInternProfileInput,
  validateTaskInput,
} from '../lib/validation';
import {
  KATEGORI_TUGAS_OPTIONS,
  POSISI_PENEMPATAN_OPTIONS,
  VALIDATION_LIMITS,
  type AttendanceRecord,
  type AttendanceStatus,
  type InternProfile,
  type TaskItem,
  type TaskStatus,
} from '../types';
import { AttendanceStatusText, TaskStatusText } from './StatusText';
import { BiodataFormFields, type BiodataFormState } from './BiodataFormFields';
import { BrandLogoMark, InitialsAvatar } from './BrandMark';

interface InternWorkspaceProps {
  user: User;
  profile: InternProfile | null;
  profileLoaded: boolean;
  onSignOut: () => Promise<void>;
}

type InternTab = 'harian' | 'absensi' | 'profil';

export function InternWorkspace({
  user,
  profile,
  profileLoaded,
  onSignOut,
}: InternWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<InternTab>('harian');
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [attendances, setAttendances] = useState<AttendanceRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  function buildInitialBiodata(p: InternProfile | null): BiodataFormState {
    const pos = p?.posisiPenempatan || '';
    const isPreset = (POSISI_PENEMPATAN_OPTIONS as readonly string[]).includes(pos);
    return {
      nama: p?.nama || user.displayName || '',
      email: p?.email || user.email || '',
      nimNis: p?.nimNis || '',
      noHp: p?.noHp || '',
      asalSekolah: p?.asalSekolah || '',
      jurusan: p?.jurusan || '',
      posisiOption: pos ? (isPreset ? pos : 'Lainnya') : POSISI_PENEMPATAN_OPTIONS[0],
      posisiCustom: pos && !isPreset ? pos : '',
      periodeMulai: p?.periodeMulai || '',
      periodeSelesai: p?.periodeSelesai || '',
      alamat: p?.alamat || '',
    };
  }

  // Biodata form state
  const [biodataForm, setBiodataForm] = useState<BiodataFormState>(() =>
    buildInitialBiodata(profile)
  );
  const [savingProfile, setSavingProfile] = useState(false);

  // Attendance form state for today
  const today = todayWibDate();
  const todayAttendance = useMemo(
    () => attendances.find((a) => a.tanggal === today) || null,
    [attendances, today]
  );
  const [statusKehadiran, setStatusKehadiran] = useState<AttendanceStatus>('Hadir');
  const [jamMasuk, setJamMasuk] = useState(nowWibTime());
  const [jamPulang, setJamPulang] = useState('');
  const [catatanAbsen, setCatatanAbsen] = useState('');
  const [savingAttendance, setSavingAttendance] = useState(false);
  const [showManualAttendance, setShowManualAttendance] = useState(false);
  const [liveWibClock, setLiveWibClock] = useState(() =>
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date())
  );

  // Task form state
  const [judulTugas, setJudulTugas] = useState('');
  const [kategoriTugas, setKategoriTugas] = useState<string>(KATEGORI_TUGAS_OPTIONS[0]);
  const [tanggalTugas, setTanggalTugas] = useState(today);
  const [linkCanva, setLinkCanva] = useState('');
  const [deskripsiTugas, setDeskripsiTugas] = useState('');
  const [initialTaskStatus, setInitialTaskStatus] = useState<'proses' | 'selesai'>('proses');
  const [submittingTask, setSubmittingTask] = useState(false);

  // Task list filter & edit modal state
  const [taskFilter, setTaskFilter] = useState<'semua' | TaskStatus>('semua');
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [editJudul, setEditJudul] = useState('');
  const [editKategori, setEditKategori] = useState('');
  const [editTanggal, setEditTanggal] = useState('');
  const [editLinkCanva, setEditLinkCanva] = useState('');
  const [editDeskripsi, setEditDeskripsi] = useState('');
  const [editStatus, setEditStatus] = useState<'proses' | 'selesai'>('proses');
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setBiodataForm(buildInitialBiodata(profile));
    }
  }, [profile]);

  useEffect(() => {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const timer = window.setInterval(() => {
      setLiveWibClock(formatter.format(new Date()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (todayAttendance) {
      setStatusKehadiran(todayAttendance.statusKehadiran);
      setJamMasuk(todayAttendance.jamMasuk || nowWibTime());
      setJamPulang(todayAttendance.jamPulang || '');
      setCatatanAbsen(todayAttendance.catatan || '');
    }
  }, [todayAttendance]);

  useEffect(() => {
    if (!profile) {
      setDataLoading(false);
      return;
    }

    setDataLoading(true);
    const tasksQuery = query(
      collection(db, 'tasks'),
      where('internUid', '==', user.uid)
    );

    const unsubTasks = onSnapshot(
      tasksQuery,
      (snapshot) => {
        const items: TaskItem[] = snapshot.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<TaskItem, 'id'>),
          }))
          .sort((a, b) => b.tanggalTugas.localeCompare(a.tanggalTugas));
        setTasks(items);
        setDataLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'tasks');
      }
    );

    const attendanceQuery = query(
      collection(db, 'attendances'),
      where('internUid', '==', user.uid)
    );

    const unsubAtt = onSnapshot(
      attendanceQuery,
      (snapshot) => {
        const items: AttendanceRecord[] = snapshot.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AttendanceRecord, 'id'>),
          }))
          .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
        setAttendances(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'attendances');
      }
    );

    return () => {
      unsubTasks();
      unsubAtt();
    };
  }, [profile, user.uid]);

  const resolvedPosisi =
    biodataForm.posisiOption === 'Lainnya'
      ? biodataForm.posisiCustom.trim()
      : biodataForm.posisiOption.trim();

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);

    const err = validateInternProfileInput({
      nama: biodataForm.nama,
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

    setSavingProfile(true);
    try {
      const ref = doc(db, 'interns', user.uid);
      const payloadFields = {
        nama: clampText(biodataForm.nama, VALIDATION_LIMITS.NAMA_MAX),
        asalSekolah: clampText(biodataForm.asalSekolah, VALIDATION_LIMITS.SEKOLAH_MAX),
        posisiPenempatan: clampText(resolvedPosisi, VALIDATION_LIMITS.POSISI_MAX),
        noHp: clampText(biodataForm.noHp, VALIDATION_LIMITS.NO_HP_MAX),
        nimNis: clampText(biodataForm.nimNis, VALIDATION_LIMITS.NIM_MAX),
        jurusan: clampText(biodataForm.jurusan, VALIDATION_LIMITS.JURUSAN_MAX),
        periodeMulai: biodataForm.periodeMulai.trim(),
        periodeSelesai: biodataForm.periodeSelesai.trim(),
        alamat: clampText(biodataForm.alamat, VALIDATION_LIMITS.ALAMAT_MAX),
      };

      if (!profile) {
        await setDoc(ref, {
          uid: user.uid,
          email: clampText(user.email || '', VALIDATION_LIMITS.EMAIL_MAX),
          ...payloadFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          ...payloadFields,
          updatedAt: serverTimestamp(),
        });
      }
      setBanner({ type: 'success', text: 'Biodata magang berhasil disimpan.' });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `interns/${user.uid}`);
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSaveAttendance(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setBanner(null);

    const attendanceId = `${user.uid}_${today}`;
    const ref = doc(db, 'attendances', attendanceId);
    const cleanedMasuk = statusKehadiran === 'Hadir' ? clampText(jamMasuk || nowWibTime(), 10) : '';
    const cleanedPulang = statusKehadiran === 'Hadir' ? clampText(jamPulang, 10) : '';
    const cleanedCatatan = clampText(catatanAbsen, VALIDATION_LIMITS.CATATAN_ABSEN_MAX);

    setSavingAttendance(true);
    try {
      if (!todayAttendance) {
        await setDoc(ref, {
          internUid: user.uid,
          internNama: profile.nama,
          asalSekolah: profile.asalSekolah,
          posisiPenempatan: profile.posisiPenempatan,
          tanggal: today,
          statusKehadiran,
          jamMasuk: cleanedMasuk,
          jamPulang: cleanedPulang,
          catatan: cleanedCatatan,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setBanner({ type: 'success', text: `Absensi tanggal ${formatIndonesianDate(today)} berhasil dicatat.` });
      } else {
        await updateDoc(ref, {
          internNama: profile.nama,
          asalSekolah: profile.asalSekolah,
          posisiPenempatan: profile.posisiPenempatan,
          statusKehadiran,
          jamMasuk: cleanedMasuk,
          jamPulang: cleanedPulang,
          catatan: cleanedCatatan,
          updatedAt: serverTimestamp(),
        });
        setBanner({ type: 'success', text: 'Data absensi hari ini berhasil diperbarui.' });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `attendances/${attendanceId}`);
    } finally {
      setSavingAttendance(false);
    }
  }

  async function handleQuickCheckIn() {
    if (!profile) return;
    setBanner(null);
    const attendanceId = `${user.uid}_${today}`;
    const ref = doc(db, 'attendances', attendanceId);
    const currentTime = nowWibTime();
    const nextMasuk =
      todayAttendance?.statusKehadiran === 'Hadir' && todayAttendance.jamMasuk
        ? todayAttendance.jamMasuk
        : currentTime;
    const nextPulang =
      todayAttendance?.statusKehadiran === 'Hadir' ? todayAttendance.jamPulang || '' : '';
    const cleanedCatatan = clampText(catatanAbsen, VALIDATION_LIMITS.CATATAN_ABSEN_MAX);

    setSavingAttendance(true);
    try {
      if (!todayAttendance) {
        await setDoc(ref, {
          internUid: user.uid,
          internNama: profile.nama,
          asalSekolah: profile.asalSekolah,
          posisiPenempatan: profile.posisiPenempatan,
          tanggal: today,
          statusKehadiran: 'Hadir',
          jamMasuk: nextMasuk,
          jamPulang: '',
          catatan: cleanedCatatan,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          internNama: profile.nama,
          asalSekolah: profile.asalSekolah,
          posisiPenempatan: profile.posisiPenempatan,
          statusKehadiran: 'Hadir',
          jamMasuk: nextMasuk,
          jamPulang: nextPulang,
          catatan: cleanedCatatan,
          updatedAt: serverTimestamp(),
        });
      }
      setStatusKehadiran('Hadir');
      setJamMasuk(nextMasuk);
      setJamPulang(nextPulang);
      setBanner({
        type: 'success',
        text: `Absen masuk tercatat sebagai Hadir pada pukul ${nextMasuk} WIB.`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `attendances/${attendanceId}`);
    } finally {
      setSavingAttendance(false);
    }
  }

  async function handleQuickCheckOut() {
    if (!profile || !todayAttendance || todayAttendance.statusKehadiran !== 'Hadir') return;
    setBanner(null);
    const attendanceId = `${user.uid}_${today}`;
    const currentTime = nowWibTime();
    setSavingAttendance(true);
    try {
      await updateDoc(doc(db, 'attendances', attendanceId), {
        internNama: profile.nama,
        asalSekolah: profile.asalSekolah,
        posisiPenempatan: profile.posisiPenempatan,
        jamPulang: currentTime,
        updatedAt: serverTimestamp(),
      });
      setJamPulang(currentTime);
      setBanner({ type: 'success', text: `Absen pulang tercatat pada pukul ${currentTime} WIB.` });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `attendances/${attendanceId}`);
    } finally {
      setSavingAttendance(false);
    }
  }

  async function handleQuickAbsenceStatus(nextStatus: 'Izin' | 'Sakit') {
    if (!profile) return;
    setBanner(null);
    const attendanceId = `${user.uid}_${today}`;
    const ref = doc(db, 'attendances', attendanceId);
    const cleanedCatatan = clampText(catatanAbsen, VALIDATION_LIMITS.CATATAN_ABSEN_MAX);

    setSavingAttendance(true);
    try {
      if (!todayAttendance) {
        await setDoc(ref, {
          internUid: user.uid,
          internNama: profile.nama,
          asalSekolah: profile.asalSekolah,
          posisiPenempatan: profile.posisiPenempatan,
          tanggal: today,
          statusKehadiran: nextStatus,
          jamMasuk: '',
          jamPulang: '',
          catatan: cleanedCatatan,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          internNama: profile.nama,
          asalSekolah: profile.asalSekolah,
          posisiPenempatan: profile.posisiPenempatan,
          statusKehadiran: nextStatus,
          jamMasuk: '',
          jamPulang: '',
          catatan: cleanedCatatan,
          updatedAt: serverTimestamp(),
        });
      }
      setStatusKehadiran(nextStatus);
      setJamPulang('');
      setShowManualAttendance(true);
      setBanner({
        type: 'success',
        text: `Status ${nextStatus} hari ini tercatat. Tambahkan alasan pada kolom catatan jika diperlukan.`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `attendances/${attendanceId}`);
    } finally {
      setSavingAttendance(false);
    }
  }

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setBanner(null);

    const err = validateTaskInput({
      judulTugas,
      kategori: kategoriTugas,
      linkCanva,
      tanggalTugas,
      deskripsi: deskripsiTugas,
    });
    if (err) {
      setBanner({ type: 'error', text: err });
      return;
    }

    const safeLink = linkCanva.trim() ? sanitizeExternalUrl(linkCanva) : '';
    const clampedJudul = clampText(judulTugas, VALIDATION_LIMITS.JUDUL_MAX);
    const clampedKategori = clampText(kategoriTugas, VALIDATION_LIMITS.KATEGORI_MAX);
    const clampedDeskripsi = clampText(deskripsiTugas, VALIDATION_LIMITS.DESKRIPSI_MAX);

    setSubmittingTask(true);
    try {
      const docRef = await addDoc(collection(db, 'tasks'), {
        internUid: user.uid,
        internNama: profile.nama,
        asalSekolah: profile.asalSekolah,
        posisiPenempatan: profile.posisiPenempatan,
        judulTugas: clampedJudul,
        deskripsi: clampedDeskripsi,
        kategori: clampedKategori,
        linkCanva: safeLink,
        status: initialTaskStatus,
        tanggalTugas,
        catatanAdmin: '',
        emailNotified: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (initialTaskStatus === 'selesai') {
        try {
          const emailRes = await dispatchTaskCompletedEmail({
            user,
            taskId: docRef.id,
            judulTugas: clampedJudul,
            internNama: profile.nama,
            asalSekolah: profile.asalSekolah,
            posisiPenempatan: profile.posisiPenempatan,
            kategori: clampedKategori,
            tanggalTugas,
            linkCanva: safeLink,
            deskripsi: clampedDeskripsi,
          });
          await updateDoc(doc(db, 'tasks', docRef.id), {
            emailNotified: true,
            updatedAt: serverTimestamp(),
          });
          setBanner({
            type: 'success',
            text:
              emailRes.deliveryStatus === 'sent'
                ? `Tugas disimpan sebagai Selesai dan notifikasi email terkirim ke ${emailRes.recipientEmail}.`
                : `Tugas disimpan sebagai Selesai. ${emailRes.providerMessage}`,
          });
        } catch (emailErr) {
          setBanner({
            type: 'success',
            text: `Tugas berhasil diajukan sebagai Selesai, namun notifikasi email tertunda: ${emailErr instanceof Error ? emailErr.message : 'Kesalahan jaringan'}`,
          });
        }
      } else {
        setBanner({ type: 'success', text: 'Tugas baru berhasil ditambahkan ke daftar pengerjaan.' });
      }

      setJudulTugas('');
      setLinkCanva('');
      setDeskripsiTugas('');
      setInitialTaskStatus('proses');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'tasks');
    } finally {
      setSubmittingTask(false);
    }
  }

  async function handleMarkTaskCompleted(task: TaskItem) {
    if (!profile) return;
    setBanner(null);
    setUpdatingTaskId(task.id);
    try {
      await updateDoc(doc(db, 'tasks', task.id), {
        status: 'selesai',
        updatedAt: serverTimestamp(),
      });

      try {
        const emailRes = await dispatchTaskCompletedEmail({
          user,
          taskId: task.id,
          judulTugas: task.judulTugas,
          internNama: profile.nama,
          asalSekolah: profile.asalSekolah,
          posisiPenempatan: profile.posisiPenempatan,
          kategori: task.kategori,
          tanggalTugas: task.tanggalTugas,
          linkCanva: task.linkCanva,
          deskripsi: task.deskripsi,
        });
        await updateDoc(doc(db, 'tasks', task.id), {
          emailNotified: true,
          updatedAt: serverTimestamp(),
        });
        setBanner({
          type: 'success',
          text:
            emailRes.deliveryStatus === 'sent'
              ? `Tugas "${task.judulTugas}" selesai! Notifikasi email terkirim ke Admin Humas.`
              : `Tugas "${task.judulTugas}" ditandai selesai. ${emailRes.providerMessage}`,
        });
      } catch (emailErr) {
        setBanner({
          type: 'success',
          text: `Tugas ditandai selesai, namun pengiriman email gagal: ${emailErr instanceof Error ? emailErr.message : 'Kesalahan server'}`,
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `tasks/${task.id}`);
    } finally {
      setUpdatingTaskId(null);
    }
  }

  function openEditModal(task: TaskItem) {
    setEditingTask(task);
    setEditJudul(task.judulTugas);
    setEditKategori(task.kategori);
    setEditTanggal(task.tanggalTugas);
    setEditLinkCanva(task.linkCanva);
    setEditDeskripsi(task.deskripsi);
    setEditStatus(task.status === 'selesai' ? 'selesai' : 'proses');
  }

  async function handleUpdateTask(e: React.FormEvent) {
    e.preventDefault();
    if (!editingTask || !profile) return;
    setBanner(null);

    const err = validateTaskInput({
      judulTugas: editJudul,
      kategori: editKategori,
      linkCanva: editLinkCanva,
      tanggalTugas: editTanggal,
      deskripsi: editDeskripsi,
    });
    if (err) {
      setBanner({ type: 'error', text: err });
      return;
    }

    const safeLink = editLinkCanva.trim() ? sanitizeExternalUrl(editLinkCanva) : '';
    const clampedJudul = clampText(editJudul, VALIDATION_LIMITS.JUDUL_MAX);
    const clampedKategori = clampText(editKategori, VALIDATION_LIMITS.KATEGORI_MAX);
    const clampedDeskripsi = clampText(editDeskripsi, VALIDATION_LIMITS.DESKRIPSI_MAX);
    const wasNotCompleted = editingTask.status !== 'selesai';

    setUpdatingTaskId(editingTask.id);
    try {
      await updateDoc(doc(db, 'tasks', editingTask.id), {
        internNama: profile.nama,
        asalSekolah: profile.asalSekolah,
        posisiPenempatan: profile.posisiPenempatan,
        judulTugas: clampedJudul,
        kategori: clampedKategori,
        tanggalTugas: editTanggal,
        linkCanva: safeLink,
        deskripsi: clampedDeskripsi,
        status: editStatus,
        updatedAt: serverTimestamp(),
      });

      if (editStatus === 'selesai' && wasNotCompleted) {
        try {
          const emailRes = await dispatchTaskCompletedEmail({
            user,
            taskId: editingTask.id,
            judulTugas: clampedJudul,
            internNama: profile.nama,
            asalSekolah: profile.asalSekolah,
            posisiPenempatan: profile.posisiPenempatan,
            kategori: clampedKategori,
            tanggalTugas: editTanggal,
            linkCanva: safeLink,
            deskripsi: clampedDeskripsi,
          });
          await updateDoc(doc(db, 'tasks', editingTask.id), {
            emailNotified: true,
            updatedAt: serverTimestamp(),
          });
          setBanner({
            type: 'success',
            text:
              emailRes.deliveryStatus === 'sent'
                ? `Tugas diperbarui & notifikasi email selesai terkirim ke Admin Humas.`
                : `Tugas diperbarui sebagai selesai. ${emailRes.providerMessage}`,
          });
        } catch {
          setBanner({ type: 'success', text: 'Tugas berhasil diperbarui sebagai Selesai.' });
        }
      } else {
        setBanner({ type: 'success', text: 'Perubahan tugas berhasil disimpan.' });
      }
      setEditingTask(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `tasks/${editingTask.id}`);
    } finally {
      setUpdatingTaskId(null);
    }
  }

  async function handleDeleteTask(taskId: string) {
    setUpdatingTaskId(taskId);
    try {
      await deleteDoc(doc(db, 'tasks', taskId));
      setBanner({ type: 'success', text: 'Tugas berhasil dihapus.' });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `tasks/${taskId}`);
    } finally {
      setUpdatingTaskId(null);
    }
  }

  const filteredTasks = useMemo(() => {
    if (taskFilter === 'semua') return tasks;
    return tasks.filter((t) => t.status === taskFilter);
  }, [tasks, taskFilter]);

  const stats = useMemo(() => {
    const selesai = tasks.filter((t) => t.status === 'selesai' || t.status === 'disetujui').length;
    const hadir = attendances.filter((a) => a.statusKehadiran === 'Hadir').length;
    return {
      totalTugas: tasks.length,
      selesai,
      prosesRevisi: tasks.length - selesai,
      hadir,
    };
  }, [tasks, attendances]);

  if (!profileLoaded) {
    return (
      <div className="min-h-screen bg-[#F6F8FC] flex flex-col items-center justify-center p-6 gap-3">
        <BrandLogoMark className="w-10 h-10" />
        <div className="text-sm font-medium text-slate-600">Memuat data profil magang...</div>
      </div>
    );
  }

  // First-time onboarding when intern profile does not exist yet
  if (!profile) {
    return (
      <div className="min-h-screen bg-[#F6F8FC] flex flex-col relative">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top,_rgba(14,165,233,0.10),_rgba(20,184,166,0.06)_45%,_transparent_75%)]"
        />

        <header className="relative z-10 bg-white/80 backdrop-blur-md border-b border-slate-200/80 px-6 py-4 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3">
            <BrandLogoMark className="w-8 h-8" />
            <span className="text-lg font-bold text-slate-900 whitespace-nowrap font-display tracking-tight">
              SiMagang IKP
            </span>
          </div>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </header>

        <main className="relative z-10 flex-1 max-w-2xl w-full mx-auto px-6 py-10">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="surface-card rounded-2xl p-8"
          >
            <p className="text-xs font-semibold text-sky-700 mb-2">
              Pendaftaran Biodata Adik Magang · Bidang IKP Dinas Kominfo Jatim
            </p>
            <h1 className="text-2xl font-bold text-slate-900 mb-2 font-display tracking-tight">
              Lengkapi Data Diri Magang Anda
            </h1>
            <p className="text-sm text-slate-600 mb-6">
              Data ini akan otomatis terhubung pada setiap catatan absensi harian dan pengajuan tugas Canva Anda.
            </p>

            {banner && (
              <div
                role="alert"
                className={`mb-6 p-4 rounded-2xl border text-sm ${
                  banner.type === 'error'
                    ? 'bg-red-50/90 border-red-200 text-red-700'
                    : 'bg-emerald-50/90 border-emerald-200 text-emerald-700'
                }`}
              >
                {banner.text}
              </div>
            )}

            <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-6">
              <BiodataFormFields
                value={biodataForm}
                onChange={setBiodataForm}
                emailEditable={false}
                idPrefix="onboard"
              />

              <button
                type="submit"
                disabled={savingProfile}
                className="w-full py-3 px-5 text-sm font-semibold text-white bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-700 hover:to-teal-700 disabled:opacity-60 rounded-xl shadow-sm shadow-sky-600/15 transition-all cursor-pointer"
              >
                {savingProfile ? 'Menyimpan Biodata...' : 'Simpan Biodata & Masuk Portal'}
              </button>
            </form>
          </motion.div>
        </main>
      </div>
    );
  }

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
              Portal Adik Magang · Kominfo Jatim
            </span>
          </div>
        </div>

        <nav className="flex-1 px-3.5 py-5 space-y-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('harian')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm rounded-xl transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'harian'
                ? 'bg-gradient-to-r from-sky-50 to-teal-50/70 text-sky-800 font-semibold ring-1 ring-sky-200/70'
                : 'text-slate-600 font-medium hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <ClipboardList className={`w-4 h-4 shrink-0 ${activeTab === 'harian' ? 'text-sky-600' : 'text-slate-400'}`} />
            <span>Absensi &amp; Tugas Harian</span>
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
            <CalendarCheck className={`w-4 h-4 shrink-0 ${activeTab === 'absensi' ? 'text-sky-600' : 'text-slate-400'}`} />
            <span>Riwayat Kehadiran</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('profil')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm rounded-xl transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'profil'
                ? 'bg-gradient-to-r from-sky-50 to-teal-50/70 text-sky-800 font-semibold ring-1 ring-sky-200/70'
                : 'text-slate-600 font-medium hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <UserCheck className={`w-4 h-4 shrink-0 ${activeTab === 'profil' ? 'text-sky-600' : 'text-slate-400'}`} />
            <span>Isi Biodata</span>
          </button>
        </nav>

        <div className="p-4 border-t border-slate-200/80 space-y-3">
          <div className="flex items-start gap-3">
            <InitialsAvatar name={profile.nama} size="md" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">{profile.nama}</p>
              <p className="text-[11px] text-slate-500 truncate">{profile.asalSekolah}</p>
              <p className="text-[11px] font-medium text-sky-700 truncate">{profile.posisiPenempatan}</p>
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

        {/* Top Bar Contract */}
        <header className="relative z-10 bg-white/80 backdrop-blur-md border-b border-slate-200/80 px-6 py-4 flex items-center justify-between gap-8">
          <div className="min-w-0 flex items-center gap-3">
            <div className="lg:hidden">
              <BrandLogoMark className="w-7 h-7" />
            </div>
            <p className="text-xs text-slate-500 truncate">
              Bidang IKP Kominfo Jatim / Portal Magang /{' '}
              <span className="text-slate-900 font-semibold">
                {activeTab === 'harian'
                  ? 'Absensi & Tugas'
                  : activeTab === 'absensi'
                    ? 'Riwayat Kehadiran'
                    : 'Isi Biodata'}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
              {formatIndonesianDate(today)} · WIB
            </span>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        </header>

        {/* Mobile Tab Switcher */}
        <div className="lg:hidden relative z-10 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 py-2.5 flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('harian')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'harian'
                ? 'bg-gradient-to-r from-sky-600 to-teal-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Absensi &amp; Tugas
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('absensi')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'absensi'
                ? 'bg-gradient-to-r from-sky-600 to-teal-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Riwayat Kehadiran
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('profil')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'profil'
                ? 'bg-gradient-to-r from-sky-600 to-teal-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Isi Biodata
          </button>
        </div>

        <main className="relative z-10 flex-1 p-6 max-w-6xl w-full mx-auto space-y-6">
          {/* Welcome Strip */}
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="surface-card rounded-2xl px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-white via-white to-sky-50/40"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <InitialsAvatar name={profile.nama} size="md" />
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 font-display tracking-tight truncate">
                  Halo, {profile.nama}
                </h1>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {profile.asalSekolah} · {profile.posisiPenempatan}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {(!todayAttendance || todayAttendance.statusKehadiran !== 'Hadir') && (
                <button
                  type="button"
                  disabled={savingAttendance}
                  onClick={() => void handleQuickCheckIn()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-60 rounded-xl shadow-sm shadow-emerald-600/15 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{savingAttendance ? 'Mencatat...' : 'Klik Absen Masuk'}</span>
                </button>
              )}
              {todayAttendance &&
                todayAttendance.statusKehadiran === 'Hadir' &&
                !todayAttendance.jamPulang && (
                  <>
                    <span className="text-xs text-emerald-700 font-medium font-mono tabular-nums whitespace-nowrap">
                      Masuk {todayAttendance.jamMasuk} WIB
                    </span>
                    <button
                      type="button"
                      disabled={savingAttendance}
                      onClick={() => void handleQuickCheckOut()}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-700 hover:to-teal-700 disabled:opacity-60 rounded-xl shadow-sm shadow-sky-600/15 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{savingAttendance ? 'Mencatat...' : 'Klik Absen Pulang'}</span>
                    </button>
                  </>
                )}
              {todayAttendance &&
                todayAttendance.statusKehadiran === 'Hadir' &&
                todayAttendance.jamPulang && (
                  <span className="text-xs text-slate-600 font-mono tabular-nums whitespace-nowrap">
                    Masuk {todayAttendance.jamMasuk} · Pulang {todayAttendance.jamPulang} WIB
                  </span>
                )}
              {activeTab !== 'profil' ? (
                <button
                  type="button"
                  onClick={() => setActiveTab('profil')}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Perbarui Biodata</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveTab('harian')}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  <span>Kembali ke Tugas Harian</span>
                </button>
              )}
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
                className="text-current opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Ringkasan Statistik Pribadi */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="surface-card rounded-2xl p-5 hover:-translate-y-0.5 transition-transform duration-200">
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-medium text-slate-500">Total Tugas Anda</p>
                <span className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 inline-flex items-center justify-center shrink-0">
                  <ClipboardList className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-bold text-slate-900 font-mono tabular-nums mt-2">
                {stats.totalTugas}
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5 hover:-translate-y-0.5 transition-transform duration-200">
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-medium text-slate-500">Selesai &amp; Disetujui</p>
                <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 inline-flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-bold text-emerald-700 font-mono tabular-nums mt-2">
                {stats.selesai}
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5 hover:-translate-y-0.5 transition-transform duration-200">
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-medium text-slate-500">Proses / Revisi</p>
                <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 inline-flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-bold text-amber-700 font-mono tabular-nums mt-2">
                {stats.prosesRevisi}
              </p>
            </div>

            <div className="surface-card rounded-2xl p-5 hover:-translate-y-0.5 transition-transform duration-200">
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-medium text-slate-500">Total Hari Hadir</p>
                <span className="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 inline-flex items-center justify-center shrink-0">
                  <CalendarCheck className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-bold text-sky-700 font-mono tabular-nums mt-2">
                {stats.hadir}
              </p>
            </div>
          </section>

          {activeTab === 'harian' && (
            <motion.div
              key="intern-tab-harian"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Panel Absensi Hari Ini */}
                <section className="lg:col-span-5 surface-card rounded-2xl p-6 space-y-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-slate-900 font-display">
                        Tools Absensi Cepat
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {formatIndonesianDate(today)} ·{' '}
                        {todayAttendance ? (
                          <span className="text-emerald-700 font-semibold">
                            {todayAttendance.statusKehadiran}
                          </span>
                        ) : (
                          <span className="text-amber-700 font-semibold">Belum Absen</span>
                        )}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-sky-700 font-mono tabular-nums">
                        {liveWibClock} WIB
                      </p>
                      <p className="text-[11px] text-slate-400">Waktu Indonesia Barat</p>
                    </div>
                  </div>

                  {/* 4 Tombol Absensi Sekali Klik */}
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={savingAttendance}
                      onClick={() => void handleQuickCheckIn()}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-60 flex flex-col gap-2 ${
                        todayAttendance?.statusKehadiran === 'Hadir'
                          ? 'bg-emerald-50/90 border-emerald-200 text-emerald-950'
                          : 'bg-gradient-to-br from-emerald-600 to-teal-600 border-transparent text-white shadow-sm shadow-emerald-600/15 hover:from-emerald-700 hover:to-teal-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`w-8 h-8 rounded-lg inline-flex items-center justify-center ${
                            todayAttendance?.statusKehadiran === 'Hadir'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-white/20 text-white'
                          }`}
                        >
                          <LogIn className="w-4 h-4" />
                        </span>
                        {todayAttendance?.statusKehadiran === 'Hadir' && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-bold font-display leading-tight">
                          Absen Masuk
                        </p>
                        <p
                          className={`text-[11px] mt-0.5 font-mono tabular-nums ${
                            todayAttendance?.statusKehadiran === 'Hadir'
                              ? 'text-emerald-700'
                              : 'text-emerald-50'
                          }`}
                        >
                          {todayAttendance?.statusKehadiran === 'Hadir'
                            ? `Masuk ${todayAttendance.jamMasuk} WIB`
                            : 'Klik hadir sekarang'}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={
                        savingAttendance || todayAttendance?.statusKehadiran !== 'Hadir'
                      }
                      onClick={() => void handleQuickCheckOut()}
                      className={`p-3.5 rounded-xl border text-left transition-all flex flex-col gap-2 ${
                        todayAttendance?.statusKehadiran !== 'Hadir'
                          ? 'bg-slate-50 border-slate-200/80 text-slate-400 cursor-not-allowed'
                          : todayAttendance.jamPulang
                            ? 'bg-sky-50/90 border-sky-200 text-sky-950 cursor-pointer hover:bg-sky-100/70'
                            : 'bg-gradient-to-br from-sky-600 to-teal-600 border-transparent text-white shadow-sm shadow-sky-600/15 hover:from-sky-700 hover:to-teal-700 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`w-8 h-8 rounded-lg inline-flex items-center justify-center ${
                            todayAttendance?.statusKehadiran !== 'Hadir'
                              ? 'bg-slate-200/70 text-slate-400'
                              : todayAttendance.jamPulang
                                ? 'bg-sky-100 text-sky-700'
                                : 'bg-white/20 text-white'
                          }`}
                        >
                          <LogOut className="w-4 h-4" />
                        </span>
                        {todayAttendance?.jamPulang && (
                          <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-bold font-display leading-tight">
                          Absen Pulang
                        </p>
                        <p
                          className={`text-[11px] mt-0.5 font-mono tabular-nums ${
                            todayAttendance?.statusKehadiran !== 'Hadir'
                              ? 'text-slate-400'
                              : todayAttendance.jamPulang
                                ? 'text-sky-700'
                                : 'text-sky-50'
                          }`}
                        >
                          {todayAttendance?.statusKehadiran !== 'Hadir'
                            ? 'Absen masuk dahulu'
                            : todayAttendance.jamPulang
                              ? `Pulang ${todayAttendance.jamPulang} WIB`
                              : 'Klik catat pulang'}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={savingAttendance}
                      onClick={() => void handleQuickAbsenceStatus('Izin')}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-60 flex flex-col gap-2 ${
                        todayAttendance?.statusKehadiran === 'Izin'
                          ? 'bg-amber-50 border-amber-300 text-amber-950'
                          : 'bg-slate-50/70 border-slate-200/90 text-slate-800 hover:bg-amber-50/60 hover:border-amber-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="w-8 h-8 rounded-lg bg-amber-100/80 text-amber-700 inline-flex items-center justify-center">
                          <CalendarOff className="w-4 h-4" />
                        </span>
                        {todayAttendance?.statusKehadiran === 'Izin' && (
                          <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-bold font-display leading-tight">
                          Ajukan Izin
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {todayAttendance?.statusKehadiran === 'Izin'
                            ? 'Status Izin aktif'
                            : 'Klik jika izin hari ini'}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={savingAttendance}
                      onClick={() => void handleQuickAbsenceStatus('Sakit')}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-60 flex flex-col gap-2 ${
                        todayAttendance?.statusKehadiran === 'Sakit'
                          ? 'bg-red-50 border-red-300 text-red-950'
                          : 'bg-slate-50/70 border-slate-200/90 text-slate-800 hover:bg-red-50/60 hover:border-red-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="w-8 h-8 rounded-lg bg-red-100/80 text-red-700 inline-flex items-center justify-center">
                          <HeartPulse className="w-4 h-4" />
                        </span>
                        {todayAttendance?.statusKehadiran === 'Sakit' && (
                          <CheckCircle2 className="w-4 h-4 text-red-600 shrink-0" />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-bold font-display leading-tight">
                          Lapor Sakit
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {todayAttendance?.statusKehadiran === 'Sakit'
                            ? 'Status Sakit aktif'
                            : 'Klik jika sedang sakit'}
                        </p>
                      </div>
                    </button>
                  </div>

                  {/* Toggle Sesuaikan Jam / Catatan Manual */}
                  <div className="border-t border-slate-100 pt-3.5">
                    <button
                      type="button"
                      onClick={() => setShowManualAttendance((prev) => !prev)}
                      className="w-full flex items-center justify-between gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900 py-1 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2">
                        <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                        <span>Sesuaikan Jam atau Tambah Catatan</span>
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 transition-transform ${
                          showManualAttendance ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {showManualAttendance && (
                      <form onSubmit={(e) => void handleSaveAttendance(e)} className="space-y-4 pt-3">
                        <div>
                          <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Status Kehadiran
                          </span>
                          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100/90 rounded-xl">
                            {(['Hadir', 'Izin', 'Sakit'] as AttendanceStatus[]).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => setStatusKehadiran(st)}
                                className={`py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                                  statusKehadiran === st
                                    ? 'bg-white text-slate-900 shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </div>

                        {statusKehadiran === 'Hadir' && (
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label htmlFor="jam-masuk" className="block text-xs font-semibold text-slate-700 mb-1">
                                Jam Masuk (WIB)
                              </label>
                              <input
                                id="jam-masuk"
                                type="time"
                                value={jamMasuk}
                                onChange={(e) => setJamMasuk(e.target.value)}
                                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
                              />
                            </div>
                            <div>
                              <label htmlFor="jam-pulang" className="block text-xs font-semibold text-slate-700 mb-1">
                                Jam Pulang (Opsional)
                              </label>
                              <input
                                id="jam-pulang"
                                type="time"
                                value={jamPulang}
                                onChange={(e) => setJamPulang(e.target.value)}
                                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
                              />
                            </div>
                          </div>
                        )}

                        <div>
                          <label htmlFor="catatan-absen" className="block text-xs font-semibold text-slate-700 mb-1">
                            Catatan Kehadiran (Opsional)
                          </label>
                          <textarea
                            id="catatan-absen"
                            rows={2}
                            maxLength={VALIDATION_LIMITS.CATATAN_ABSEN_MAX}
                            value={catatanAbsen}
                            onChange={(e) => setCatatanAbsen(e.target.value)}
                            placeholder={
                              statusKehadiran === 'Hadir'
                                ? 'Contoh: Piket ruang redaksi IKP / liputan lapangan'
                                : 'Tuliskan alasan izin atau sakit'
                            }
                            className="w-full px-3 py-2 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={savingAttendance}
                          className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-800 hover:bg-slate-900 disabled:opacity-60 rounded-xl shadow-xs transition-all cursor-pointer"
                        >
                          {savingAttendance
                            ? 'Menyimpan...'
                            : todayAttendance
                              ? 'Simpan Perubahan Absensi'
                              : 'Simpan Absensi Hari Ini'}
                        </button>
                      </form>
                    )}
                  </div>
                </section>

                {/* Panel Input Tugas Baru + Link Canva */}
                <section className="lg:col-span-7 surface-card rounded-2xl p-6">
                  <div className="mb-4">
                    <h2 className="text-base font-bold text-slate-900 font-display">
                      Input Tugas &amp; Tautan Canva
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Tugas yang ditandai Selesai akan langsung mengirimkan notifikasi email ke Humas IKP.
                    </p>
                  </div>

                  <form onSubmit={(e) => void handleCreateTask(e)} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-8">
                        <label htmlFor="judul-tugas" className="block text-xs font-semibold text-slate-700 mb-1">
                          Judul Pekerjaan / Tugas
                        </label>
                        <input
                          id="judul-tugas"
                          type="text"
                          required
                          maxLength={VALIDATION_LIMITS.JUDUL_MAX}
                          value={judulTugas}
                          onChange={(e) => setJudulTugas(e.target.value)}
                          placeholder="Contoh: Desain Infografis Layanan Pengaduan Publik"
                          className="w-full px-3 py-2 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label htmlFor="tanggal-tugas" className="block text-xs font-semibold text-slate-700 mb-1">
                          Tanggal Tugas
                        </label>
                        <input
                          id="tanggal-tugas"
                          type="date"
                          required
                          value={tanggalTugas}
                          onChange={(e) => setTanggalTugas(e.target.value)}
                          className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="kategori-tugas" className="block text-xs font-semibold text-slate-700 mb-1">
                          Kategori Output
                        </label>
                        <select
                          id="kategori-tugas"
                          value={kategoriTugas}
                          onChange={(e) => setKategoriTugas(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
                        >
                          {KATEGORI_TUGAS_OPTIONS.map((k) => (
                            <option key={k} value={k}>
                              {k}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="link-canva" className="block text-xs font-semibold text-slate-700 mb-1">
                          Tautan Canva Tugas
                        </label>
                        <input
                          id="link-canva"
                          type="url"
                          maxLength={VALIDATION_LIMITS.LINK_MAX}
                          value={linkCanva}
                          onChange={(e) => setLinkCanva(e.target.value)}
                          placeholder="https://www.canva.com/design/..."
                          className="w-full px-3 py-2 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="deskripsi-tugas" className="block text-xs font-semibold text-slate-700 mb-1">
                        Rincian Pekerjaan (Opsional)
                      </label>
                      <textarea
                        id="deskripsi-tugas"
                        rows={2}
                        maxLength={VALIDATION_LIMITS.DESKRIPSI_MAX}
                        value={deskripsiTugas}
                        onChange={(e) => setDeskripsiTugas(e.target.value)}
                        placeholder="Jelaskan singkat materi atau progres desain yang dikerjakan"
                        className="w-full px-3 py-2 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
                      />
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                      <div className="inline-flex items-center gap-1 p-1 bg-slate-100/90 rounded-xl">
                        <button
                          type="button"
                          onClick={() => setInitialTaskStatus('proses')}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                            initialTaskStatus === 'proses'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          Sedang Dikerjakan
                        </button>
                        <button
                          type="button"
                          onClick={() => setInitialTaskStatus('selesai')}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                            initialTaskStatus === 'selesai'
                              ? 'bg-white text-sky-800 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          Selesai &amp; Ajukan
                        </button>
                      </div>

                      <button
                        type="submit"
                        disabled={submittingTask}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-700 hover:to-teal-700 disabled:opacity-60 rounded-xl shadow-sm shadow-sky-600/15 transition-all whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="w-4 h-4 shrink-0" />
                        <span>
                          {submittingTask
                            ? 'Menyimpan...'
                            : initialTaskStatus === 'selesai'
                              ? 'Kirim Tugas Selesai'
                              : 'Simpan Tugas'}
                        </span>
                      </button>
                    </div>
                  </form>
                </section>
              </div>

              {/* Daftar Tugas Saya */}
              <section className="surface-card rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 font-display">
                      Daftar Tugas Anda
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Perbarui tautan Canva atau tandai tugas selesai untuk ditinjau Admin Humas.
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100/90 rounded-xl overflow-x-auto">
                    {(
                      [
                        { key: 'semua', label: 'Semua' },
                        { key: 'proses', label: 'Proses' },
                        { key: 'selesai', label: 'Selesai' },
                        { key: 'revisi', label: 'Revisi' },
                        { key: 'disetujui', label: 'Disetujui' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setTaskFilter(item.key)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-all cursor-pointer ${
                          taskFilter === item.key
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {dataLoading ? (
                  <div className="p-6 space-y-3">
                    <div className="h-10 bg-slate-100 rounded-xl" />
                    <div className="h-10 bg-slate-100 rounded-xl" />
                  </div>
                ) : filteredTasks.length === 0 ? (
                  <div className="p-10 text-center">
                    <p className="text-sm font-medium text-slate-900 mb-1">
                      Belum ada catatan tugas pada filter ini
                    </p>
                    <p className="text-xs text-slate-500">
                      Gunakan formulir Input Tugas di atas untuk mencatat pekerjaan dan tautan Canva Anda.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4 whitespace-nowrap">Tanggal</th>
                          <th className="py-3 px-4">Judul &amp; Rincian</th>
                          <th className="py-3 px-4 whitespace-nowrap">Link Canva</th>
                          <th className="py-3 px-4 whitespace-nowrap">Status</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {filteredTasks.map((task) => {
                          const safeLink = sanitizeExternalUrl(task.linkCanva);
                          const isLocked = task.status === 'disetujui';
                          return (
                            <tr key={task.id} className="hover:bg-sky-50/30 transition-colors">
                              <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap align-top">
                                {formatIndonesianDate(task.tanggalTugas)}
                              </td>
                              <td className="py-3.5 px-4 align-top">
                                <p className="font-semibold text-slate-900 leading-snug">
                                  {task.judulTugas}
                                </p>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  {task.kategori}
                                  {task.deskripsi ? ` · ${task.deskripsi}` : ''}
                                </p>
                                {task.catatanAdmin && (
                                  <p className="text-xs text-red-700 mt-1.5">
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
                                  <span className="text-xs text-slate-400">Belum dilampirkan</span>
                                )}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap align-top">
                                <TaskStatusText status={task.status} />
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap align-top">
                                <div className="inline-flex items-center gap-1.5">
                                  {(task.status === 'proses' || task.status === 'revisi') && (
                                    <button
                                      type="button"
                                      disabled={updatingTaskId === task.id}
                                      onClick={() => void handleMarkTaskCompleted(task)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                                    >
                                      <Send className="w-3 h-3" />
                                      <span>Selesai</span>
                                    </button>
                                  )}
                                  {!isLocked && (
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(task)}
                                      aria-label="Edit tugas"
                                      className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {task.status === 'proses' && (
                                    <button
                                      type="button"
                                      disabled={updatingTaskId === task.id}
                                      onClick={() => void handleDeleteTask(task.id)}
                                      aria-label="Hapus tugas"
                                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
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
              key="intern-tab-absensi"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="surface-card rounded-2xl overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 font-display">
                    Riwayat Absensi Harian
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Catatan kehadiran Anda selama magang di Bidang IKP Dinas Kominfo Jatim.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {(!todayAttendance || todayAttendance.statusKehadiran !== 'Hadir') && (
                    <button
                      type="button"
                      disabled={savingAttendance}
                      onClick={() => void handleQuickCheckIn()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-60 rounded-xl shadow-xs transition-all whitespace-nowrap cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Klik Absen Masuk</span>
                    </button>
                  )}
                  {todayAttendance?.statusKehadiran === 'Hadir' && !todayAttendance.jamPulang && (
                    <button
                      type="button"
                      disabled={savingAttendance}
                      onClick={() => void handleQuickCheckOut()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-700 hover:to-teal-700 disabled:opacity-60 rounded-xl shadow-xs transition-all whitespace-nowrap cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Klik Absen Pulang</span>
                    </button>
                  )}
                  {(!todayAttendance || todayAttendance.statusKehadiran === 'Hadir') && (
                    <>
                      <button
                        type="button"
                        disabled={savingAttendance}
                        onClick={() => void handleQuickAbsenceStatus('Izin')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200/80 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <CalendarOff className="w-3.5 h-3.5" />
                        <span>Izin</span>
                      </button>
                      <button
                        type="button"
                        disabled={savingAttendance}
                        onClick={() => void handleQuickAbsenceStatus('Sakit')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200/80 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <HeartPulse className="w-3.5 h-3.5" />
                        <span>Sakit</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
              {attendances.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Belum ada catatan absensi harian. Silakan isi absensi di menu Absensi &amp; Tugas Harian.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Tanggal</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Jam Masuk</th>
                        <th className="py-3 px-4">Jam Pulang</th>
                        <th className="py-3 px-4">Catatan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {attendances.map((a) => (
                        <tr key={a.id} className="hover:bg-sky-50/30 transition-colors">
                          <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                            {formatIndonesianDate(a.tanggal)}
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

          {activeTab === 'profil' && (
            <motion.section
              key="intern-tab-profil"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-3xl surface-card rounded-2xl p-6 sm:p-8"
            >
              <div className="flex items-center gap-3 mb-2">
                <span className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 inline-flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-slate-900 font-display">
                    Formulir Isi Biodata Adik Magang
                  </h2>
                  <p className="text-xs text-slate-500">
                    Lengkapi atau perbarui biodata diri, asal sekolah/universitas, NIM/NIS, nomor WhatsApp, periode magang, dan posisi penempatan tugas di Bidang IKP.
                  </p>
                </div>
              </div>

              <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-6 mt-6">
                <BiodataFormFields
                  value={biodataForm}
                  onChange={setBiodataForm}
                  emailEditable={false}
                  idPrefix="edit"
                />

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-700 hover:to-teal-700 disabled:opacity-60 rounded-xl shadow-sm shadow-sky-600/15 transition-all cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {savingProfile ? 'Menyimpan...' : 'Simpan Biodata Magang'}
                </button>
              </form>
            </motion.section>
          )}
        </main>
      </div>

      {/* Modal Edit Tugas */}
      {editingTask && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-xs flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="surface-card rounded-2xl max-w-lg w-full p-6 shadow-xl"
          >
            <div className="flex items-center justify-between gap-4 mb-4">
              <h3 className="text-base font-bold text-slate-900 font-display">
                Perbarui Tugas &amp; Tautan Canva
              </h3>
              <button
                type="button"
                onClick={() => setEditingTask(null)}
                aria-label="Tutup modal"
                className="p-1 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleUpdateTask(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Judul Tugas
                </label>
                <input
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.JUDUL_MAX}
                  value={editJudul}
                  onChange={(e) => setEditJudul(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kategori
                  </label>
                  <select
                    value={editKategori}
                    onChange={(e) => setEditKategori(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15"
                  >
                    {KATEGORI_TUGAS_OPTIONS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={editTanggal}
                    onChange={(e) => setEditTanggal(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tautan Canva
                </label>
                <input
                  type="url"
                  maxLength={VALIDATION_LIMITS.LINK_MAX}
                  value={editLinkCanva}
                  onChange={(e) => setEditLinkCanva(e.target.value)}
                  placeholder="https://www.canva.com/design/..."
                  className="w-full px-3 py-2 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Deskripsi
                </label>
                <textarea
                  rows={2}
                  maxLength={VALIDATION_LIMITS.DESKRIPSI_MAX}
                  value={editDeskripsi}
                  onChange={(e) => setEditDeskripsi(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Status Pengerjaan
                </span>
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100/90 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setEditStatus('proses')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-all ${
                      editStatus === 'proses' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Sedang Dikerjakan
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditStatus('selesai')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-all ${
                      editStatus === 'selesai' ? 'bg-white text-sky-800 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Selesai &amp; Kirim Notifikasi
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingTask(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={updatingTaskId === editingTask.id}
                  className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-700 hover:to-teal-700 disabled:opacity-60 rounded-xl shadow-sm shadow-sky-600/15 cursor-pointer"
                >
                  {updatingTaskId === editingTask.id ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}
