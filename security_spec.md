# Security Specification — Sttudio Sorriso Firestore Rules

## 1. Data Invariants
1. **Master Workspace Isolation**: Every clinic record (`/clinics/{clinicId}/...`) belongs strictly to the verified clinic owner (`request.auth.token.email_verified == true` and either `clinicId == request.auth.uid` or `clinicId == 'sttudio-sorriso'` when `request.auth.token.email == 'sttudiosorriso@gmail.com'`).
2. **Relational Subcollection Sync**: Subcollection documents under `/clinics/{clinicId}/...` cannot exist without a valid parent `/clinics/{clinicId}` document whose `ownerUid` matches `request.auth.uid`. Patient subcollections (`evolutions`, `budgets`, `attachments`) additionally require the parent `/clinics/{clinicId}/patients/{patientId}` document to exist and `incoming().patientId == patientId`.
3. **Immutable Ownership & Creation Timestamps**: `ownerUid` and `createdAt` must equal `request.auth.uid` and `request.time` on `create`, and must never change on `update`. `updatedAt` must always equal `request.time`.
4. **Strict Field Allowlisting & Size Bounds**: Every `create` verifies `hasAll` and `hasOnly`, every `update` uses `affectedKeys().hasOnly(...)` combined with `isValid[Entity](incoming())`, and every string and list enforces explicit `.size()` limits to stay far below the 1MB document limit.
5. **PII Isolation & Query Enforcement**: Patient PII (`patients`, `appointments`, `users`) is never publicly readable or shared across workspaces; `allow list` rules explicitly evaluate `resource.data.ownerUid == request.auth.uid` alongside workspace authorization.

## 2. The "Dirty Dozen" Payloads (Expected `PERMISSION_DENIED`)
1. **Unauthenticated Patient Read**: `GET /clinics/sttudio-sorriso/patients/pat-1` with `auth = null`.
2. **Unverified Email Spoof**: `CREATE /clinics/sttudio-sorriso` with `auth = { uid: "attacker", token: { email: "sttudiosorriso@gmail.com", email_verified: false } }`.
3. **Cross-Tenant Clinic Access**: `LIST /clinics/sttudio-sorriso/patients` with `auth = { uid: "other-user", token: { email: "other@gmail.com", email_verified: true } }`.
4. **Owner UID Spoofing on Create**: `CREATE /clinics/user-1/patients/pat-1` with `ownerUid: "victim-uid"` when `auth.uid == "user-1"`.
5. **Shadow / Ghost Field Injection**: `CREATE /clinics/user-1/users/usr-1` with extra field `isAdmin: true`.
6. **Value Poisoning on Update**: `UPDATE /clinics/user-1/procedures/proc-1` setting `price: -500` or `name: <300-char string>`.
7. **ID Poisoning**: `CREATE /clinics/user-1/patients/bad$id..1500chars` failing `isValidId()`.
8. **Orphaned Patient Evolution**: `CREATE /clinics/user-1/patients/nonexistent/evolutions/ev-1` without an existing parent patient document.
9. **Mismatched Patient Foreign Key**: `CREATE /clinics/user-1/patients/pat-1/budgets/bud-1` with `patientId: "pat-2"`.
10. **Client-Forged Timestamp**: `CREATE /clinics/user-1/transactions/tr-1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
11. **Immutable Field Mutation**: `UPDATE /clinics/user-1/transactions/tr-1` attempting to mutate `ownerUid` or `createdAt`.
12. **Unbounded Array / Oversized Attachment**: `CREATE /clinics/user-1/patients/pat-1/attachments/att-1` with `url` exceeding 850,000 bytes or `budgets` with `items.size() > 50`.
