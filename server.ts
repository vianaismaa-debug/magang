import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import nodemailer from 'nodemailer';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

dotenv.config();

interface FirebaseConfigFile {
  projectId: string;
  firestoreDatabaseId?: string;
}

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
let firebaseProjectId = '';

if (fs.existsSync(configPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseConfigFile;
    if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
      firebaseProjectId = parsed.projectId;
    }
  } catch (err) {
    console.error('Failed to read firebase-applet-config.json:', err);
  }
}

const adminApp = firebaseProjectId
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseProjectId })
  : null;

const DEFAULT_ADMIN_EMAIL = 'vianaismaa@gmail.com';

interface AuthenticatedRequest extends Request {
  user?: DecodedIdToken;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeSafeUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > 500) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function clampString(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS
  );
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!adminApp) {
    res.status(503).json({ error: 'Firebase project belum terkonfigurasi di server.' });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Token otorisasi diperlukan.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Token otorisasi kosong.' });
    return;
  }

  try {
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'Email akun Google belum terverifikasi.' });
      return;
    }
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Sesi login tidak valid atau kedaluwarsa.' });
  }
}

async function sendTaskNotificationEmail(params: {
  recipientEmail: string;
  taskId: string;
  judulTugas: string;
  internNama: string;
  asalSekolah: string;
  posisiPenempatan: string;
  kategori: string;
  tanggalTugas: string;
  linkCanva: string;
  deskripsi: string;
  isTest?: boolean;
}) {
  const {
    recipientEmail,
    taskId,
    judulTugas,
    internNama,
    asalSekolah,
    posisiPenempatan,
    kategori,
    tanggalTugas,
    linkCanva,
    deskripsi,
    isTest,
  } = params;

  const subjectPrefix = isTest ? '[UJI COBA] ' : '';
  const subject = `${subjectPrefix}[SiMagang IKP] Tugas Selesai: ${judulTugas} — ${internNama}`;

  const textBody = [
    `Notifikasi Pengajuan Tugas Selesai — Bidang IKP Dinas Kominfo Provinsi Jawa Timur`,
    ``,
    `Nama Adik Magang : ${internNama}`,
    `Asal Sekolah/Univ : ${asalSekolah}`,
    `Posisi Penempatan : ${posisiPenempatan}`,
    `Tanggal Tugas     : ${tanggalTugas}`,
    `Kategori          : ${kategori}`,
    `Judul Tugas       : ${judulTugas}`,
    `Link Canva        : ${linkCanva || '(Tidak dilampirkan)'}`,
    `Deskripsi         : ${deskripsi || '-'}`,
    `ID Tugas          : ${taskId}`,
    ``,
    `Silakan buka Dashboard Admin SiMagang IKP untuk meninjau dan menyetujui tugas ini.`,
  ].join('\n');

  const safeLinkHtml = linkCanva
    ? `<a href="${escapeHtml(linkCanva)}" style="color:#0284c7;text-decoration:underline;word-break:break-all;">${escapeHtml(linkCanva)}</a>`
    : `<span style="color:#64748b;">Tidak dilampirkan</span>`;

  const htmlBody = `
    <div style="font-family:'DM Sans',Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;background:#ffffff;color:#0f172a;">
      <div style="background:#0f172a;color:#ffffff;padding:20px 24px;">
        <div style="font-size:12px;letter-spacing:0.04em;color:#94a3b8;">Bidang Informasi &amp; Komunikasi Publik · Dinas Kominfo Jatim</div>
        <h2 style="margin:6px 0 0;font-size:18px;font-weight:700;">${isTest ? 'Uji Coba Notifikasi Email Tugas Selesai' : 'Pengajuan Tugas Baru Telah Diselesaikan'}</h2>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
          Adik magang <strong>${escapeHtml(internNama)}</strong> telah menandai tugas berikut sebagai <strong>Selesai</strong> dan siap ditinjau oleh Admin Humas.
        </p>
        <table style="width:100%;border-collapse:collapse;font-size:13px;border:1px solid #e2e8f0;">
          <tr><td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;background:#f8fafc;width:36%;color:#475569;">Nama</td><td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-weight:600;">${escapeHtml(internNama)}</td></tr>
          <tr><td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;background:#f8fafc;color:#475569;">Asal Sekolah/Univ</td><td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(asalSekolah)}</td></tr>
          <tr><td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;background:#f8fafc;color:#475569;">Posisi Penempatan</td><td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(posisiPenempatan)}</td></tr>
          <tr><td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;background:#f8fafc;color:#475569;">Judul Tugas</td><td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-weight:600;">${escapeHtml(judulTugas)}</td></tr>
          <tr><td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;background:#f8fafc;color:#475569;">Kategori &amp; Tanggal</td><td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(kategori)} · ${escapeHtml(tanggalTugas)}</td></tr>
          <tr><td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;background:#f8fafc;color:#475569;">Tautan Canva</td><td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;">${safeLinkHtml}</td></tr>
          <tr><td style="padding:10px 12px;background:#f8fafc;color:#475569;">Deskripsi</td><td style="padding:10px 12px;color:#334155;">${escapeHtml(deskripsi || '-')}</td></tr>
        </table>
      </div>
      <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
        SiMagang IKP · Dinas Komunikasi dan Informatika Provinsi Jawa Timur
      </div>
    </div>
  `;

  if (!isSmtpConfigured()) {
    return {
      deliveryStatus: 'simulated' as const,
      recipientEmail,
      providerMessage:
        'SMTP belum dikonfigurasi pada environment Secrets. Notifikasi dicatat ke riwayat email dashboard Admin.',
    };
  }

  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  const info = await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: recipientEmail,
    subject,
    text: textBody,
    html: htmlBody,
  });

  return {
    deliveryStatus: 'sent' as const,
    recipientEmail,
    providerMessage: `Email terkirim (${info.messageId || 'SMTP OK'})`,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/email-status', requireFirebaseAuth, (_req: AuthenticatedRequest, res: Response) => {
    const recipientEmail = clampString(process.env.ADMIN_NOTIFICATION_EMAIL, 160) || DEFAULT_ADMIN_EMAIL;
    res.json({
      smtpConfigured: isSmtpConfigured(),
      recipientEmail,
    });
  });

  app.post('/api/notify-email', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      const taskId = clampString(body.taskId, 128);
      const judulTugas = clampString(body.judulTugas, 180);
      const internNama = clampString(body.internNama, 120);
      const asalSekolah = clampString(body.asalSekolah, 160);
      const posisiPenempatan = clampString(body.posisiPenempatan, 100);
      const kategori = clampString(body.kategori, 80);
      const tanggalTugas = clampString(body.tanggalTugas, 10);
      const deskripsi = clampString(body.deskripsi, 1000);
      const linkCanva = sanitizeSafeUrl(body.linkCanva);

      if (!taskId || !judulTugas || !internNama) {
        res.status(400).json({ error: 'Data tugas tidak lengkap untuk pengiriman notifikasi.' });
        return;
      }

      const recipientEmail = clampString(process.env.ADMIN_NOTIFICATION_EMAIL, 160) || DEFAULT_ADMIN_EMAIL;
      const result = await sendTaskNotificationEmail({
        recipientEmail,
        taskId,
        judulTugas,
        internNama,
        asalSekolah: asalSekolah || '-',
        posisiPenempatan: posisiPenempatan || '-',
        kategori: kategori || 'Umum',
        tanggalTugas: tanggalTugas || new Date().toISOString().slice(0, 10),
        linkCanva,
        deskripsi,
      });

      res.json({ ok: true, ...result });
    } catch (error) {
      console.error('Error sending task notification email:', error);
      res.status(500).json({
        error: 'Gagal mengirim email notifikasi melalui SMTP.',
      });
    }
  });

  app.post('/api/test-email', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    if (req.user?.email !== DEFAULT_ADMIN_EMAIL) {
      res.status(403).json({ error: 'Hanya Admin Humas IKP yang dapat menjalankan uji coba email.' });
      return;
    }

    try {
      const body = req.body as Record<string, unknown>;
      const requestedRecipient = clampString(body.recipientEmail, 160);
      const recipientEmail =
        requestedRecipient && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requestedRecipient)
          ? requestedRecipient
          : clampString(process.env.ADMIN_NOTIFICATION_EMAIL, 160) || DEFAULT_ADMIN_EMAIL;

      const result = await sendTaskNotificationEmail({
        recipientEmail,
        taskId: 'test-notification',
        judulTugas: 'Uji Coba Notifikasi Tugas Infografis Layanan Publik',
        internNama: 'Adik Magang (Simulasi)',
        asalSekolah: 'Universitas Airlangga',
        posisiPenempatan: 'Desain Grafis & Konten',
        kategori: 'Desain Infografis',
        tanggalTugas: new Date().toISOString().slice(0, 10),
        linkCanva: 'https://www.canva.com/',
        deskripsi: 'Pengujian sistem notifikasi email pengajuan tugas selesai Bidang IKP Dinas Kominfo Jatim.',
        isTest: true,
      });

      res.json({ ok: true, ...result });
    } catch (error) {
      console.error('Error sending test email:', error);
      res.status(500).json({ error: 'Gagal mengirim email uji coba.' });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`SiMagang IKP server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
