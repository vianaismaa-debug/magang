import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface NotifyEmailParams {
  user: User;
  taskId: string;
  judulTugas: string;
  internNama: string;
  asalSekolah: string;
  posisiPenempatan: string;
  kategori: string;
  tanggalTugas: string;
  linkCanva: string;
  deskripsi: string;
}

export interface NotifyEmailResult {
  deliveryStatus: 'sent' | 'simulated';
  recipientEmail: string;
  providerMessage: string;
}

export async function dispatchTaskCompletedEmail(
  params: NotifyEmailParams
): Promise<NotifyEmailResult> {
  const token = await params.user.getIdToken();

  const response = await fetch('/api/notify-email', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      taskId: params.taskId,
      judulTugas: params.judulTugas,
      internNama: params.internNama,
      asalSekolah: params.asalSekolah,
      posisiPenempatan: params.posisiPenempatan,
      kategori: params.kategori,
      tanggalTugas: params.tanggalTugas,
      linkCanva: params.linkCanva,
      deskripsi: params.deskripsi,
    }),
  });

  if (!response.ok) {
    const errData = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(errData.error || 'Gagal memproses notifikasi email.');
  }

  const data = (await response.json()) as {
    deliveryStatus: 'sent' | 'simulated';
    recipientEmail: string;
    providerMessage: string;
  };

  try {
    await addDoc(collection(db, 'emailLogs'), {
      taskId: params.taskId,
      internUid: params.user.uid,
      internNama: params.internNama.slice(0, 120),
      judulTugas: params.judulTugas.slice(0, 180),
      recipientEmail: (data.recipientEmail || 'vianaismaa@gmail.com').slice(0, 160),
      deliveryStatus: data.deliveryStatus === 'sent' ? 'sent' : 'simulated',
      providerMessage: (data.providerMessage || '').slice(0, 300),
      sentAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'emailLogs');
  }

  return {
    deliveryStatus: data.deliveryStatus,
    recipientEmail: data.recipientEmail,
    providerMessage: data.providerMessage,
  };
}
