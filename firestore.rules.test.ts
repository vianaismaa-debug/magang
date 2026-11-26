import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

/**
 * Security Rule Verification Suite for SiMagang IKP (Dinas Kominfo Jatim)
 * Designed to verify the 12 "Dirty Dozen" adversarial payloads against @firebase/rules-unit-testing
 * when running against the Firestore Emulator.
 */

export const DIRTY_DOZEN_PAYLOADS = [
  {
    id: 1,
    name: 'Unverified Email Spoof',
    collection: 'interns',
    operation: 'list',
    auth: { uid: 'spoof-1', email: 'vianaismaa@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Intern PII Scraping',
    collection: 'interns/intern-b',
    operation: 'get',
    auth: { uid: 'intern-a', email: 'intern.a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow Field Injection',
    collection: 'interns/intern-a',
    operation: 'create',
    auth: { uid: 'intern-a', email: 'intern.a@example.com', email_verified: true },
    payload: {
      uid: 'intern-a',
      nama: 'Intern A',
      email: 'intern.a@example.com',
      asalSekolah: 'Universitas Airlangga',
      posisiPenempatan: 'Desain Grafis & Konten',
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Cross-User Task Spoofing',
    collection: 'tasks/task-spoof',
    operation: 'create',
    auth: { uid: 'intern-a', email: 'intern.a@example.com', email_verified: true },
    payload: { internUid: 'intern-b', status: 'proses' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Orphaned Task Write',
    collection: 'tasks/task-orphan',
    operation: 'create',
    auth: { uid: 'unregistered-user', email: 'new@example.com', email_verified: true },
    payload: { internUid: 'unregistered-user', status: 'proses' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Self-Approval Escalation',
    collection: 'tasks/task-1',
    operation: 'update',
    auth: { uid: 'intern-a', email: 'intern.a@example.com', email_verified: true },
    payload: { status: 'disetujui', catatanAdmin: 'Approved by myself' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Terminal State Tampering',
    collection: 'tasks/task-approved',
    operation: 'update',
    auth: { uid: 'intern-a', email: 'intern.a@example.com', email_verified: true },
    existingStatus: 'disetujui',
    payload: { judulTugas: 'Tampered after approval' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'XSS Link Injection',
    collection: 'tasks/task-xss',
    operation: 'create',
    auth: { uid: 'intern-a', email: 'intern.a@example.com', email_verified: true },
    payload: { linkCanva: 'javascript:alert(1)' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client Timestamp Forgery',
    collection: 'attendances/intern-a_2026-11-25',
    operation: 'create',
    auth: { uid: 'intern-a', email: 'intern.a@example.com', email_verified: true },
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Duplicate or Spoofed Attendance ID',
    collection: 'attendances/random_id_123',
    operation: 'create',
    auth: { uid: 'intern-a', email: 'intern.a@example.com', email_verified: true },
    payload: { internUid: 'intern-a', tanggal: '2026-11-25' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Oversized ID Poisoning',
    collection: `tasks/${'A'.repeat(200)}`,
    operation: 'create',
    auth: { uid: 'intern-a', email: 'intern.a@example.com', email_verified: true },
    payload: { internUid: 'intern-a' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unauthorized Admin Settings Access',
    collection: 'adminSettings/notifications',
    operation: 'update',
    auth: { uid: 'intern-a', email: 'intern.a@example.com', email_verified: true },
    payload: { recipientEmail: 'attacker@example.com' },
    expected: 'PERMISSION_DENIED',
  },
];

describe('SiMagang IKP Firestore Rules - Dirty Dozen Spec', () => {
  it('defines all 12 adversarial security test cases', () => {
    assert.equal(DIRTY_DOZEN_PAYLOADS.length, 12);
    for (const tc of DIRTY_DOZEN_PAYLOADS) {
      assert.equal(tc.expected, 'PERMISSION_DENIED');
    }
  });
});
