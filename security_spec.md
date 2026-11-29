# FoodBridge Security Specification (Phase 0)

## 1. Core Data Invariants
1. **No Self-Assigned Admin**: Users cannot set `role: "admin"` during signup or update their own `role`, `accountStatus`, or `verificationStatus` fields.
2. **Verified NGO Gate**: Only NGOs whose `/ngos/{ngoId}` document has `verificationStatus == "verified"` can submit a `/donationRequests/{requestId}` document.
3. **Duplicate Request Prevention**: `requestId` is constrained to `${donationId}_${ngoId}`, blocking duplicate requests by the same NGO on the same donation.
4. **PII Isolation**: `/users/{uid}` and `/ngos/{ngoId}/private/{docId}` are readable only by the owner or Admin. `/donations/{donationId}/pickupContact/details` is readable only by the donor, the assigned NGO (when status is `Accepted`, `Ready for Pickup`, `Collected`, or `Distributed`), or Admin.
5. **Visakhapatnam Geography Lock**: User profiles require `city == "Visakhapatnam"` and `state == "Andhra Pradesh"`.
6. **Terminal State Locking**: Once a donation reaches `Distributed`, `Expired`, or `Cancelled`, non-admin users cannot modify it.
7. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`, and `createdAt` is immutable on update.
8. **Secure List Queries**: Every `allow list` rule evaluates `resource.data` directly without `get()`/`exists()` calls or blanket `isSignedIn()`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Self-Admin Registration**: `POST /users/{uid}` with `role: "admin"`.
2. **Self-Verification NGO**: `PATCH /ngos/{uid}` changing `verificationStatus: "verified"` as NGO owner.
3. **Unverified NGO Claim**: `POST /donationRequests/{id}` by an NGO with `verificationStatus: "pending"`.
4. **Unverified Email Write**: `POST /donations/{id}` when `request.auth.token.email_verified == false`.
5. **Email Spoofing Admin**: `GET /adminLogs/{id}` with admin email string but `email_verified: false`.
6. **Shadow Update Ghost Field**: `PATCH /donations/{id}` adding an undeclared `isPromoted: true` field.
7. **ID Poisoning**: `POST /donations/{"a".repeat(300)}` or invalid characters in document ID.
8. **Cross-User PII Read**: `GET /users/{otherUid}` as a non-owner non-admin user.
9. **Premature Pickup Contact Leak**: `GET /donations/{id}/pickupContact/details` by an NGO before the donation is `Accepted`.
10. **Terminal State Tampering**: `PATCH /donations/{id}` changing status from `Distributed` back to `Available` as non-admin.
11. **Non-Vizag Registration**: `POST /users/{uid}` with `city: "Hyderabad"`.
12. **Blanket List Scrape**: `LIST /users` or `LIST /donations` attempting to read all documents without matching `resource.data` constraint.
