# Security Specification & Payload-First TDD — SiMagang IKP

## 1. Data Invariants
1. **Verified Identity**: All read and write operations require `request.auth != null && request.auth.token.email_verified == true`.
2. **Intern Profile Ownership & PII Isolation**: An intern profile at `/interns/{internId}` can only be created or read by the owning intern (`internId == request.auth.uid`) or a verified Humas Admin. Interns cannot list or read other interns' profiles or emails.
3. **Referential Integrity**: A task (`/tasks/{taskId}`) or daily attendance (`/attendances/{attendanceId}`) cannot be created unless the intern already has a valid profile document at `/interns/$(request.auth.uid)`.
4. **Daily Attendance Uniqueness**: Attendance document IDs must strictly follow `{uid}_{YYYY-MM-DD}`, preventing duplicate entries for the same intern on the same date.
5. **Terminal State Locking**: Once a task reaches status `'disetujui'`, the intern can no longer modify or delete it; only a Humas Admin can update or correct approved tasks.
6. **Temporal Integrity**: All `createdAt`, `updatedAt`, and `sentAt` timestamps must equal `request.time`.
7. **Strict Schema Enforcement**: Shadow fields, oversized strings, invalid `javascript:`/`data:` URLs in `linkCanva`, and malformed IDs are rejected on every write.

## 2. The "Dirty Dozen" Payloads (Must Return PERMISSION_DENIED)
1. **Unverified Email Spoof**: Signed-in user with `email: "vianaismaa@gmail.com"` and `email_verified: false` attempts to list `/interns`.
2. **Intern PII Scraping**: Intern A attempts `get` or `list` on `/interns` without `where('uid', '==', internA.uid)` or attempts `get(/interns/internB)`.
3. **Shadow Field Injection**: Intern creates `/interns/{uid}` with extra field `isAdmin: true`.
4. **Cross-User Task Spoofing**: Intern A creates `/tasks/{taskId}` with `internUid: "internB"`.
5. **Orphaned Task Write**: Signed-in user without an `/interns/{uid}` profile attempts to create a task in `/tasks/{taskId}`.
6. **Self-Approval Escalation**: Intern creates or updates `/tasks/{taskId}` setting `status: "disetujui"` or editing `catatanAdmin`.
7. **Terminal State Tampering**: Intern attempts to update `linkCanva` or `judulTugas` on a task whose existing `status` is `'disetujui'`.
8. **XSS Link Injection**: Intern submits `linkCanva: "javascript:alert(1)"` in `/tasks/{taskId}`.
9. **Client Timestamp Forgery**: Intern creates `/attendances/{id}` with `createdAt` set to a past date instead of `serverTimestamp()`.
10. **Duplicate / Spoofed Attendance ID**: Intern creates `/attendances/random_id_123` instead of `{uid}_{tanggal}`.
11. **Oversized ID / Denial of Wallet**: User attempts `create` on `/tasks/AAAA... (200 chars)` or injects a 5,000-character string into `judulTugas`.
12. **Unauthorized Admin Settings Access**: Non-admin intern attempts to read or write `/adminSettings/notifications` or `/admins/{uid}`.

## 3. Test Runner Reference
See `/firestore.rules.test.ts` for the automated verification test suite covering all 12 adversarial payloads.
