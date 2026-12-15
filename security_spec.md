# Security Specification — Sttudio Sorriso Firestore Rules

## 1. Data Invariants
1. **Clinic Workspace Ownership**: Every record under `/clinics/{clinicId}` belongs strictly to the verified authenticated clinic owner (`request.auth.token.email_verified == true` and either `clinicId == request.auth.uid` or `clinicId == 'sttudio-sorriso'` when `request.auth.token.email == 'sttudiosorriso@gmail.com'`).
2. **Relational Subcollection Sync**: All subcollections under `/clinics/{clinicId}/...` require the parent `/clinics/{clinicId}` document to exist with `ownerUid == request.auth.uid`. Patient subcollections (`evolutions`, `budgets`, `attachments`) also require the parent `/clinics/{clinicId}/patients/{patientId}` document to exist with `ownerUid == request.auth.uid` and `incoming().patientId == patientId`.
3. **Immutable Ownership & Server Timestamps**: `ownerUid` and `createdAt` must equal `request.auth.uid` and `request.time` on `create`, and cannot change on `update`. `updatedAt` must always equal `request.time`.
4. **Strict Key Allowlists & Size Bounds**: Every `create` checks `hasAll` and `hasOnly`; every `update` checks `affectedKeys().hasOnly(...)` alongside `isValid[Entity](incoming())`. All strings, arrays, and maps enforce explicit size bounds below the 1MB Firestore document limit.
5. **PII Isolation & Query Enforcement**: Patient PII (`patients`, `appointments`, `users`, `accessCodes`) is never publicly accessible. `allow list` explicitly checks `resource.data.ownerUid == request.auth.uid`.
6. **Database Access Codes Integrity**: Every record in `/clinics/{clinicId}/accessCodes/{accessCodeId}` strictly belongs to the clinic owner, links to a valid `userId`, enforces bounded `modules` and `active` boolean state, and forbids mutation of `ownerUid`, `id`, `userId`, or `createdAt`.

## 2. The "Dirty Dozen" Payloads (Expected `PERMISSION_DENIED`)
1. **Unauthenticated Read**: `GET /clinics/sttudio-sorriso/patients/pat-1` with `auth = null`.
2. **Unverified Email Spoof**: `CREATE /clinics/sttudio-sorriso` with `email_verified = false`.
3. **Cross-Tenant Clinic Access**: `LIST /clinics/sttudio-sorriso/patients` from another user UID/email.
4. **Owner UID Spoofing**: `CREATE /clinics/u1/patients/pat-1` with `ownerUid = "victim"`.
5. **Shadow Field Injection**: `CREATE /clinics/u1/users/usr-1` or `accessCodes/ac-1` with unexpected field `isAdmin: true`.
6. **Value Poisoning**: `UPDATE /clinics/u1/procedures/proc-1` with `price: -100` or oversized `name`.
7. **ID Poisoning**: `CREATE /clinics/u1/patients/invalid$id...` failing `isValidId()`.
8. **Orphaned Subcollection Write**: `CREATE /clinics/u1/patients/missing/evolutions/ev-1` without parent patient doc.
9. **Mismatched Foreign Key**: `CREATE /clinics/u1/patients/pat-1/budgets/bud-1` with `patientId: "pat-2"`.
10. **Forged Timestamp**: `CREATE /clinics/u1/transactions/tr-1` with client timestamp instead of `request.time`.
11. **Immutable Field Mutation**: `UPDATE /clinics/u1/accessCodes/ac-1` changing `ownerUid`, `userId`, or `createdAt`.
12. **Unbounded Array / Oversized Attachment**: `CREATE /clinics/u1/patients/pat-1/attachments/att-1` with `url > 850000` bytes or `budgets` with `items.size() > 50`.
