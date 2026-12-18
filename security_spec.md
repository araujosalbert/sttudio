# Security Spec — Sttudio Sorriso Firestore Rules

## 1. Data Invariants
1. Default-deny catch-all at `/databases/{database}/documents/{document=**}`.
2. Only authenticated users with verified emails (`request.auth.token.email_verified == true`) can write or access clinic data.
3. Bootstrapped clinic admins are restricted to verified emails `albertaraujo4@gmail.com` and `sttudiosorriso@gmail.com`.
4. All clinic resources live under `/clinics/{clinicId}` and enforce parent membership (`isClinicMember(clinicId)` or `isClinicAdmin(clinicId)`).
5. Every `create` verifies strict key sets (`hasAll` + `hasOnly`), type safety, string length bounds, ID regex (`^[a-zA-Z0-9_\-]+$`), and `request.time` timestamps (`createdAt == request.time`, `updatedAt == request.time`).
6. Every `update` invokes `isValid[Entity](incoming())` first, preserves immutable fields (`id`, `clinicId`, `createdAt`, `ownerUid`), and uses `affectedKeys().hasOnly(...)` action branches.
7. Audit logs are append-only: `actorUid == request.auth.uid`, and `update` / `delete` are forbidden.
8. Only clinic admins can manage `users`, `invites`, and `members` (except a verified user claiming an exact matching pre-authorized invite document keyed by SHA-256 hex digest of their lowercased email).
9. List queries explicitly enforce `resource.data.clinicId == clinicId` alongside membership verification.

## 2. Dirty Dozen Malicious Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Read**: `GET /clinics/sttudio/patients/pat-1` with `auth: null`.
2. **Unverified Email Admin Spoof**: `GET /clinics/sttudio/patients/pat-1` with `email: "albertaraujo4@gmail.com"`, `email_verified: false`.
3. **Non-Member Read**: `GET /clinics/sttudio/patients/pat-1` with verified random email not in `members`.
4. **Shadow Field Injection**: `CREATE /clinics/sttudio/patients/pat-1` containing extra field `isAdmin: true`.
5. **ID Poisoning**: `CREATE /clinics/sttudio/patients/invalid$id!@#` with malformed ID or length > 128.
6. **Privilege Escalation on Member Self-Claim**: `CREATE /clinics/sttudio/members/uid1` claiming `role: "Administrador"` when invite specifies `role: "Operador"`.
7. **Immutable Field Tampering**: `UPDATE /clinics/sttudio/patients/pat-1` altering `clinicId` or `createdAt`.
8. **Fake Timestamp Injection**: `CREATE /clinics/sttudio/transactions/tr-1` with client timestamp instead of `request.time`.
9. **Audit Log Spoofing**: `CREATE /clinics/sttudio/auditLogs/aud-1` with `actorUid` != `request.auth.uid`.
10. **Audit Log Deletion/Tampering**: `DELETE` or `UPDATE /clinics/sttudio/auditLogs/aud-1` by any user including admin.
11. **Oversized Payload (Denial of Wallet)**: `CREATE /clinics/sttudio/attachments/att-1` with `url` > 900,000 chars.
12. **Unbounded Array Injection**: `CREATE /clinics/sttudio/patients/pat-1` with `alerts` array size > 30.
