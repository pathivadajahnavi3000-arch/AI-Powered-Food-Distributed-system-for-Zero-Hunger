import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  AiInsightsResult,
  AiMatchResult,
  BADGE_DEFINITIONS,
  BadgeKey,
  DonationRecord,
  DonationRequestRecord,
  DonationStatus,
  EventRecord,
  FoodCategory,
  LocationSource,
  NgoProfile,
  NgoVerificationStatus,
  NotificationType,
  PickupContactRecord,
  RewardRecord,
  StreakRecord,
  UserProfile,
  UserRole,
} from '../types';
import { isValidVizagLocality, isWithinVizagBounds } from '../data/vizagLocalities';
import { handleFirestoreError, OperationType } from '../utils/firestoreError';

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export interface OnboardingPayload {
  uid: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  locality: string;
  address: string;
  locationSource: LocationSource;
  placeId?: string;
  verifiedLat?: number;
  verifiedLng?: number;
  // Role-specific optional metadata
  businessName?: string;
  cuisineType?: string;
  fssaiNumber?: string;
  operatingHours?: string;
  organizationName?: string;
  registrationNumber?: string;
  capacityMealsPerDay?: number;
  acceptedCategories?: string[];
  vehicleAvailable?: boolean;
  preferredPickupWindow?: string;
  eventTypes?: string;
}

export async function completeUserOnboarding(payload: OnboardingPayload): Promise<void> {
  if (!isValidVizagLocality(payload.locality)) {
    throw new Error('Selected locality must be within Visakhapatnam, Andhra Pradesh.');
  }
  if (
    payload.locationSource === 'google_places_verified' &&
    typeof payload.verifiedLat === 'number' &&
    typeof payload.verifiedLng === 'number' &&
    !isWithinVizagBounds(payload.verifiedLat, payload.verifiedLng)
  ) {
    throw new Error('Location coordinates are outside Visakhapatnam, Andhra Pradesh.');
  }

  const batch = writeBatch(db);
  const now = serverTimestamp();

  const userDoc: Record<string, unknown> = {
    uid: payload.uid,
    name: payload.name.trim().slice(0, 120),
    email: payload.email.trim().slice(0, 160),
    phone: payload.phone.trim().slice(0, 20),
    role: payload.role,
    locality: payload.locality,
    address: payload.address.trim().slice(0, 240),
    city: 'Visakhapatnam',
    state: 'Andhra Pradesh',
    locationSource: payload.locationSource,
    accountStatus: 'active',
    createdAt: now,
    updatedAt: now,
  };
  if (payload.placeId) userDoc.placeId = payload.placeId.slice(0, 160);
  if (typeof payload.verifiedLat === 'number') userDoc.verifiedLat = payload.verifiedLat;
  if (typeof payload.verifiedLng === 'number') userDoc.verifiedLng = payload.verifiedLng;

  batch.set(doc(db, 'users', payload.uid), userDoc);

  const displayName =
    payload.role === 'restaurant'
      ? (payload.businessName || payload.name).trim().slice(0, 140)
      : payload.role === 'ngo' || payload.role === 'event_organizer'
      ? (payload.organizationName || payload.name).trim().slice(0, 140)
      : payload.name.trim().slice(0, 140);

  const publicDoc: Record<string, unknown> = {
    uid: payload.uid,
    displayName,
    role: payload.role,
    locality: payload.locality,
    locationSource: payload.locationSource,
    totalDonations: 0,
    totalMeals: 0,
    points: 0,
    currentStreak: 0,
    longestStreak: 0,
    badges: [],
    ngoVerified: false,
    accountStatus: 'active',
    updatedAt: now,
  };
  if (typeof payload.verifiedLat === 'number') publicDoc.verifiedLat = payload.verifiedLat;
  if (typeof payload.verifiedLng === 'number') publicDoc.verifiedLng = payload.verifiedLng;

  batch.set(doc(db, 'publicProfiles', payload.uid), publicDoc);

  if (payload.role === 'restaurant') {
    const restDoc: Record<string, unknown> = {
      uid: payload.uid,
      businessName: displayName,
      cuisineType: (payload.cuisineType || 'Multi-Cuisine').trim().slice(0, 80),
      fssaiNumber: (payload.fssaiNumber || '').trim().slice(0, 40),
      operatingHours: (payload.operatingHours || '9:00 AM - 11:00 PM').trim().slice(0, 80),
      locality: payload.locality,
      address: payload.address.trim().slice(0, 240),
      locationSource: payload.locationSource,
      accountStatus: 'active',
      totalDonations: 0,
      totalMeals: 0,
      points: 0,
      createdAt: now,
      updatedAt: now,
    };
    if (payload.placeId) restDoc.placeId = payload.placeId.slice(0, 160);
    if (typeof payload.verifiedLat === 'number') restDoc.verifiedLat = payload.verifiedLat;
    if (typeof payload.verifiedLng === 'number') restDoc.verifiedLng = payload.verifiedLng;
    batch.set(doc(db, 'restaurants', payload.uid), restDoc);
  } else if (payload.role === 'ngo') {
    const ngoDoc: Record<string, unknown> = {
      uid: payload.uid,
      organizationName: displayName,
      registrationNumber: (payload.registrationNumber || 'REG-PENDING').trim().slice(0, 60),
      locality: payload.locality,
      locationSource: payload.locationSource,
      capacityMealsPerDay: Math.max(1, Number(payload.capacityMealsPerDay) || 100),
      acceptedCategories:
        payload.acceptedCategories && payload.acceptedCategories.length > 0
          ? payload.acceptedCategories.slice(0, 10)
          : ['Cooked Meals', 'Vegetarian'],
      vehicleAvailable: Boolean(payload.vehicleAvailable),
      verificationStatus: 'pending',
      totalClaimed: 0,
      totalDistributed: 0,
      totalMealsDistributed: 0,
      createdAt: now,
      updatedAt: now,
    };
    if (payload.placeId) ngoDoc.placeId = payload.placeId.slice(0, 160);
    if (typeof payload.verifiedLat === 'number') ngoDoc.verifiedLat = payload.verifiedLat;
    if (typeof payload.verifiedLng === 'number') ngoDoc.verifiedLng = payload.verifiedLng;
    batch.set(doc(db, 'ngos', payload.uid), ngoDoc);

    batch.set(doc(db, 'ngos', payload.uid, 'private', 'contact'), {
      uid: payload.uid,
      address: payload.address.trim().slice(0, 240),
      contactPhone: payload.phone.trim().slice(0, 20),
      contactEmail: payload.email.trim().slice(0, 160),
      updatedAt: now,
    });
  } else if (payload.role === 'individual_donor') {
    batch.set(doc(db, 'individualDonors', payload.uid), {
      uid: payload.uid,
      displayName,
      locality: payload.locality,
      preferredPickupWindow: (payload.preferredPickupWindow || 'Flexible').trim().slice(0, 80),
      accountStatus: 'active',
      totalDonations: 0,
      totalMeals: 0,
      points: 0,
      createdAt: now,
      updatedAt: now,
    });
  } else if (payload.role === 'event_organizer') {
    batch.set(doc(db, 'eventOrganizers', payload.uid), {
      uid: payload.uid,
      organizationName: displayName,
      eventTypes: (payload.eventTypes || 'Community & Corporate Events').trim().slice(0, 120),
      locality: payload.locality,
      accountStatus: 'active',
      totalEvents: 0,
      totalDonations: 0,
      totalMeals: 0,
      points: 0,
      createdAt: now,
      updatedAt: now,
    });
  }

  if (payload.role !== 'ngo') {
    batch.set(doc(db, 'rewards', payload.uid), {
      uid: payload.uid,
      role: payload.role,
      displayName,
      points: 0,
      awardedMilestones: [],
      totalVerifiedMeals: 0,
      totalCompletedDonations: 0,
      updatedAt: now,
    });
    batch.set(doc(db, 'streaks', payload.uid), {
      uid: payload.uid,
      currentStreak: 0,
      longestStreak: 0,
      lastDonationDate: '',
      activeDates: [],
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${payload.uid}`);
  }
}

export async function updateUserProfileData(
  user: UserProfile,
  updates: {
    name: string;
    phone: string;
    locality: string;
    address: string;
    locationSource: LocationSource;
    placeId?: string;
    verifiedLat?: number;
    verifiedLng?: number;
    extraRoleFields?: Record<string, unknown>;
  }
): Promise<void> {
  if (!isValidVizagLocality(updates.locality)) {
    throw new Error('Location must remain within Visakhapatnam, Andhra Pradesh.');
  }

  const batch = writeBatch(db);
  const now = serverTimestamp();

  const userPatch: Record<string, unknown> = {
    name: updates.name.trim().slice(0, 120),
    phone: updates.phone.trim().slice(0, 20),
    locality: updates.locality,
    address: updates.address.trim().slice(0, 240),
    locationSource: updates.locationSource,
    updatedAt: now,
  };
  if (updates.placeId) userPatch.placeId = updates.placeId.slice(0, 160);
  if (typeof updates.verifiedLat === 'number') userPatch.verifiedLat = updates.verifiedLat;
  if (typeof updates.verifiedLng === 'number') userPatch.verifiedLng = updates.verifiedLng;

  batch.update(doc(db, 'users', user.uid), userPatch);

  const displayName =
    updates.extraRoleFields && typeof updates.extraRoleFields.businessName === 'string'
      ? updates.extraRoleFields.businessName.trim().slice(0, 140)
      : updates.extraRoleFields && typeof updates.extraRoleFields.organizationName === 'string'
      ? updates.extraRoleFields.organizationName.trim().slice(0, 140)
      : updates.name.trim().slice(0, 140);

  const publicPatch: Record<string, unknown> = {
    displayName,
    locality: updates.locality,
    locationSource: updates.locationSource,
    updatedAt: now,
  };
  if (typeof updates.verifiedLat === 'number') publicPatch.verifiedLat = updates.verifiedLat;
  if (typeof updates.verifiedLng === 'number') publicPatch.verifiedLng = updates.verifiedLng;
  batch.update(doc(db, 'publicProfiles', user.uid), publicPatch);

  if (user.role === 'restaurant') {
    batch.update(doc(db, 'restaurants', user.uid), {
      businessName: displayName,
      locality: updates.locality,
      address: updates.address.trim().slice(0, 240),
      locationSource: updates.locationSource,
      ...(updates.placeId ? { placeId: updates.placeId } : {}),
      ...(typeof updates.verifiedLat === 'number' ? { verifiedLat: updates.verifiedLat } : {}),
      ...(typeof updates.verifiedLng === 'number' ? { verifiedLng: updates.verifiedLng } : {}),
      ...(updates.extraRoleFields || {}),
      updatedAt: now,
    });
  } else if (user.role === 'ngo') {
    batch.update(doc(db, 'ngos', user.uid), {
      organizationName: displayName,
      locality: updates.locality,
      locationSource: updates.locationSource,
      ...(updates.placeId ? { placeId: updates.placeId } : {}),
      ...(typeof updates.verifiedLat === 'number' ? { verifiedLat: updates.verifiedLat } : {}),
      ...(typeof updates.verifiedLng === 'number' ? { verifiedLng: updates.verifiedLng } : {}),
      ...(updates.extraRoleFields || {}),
      updatedAt: now,
    });
    batch.set(doc(db, 'ngos', user.uid, 'private', 'contact'), {
      uid: user.uid,
      address: updates.address.trim().slice(0, 240),
      contactPhone: updates.phone.trim().slice(0, 20),
      contactEmail: user.email,
      updatedAt: now,
    });
  } else if (user.role === 'individual_donor') {
    batch.update(doc(db, 'individualDonors', user.uid), {
      displayName,
      locality: updates.locality,
      ...(updates.extraRoleFields || {}),
      updatedAt: now,
    });
  } else if (user.role === 'event_organizer') {
    batch.update(doc(db, 'eventOrganizers', user.uid), {
      organizationName: displayName,
      locality: updates.locality,
      ...(updates.extraRoleFields || {}),
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
  }
}

export async function sendNotification(params: {
  recipientId: string;
  senderId: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedDonationId?: string;
}): Promise<void> {
  const notificationId = makeId('notif');
  const payload: Record<string, unknown> = {
    notificationId,
    recipientId: params.recipientId,
    senderId: params.senderId,
    type: params.type,
    title: params.title.slice(0, 120),
    message: params.message.slice(0, 400),
    read: false,
    createdAt: serverTimestamp(),
  };
  if (params.relatedDonationId) {
    payload.relatedDonationId = params.relatedDonationId;
  }
  try {
    await setDoc(doc(db, 'notifications', notificationId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${notificationId}`);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export interface SubmitDonationInput {
  donationId?: string;
  donorId: string;
  donorName: string;
  donorRole: 'individual_donor' | 'restaurant' | 'event_organizer';
  eventId?: string;
  eventName?: string;
  foodName: string;
  category: FoodCategory;
  quantityDescription: string;
  servings: number;
  preparedAt: string;
  expiresAt: string;
  locality: string;
  fullAddress: string;
  addressAreaHint: string;
  locationSource: LocationSource;
  placeId?: string;
  verifiedLat?: number;
  verifiedLng?: number;
  description: string;
  imageUrl?: string;
  contactName: string;
  contactPhone: string;
  pickupNotes?: string;
}

export async function fetchVerifiedNgos(): Promise<NgoProfile[]> {
  try {
    const q = query(collection(db, 'ngos'), where('verificationStatus', '==', 'verified'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as NgoProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'ngos');
  }
}

export async function runAiNgoMatch(
  donation: {
    foodName: string;
    category: string;
    servings: number;
    expiresAt: string;
    preparedAt: string;
    locality: string;
    locationSource: string;
    verifiedLat?: number;
    verifiedLng?: number;
  },
  ngos: NgoProfile[]
): Promise<AiMatchResult> {
  const res = await fetch('/api/ai/match-ngos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ donation, ngos }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'AI NGO matching request failed.');
  }
  return data as AiMatchResult;
}

export async function submitDonation(
  input: SubmitDonationInput
): Promise<{ donationId: string; aiMatch: AiMatchResult | null }> {
  if (!isValidVizagLocality(input.locality)) {
    throw new Error('Donation locality must be within Visakhapatnam, Andhra Pradesh.');
  }

  const donationId = input.donationId || makeId('don');
  const now = serverTimestamp();

  // Attempt AI Smart Matching against verified Vizag NGOs
  let aiMatch: AiMatchResult | null = null;
  try {
    const verifiedNgos = await fetchVerifiedNgos();
    aiMatch = await runAiNgoMatch(
      {
        foodName: input.foodName,
        category: input.category,
        servings: input.servings,
        expiresAt: input.expiresAt,
        preparedAt: input.preparedAt,
        locality: input.locality,
        locationSource: input.locationSource,
        verifiedLat: input.verifiedLat,
        verifiedLng: input.verifiedLng,
      },
      verifiedNgos
    );
  } catch {
    aiMatch = null;
  }

  const recommendedNgoIds =
    aiMatch?.recommendations?.map((r) => r.ngoId).slice(0, 10) ?? [];

  const batch = writeBatch(db);

  const donationDoc: Record<string, unknown> = {
    donationId,
    donorId: input.donorId,
    donorName: input.donorName.trim().slice(0, 140),
    donorRole: input.donorRole,
    foodName: input.foodName.trim().slice(0, 140),
    category: input.category,
    quantityDescription: input.quantityDescription.trim().slice(0, 100),
    servings: Math.max(1, Math.round(input.servings)),
    preparedAt: input.preparedAt,
    expiresAt: input.expiresAt,
    locality: input.locality,
    addressAreaHint: (input.addressAreaHint || input.locality).trim().slice(0, 120),
    locationSource: input.locationSource,
    description: input.description.trim().slice(0, 600),
    status: 'Available',
    recommendedNgoIds,
    rewardsProcessed: false,
    createdAt: now,
    updatedAt: now,
  };
  if (input.eventId) donationDoc.eventId = input.eventId;
  if (input.eventName) donationDoc.eventName = input.eventName.slice(0, 160);
  if (input.placeId) donationDoc.placeId = input.placeId.slice(0, 160);
  if (typeof input.verifiedLat === 'number') donationDoc.verifiedLat = input.verifiedLat;
  if (typeof input.verifiedLng === 'number') donationDoc.verifiedLng = input.verifiedLng;
  if (input.imageUrl) donationDoc.imageUrl = input.imageUrl.slice(0, 500);
  if (aiMatch?.summary) donationDoc.aiMatchSummary = aiMatch.summary.slice(0, 600);

  batch.set(doc(db, 'donations', donationId), donationDoc);

  const contactDoc: Record<string, unknown> = {
    donorId: input.donorId,
    fullAddress: input.fullAddress.trim().slice(0, 280),
    contactName: input.contactName.trim().slice(0, 120),
    contactPhone: input.contactPhone.trim().slice(0, 20),
    updatedAt: now,
  };
  if (input.pickupNotes) contactDoc.pickupNotes = input.pickupNotes.trim().slice(0, 300);

  batch.set(doc(db, 'donations', donationId, 'pickupContact', 'details'), contactDoc);

  if (input.eventId) {
    batch.update(doc(db, 'events', input.eventId), {
      status: 'Surplus Reported',
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `donations/${donationId}`);
  }

  // Notify recommended verified NGOs
  if (aiMatch && aiMatch.recommendations.length > 0) {
    for (const rec of aiMatch.recommendations.slice(0, 3)) {
      try {
        await sendNotification({
          recipientId: rec.ngoId,
          senderId: input.donorId,
          type: 'donation_match',
          title: `Urgent Match: ${input.foodName} in ${input.locality}`,
          message: `${input.servings} servings available (${rec.distanceLabel}). ${rec.reason}`.slice(0, 400),
          relatedDonationId: donationId,
        });
      } catch {
        // Non-blocking notification error
      }
    }
  }

  return { donationId, aiMatch };
}

export async function updateDonationListing(
  donationId: string,
  updates: {
    foodName: string;
    category: FoodCategory;
    quantityDescription: string;
    servings: number;
    preparedAt: string;
    expiresAt: string;
    locality: string;
    addressAreaHint: string;
    description: string;
  }
): Promise<void> {
  if (!isValidVizagLocality(updates.locality)) {
    throw new Error('Locality must be within Visakhapatnam, Andhra Pradesh.');
  }
  try {
    await updateDoc(doc(db, 'donations', donationId), {
      foodName: updates.foodName.trim().slice(0, 140),
      category: updates.category,
      quantityDescription: updates.quantityDescription.trim().slice(0, 100),
      servings: Math.max(1, Math.round(updates.servings)),
      preparedAt: updates.preparedAt,
      expiresAt: updates.expiresAt,
      locality: updates.locality,
      addressAreaHint: updates.addressAreaHint.trim().slice(0, 120),
      description: updates.description.trim().slice(0, 600),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `donations/${donationId}`);
  }
}

export async function requestDonation(params: {
  donation: DonationRecord;
  ngo: NgoProfile;
  pickupEta: string;
  notes?: string;
}): Promise<void> {
  if (params.ngo.verificationStatus !== 'verified') {
    throw new Error('Only verified NGOs are permitted to request food donations.');
  }
  const requestId = `${params.donation.donationId}_${params.ngo.uid}`;
  const reqRef = doc(db, 'donationRequests', requestId);
  const existingReq = await getDoc(reqRef);
  if (existingReq.exists()) {
    throw new Error('Your NGO has already submitted a request for this donation.');
  }

  const batch = writeBatch(db);
  const now = serverTimestamp();

  const reqData: Record<string, unknown> = {
    requestId,
    donationId: params.donation.donationId,
    donorId: params.donation.donorId,
    ngoId: params.ngo.uid,
    ngoName: params.ngo.organizationName,
    ngoLocality: params.ngo.locality,
    status: 'Pending',
    pickupEta: params.pickupEta.trim().slice(0, 60),
    createdAt: now,
    updatedAt: now,
  };
  if (params.notes?.trim()) reqData.notes = params.notes.trim().slice(0, 300);

  batch.set(reqRef, reqData);

  if (params.donation.status === 'Available') {
    batch.update(doc(db, 'donations', params.donation.donationId), {
      status: 'Requested',
      updatedAt: now,
    });
  }

  batch.update(doc(db, 'ngos', params.ngo.uid), {
    totalClaimed: (params.ngo.totalClaimed || 0) + 1,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `donationRequests/${requestId}`);
  }

  try {
    await sendNotification({
      recipientId: params.donation.donorId,
      senderId: params.ngo.uid,
      type: 'request_received',
      title: `NGO Request from ${params.ngo.organizationName}`,
      message: `${params.ngo.organizationName} (${params.ngo.locality}) requested "${params.donation.foodName}". ETA: ${params.pickupEta}.`,
      relatedDonationId: params.donation.donationId,
    });
  } catch {
    // Non-blocking
  }
}

export async function respondToDonationRequest(params: {
  request: DonationRequestRecord;
  donation: DonationRecord;
  decision: 'Approved' | 'Rejected';
  allRequestsForDonation: DonationRequestRecord[];
}): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'donationRequests', params.request.requestId), {
    status: params.decision,
    updatedAt: now,
  });

  if (params.decision === 'Approved') {
    batch.update(doc(db, 'donations', params.donation.donationId), {
      status: 'Accepted',
      assignedNgoId: params.request.ngoId,
      assignedNgoName: params.request.ngoName,
      updatedAt: now,
    });
    // Reject other pending requests for the same donation to prevent duplicate claims
    for (const other of params.allRequestsForDonation) {
      if (other.requestId !== params.request.requestId && other.status === 'Pending') {
        batch.update(doc(db, 'donationRequests', other.requestId), {
          status: 'Rejected',
          updatedAt: now,
        });
      }
    }
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `donationRequests/${params.request.requestId}`);
  }

  try {
    await sendNotification({
      recipientId: params.request.ngoId,
      senderId: params.donation.donorId,
      type: params.decision === 'Approved' ? 'request_approved' : 'request_rejected',
      title:
        params.decision === 'Approved'
          ? `Pickup Approved: ${params.donation.foodName}`
          : `Request Declined: ${params.donation.foodName}`,
      message:
        params.decision === 'Approved'
          ? `${params.donation.donorName} approved your pickup request in ${params.donation.locality}. View pickup contact details in your Accepted Pickups tab.`
          : `${params.donation.donorName} assigned this donation to another partner.`,
      relatedDonationId: params.donation.donationId,
    });
  } catch {
    // Non-blocking
  }
}

export async function updateDonationStatusByDonor(
  donation: DonationRecord,
  nextStatus: 'Ready for Pickup' | 'Cancelled'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'donations', donation.donationId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    if (donation.assignedNgoId) {
      await sendNotification({
        recipientId: donation.assignedNgoId,
        senderId: donation.donorId,
        type: 'pickup_update',
        title: `Donation Status: ${nextStatus}`,
        message: `${donation.donorName} marked "${donation.foodName}" as ${nextStatus}.`,
        relatedDonationId: donation.donationId,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `donations/${donation.donationId}`);
  }
}

export async function updateDonationStatusByNgo(params: {
  donation: DonationRecord;
  ngo: NgoProfile;
  nextStatus: 'Collected' | 'Distributed';
}): Promise<{ awardedPoints: number; unlockedBadgeNames: string[] }> {
  const { donation, ngo, nextStatus } = params;

  if (nextStatus === 'Collected') {
    try {
      await updateDoc(doc(db, 'donations', donation.donationId), {
        status: 'Collected',
        updatedAt: serverTimestamp(),
      });
      await sendNotification({
        recipientId: donation.donorId,
        senderId: ngo.uid,
        type: 'pickup_update',
        title: `Food Collected by ${ngo.organizationName}`,
        message: `${ngo.organizationName} has collected "${donation.foodName}" (${donation.servings} servings) for distribution.`,
        relatedDonationId: donation.donationId,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `donations/${donation.donationId}`);
    }
    return { awardedPoints: 0, unlockedBadgeNames: [] };
  }

  // Mark as Distributed + validate and award milestone points, streak, and badges
  const rewardRef = doc(db, 'rewards', donation.donorId);
  const streakRef = doc(db, 'streaks', donation.donorId);
  const publicRef = doc(db, 'publicProfiles', donation.donorId);

  const [rewardSnap, streakSnap, publicSnap] = await Promise.all([
    getDoc(rewardRef),
    getDoc(streakRef),
    getDoc(publicRef),
  ]);

  const existingReward = (rewardSnap.exists() ? rewardSnap.data() : {}) as Partial<RewardRecord>;
  const existingStreak = (streakSnap.exists() ? streakSnap.data() : {}) as Partial<StreakRecord>;
  const existingPublic = publicSnap.exists() ? publicSnap.data() : {};

  const calcRes = await fetch('/api/rewards/calculate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      previousTotalMeals: existingReward.totalVerifiedMeals || 0,
      addedMeals: donation.servings,
      awardedMilestones: existingReward.awardedMilestones || [],
      previousPoints: existingReward.points || 0,
      currentStreak: existingStreak.currentStreak || 0,
      longestStreak: existingStreak.longestStreak || 0,
      lastDonationDate: existingStreak.lastDonationDate || '',
      activeDates: existingStreak.activeDates || [],
      donationStatus: 'Distributed',
      rewardsProcessed: Boolean(donation.rewardsProcessed),
    }),
  });
  const rewardCalc = await calcRes.json();
  if (!calcRes.ok) {
    throw new Error(rewardCalc.error || 'Failed to calculate verified rewards.');
  }

  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'donations', donation.donationId), {
    status: 'Distributed',
    rewardsProcessed: true,
    updatedAt: now,
  });

  batch.update(doc(db, 'ngos', ngo.uid), {
    totalDistributed: (ngo.totalDistributed || 0) + 1,
    totalMealsDistributed: (ngo.totalMealsDistributed || 0) + donation.servings,
    updatedAt: now,
  });

  const newCompletedDonations = (existingReward.totalCompletedDonations || 0) + 1;

  batch.update(rewardRef, {
    points: rewardCalc.newPoints,
    awardedMilestones: rewardCalc.awardedMilestones,
    totalVerifiedMeals: rewardCalc.newTotalMeals,
    totalCompletedDonations: newCompletedDonations,
    updatedAt: now,
  });

  batch.update(streakRef, {
    currentStreak: rewardCalc.currentStreak,
    longestStreak: rewardCalc.longestStreak,
    lastDonationDate: rewardCalc.lastDonationDate,
    activeDates: rewardCalc.activeDates,
    updatedAt: now,
  });

  const unlockedNames: string[] = [];
  for (const b of rewardCalc.unlockedBadges as Array<{ key: BadgeKey; name: string; description: string }>) {
    unlockedNames.push(b.name);
    const badgeId = `${donation.donorId}_${b.key}`;
    const badgeSnap = await getDoc(doc(db, 'badges', badgeId));
    if (!badgeSnap.exists()) {
      batch.set(doc(db, 'badges', badgeId), {
        badgeId,
        uid: donation.donorId,
        badgeKey: b.key,
        badgeName: BADGE_DEFINITIONS[b.key].name,
        description: BADGE_DEFINITIONS[b.key].description,
        unlockedAt: now,
      });
    }
  }

  batch.update(publicRef, {
    totalDonations: (existingPublic.totalDonations || 0) + 1,
    totalMeals: rewardCalc.newTotalMeals,
    points: rewardCalc.newPoints,
    currentStreak: rewardCalc.currentStreak,
    longestStreak: rewardCalc.longestStreak,
    badges: unlockedNames.slice(0, 10),
    updatedAt: now,
  });

  const roleCollection =
    donation.donorRole === 'restaurant'
      ? 'restaurants'
      : donation.donorRole === 'event_organizer'
      ? 'eventOrganizers'
      : 'individualDonors';

  batch.update(doc(db, roleCollection, donation.donorId), {
    totalDonations: newCompletedDonations,
    totalMeals: rewardCalc.newTotalMeals,
    points: rewardCalc.newPoints,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `donations/${donation.donationId}`);
  }

  try {
    await sendNotification({
      recipientId: donation.donorId,
      senderId: ngo.uid,
      type: 'distribution_completed',
      title: `Distribution Completed! +${rewardCalc.addedPoints} Points`,
      message: `${ngo.organizationName} distributed "${donation.foodName}" (${donation.servings} meals). Your streak is now ${rewardCalc.currentStreak} day(s)!`,
      relatedDonationId: donation.donationId,
    });
  } catch {
    // Non-blocking
  }

  return {
    awardedPoints: rewardCalc.addedPoints,
    unlockedBadgeNames: unlockedNames,
  };
}

export async function fetchPickupContact(donationId: string): Promise<PickupContactRecord | null> {
  try {
    const snap = await getDoc(doc(db, 'donations', donationId, 'pickupContact', 'details'));
    return snap.exists() ? (snap.data() as PickupContactRecord) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `donations/${donationId}/pickupContact/details`);
  }
}

export async function createEventRecord(input: {
  organizerId: string;
  organizerName: string;
  eventName: string;
  eventDate: string;
  expectedGuests: number;
  locality: string;
  address: string;
  locationSource: LocationSource;
  placeId?: string;
  verifiedLat?: number;
  verifiedLng?: number;
  currentTotalEvents: number;
}): Promise<string> {
  if (!isValidVizagLocality(input.locality)) {
    throw new Error('Event location must be within Visakhapatnam, Andhra Pradesh.');
  }
  const eventId = makeId('evt');
  const now = serverTimestamp();
  const batch = writeBatch(db);

  const eventDoc: Record<string, unknown> = {
    eventId,
    organizerId: input.organizerId,
    organizerName: input.organizerName.trim().slice(0, 160),
    eventName: input.eventName.trim().slice(0, 160),
    eventDate: input.eventDate,
    expectedGuests: Math.max(1, Number(input.expectedGuests) || 50),
    locality: input.locality,
    address: input.address.trim().slice(0, 240),
    locationSource: input.locationSource,
    status: 'Upcoming',
    createdAt: now,
    updatedAt: now,
  };
  if (input.placeId) eventDoc.placeId = input.placeId.slice(0, 160);
  if (typeof input.verifiedLat === 'number') eventDoc.verifiedLat = input.verifiedLat;
  if (typeof input.verifiedLng === 'number') eventDoc.verifiedLng = input.verifiedLng;

  batch.set(doc(db, 'events', eventId), eventDoc);
  batch.update(doc(db, 'eventOrganizers', input.organizerId), {
    totalEvents: input.currentTotalEvents + 1,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `events/${eventId}`);
  }
  return eventId;
}

export async function fetchAiDonationInsights(donations: DonationRecord[]): Promise<AiInsightsResult> {
  const res = await fetch('/api/ai/donation-insights', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      donations: donations.map((d) => ({
        locality: d.locality,
        category: d.category,
        servings: d.servings,
        status: d.status,
        donorRole: d.donorRole,
        expiresAt: d.expiresAt,
      })),
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to generate AI donation insights.');
  }
  return data as AiInsightsResult;
}

// Admin operations
export async function adminLogAction(params: {
  adminId: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
}): Promise<void> {
  const logId = makeId('log');
  try {
    await setDoc(doc(db, 'adminLogs', logId), {
      logId,
      adminId: params.adminId,
      adminEmail: params.adminEmail,
      action: params.action.slice(0, 100),
      targetType: params.targetType.slice(0, 60),
      targetId: params.targetId.slice(0, 128),
      details: params.details.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `adminLogs/${logId}`);
  }
}

export async function adminUpdateNgoVerification(params: {
  adminId: string;
  adminEmail: string;
  ngoId: string;
  ngoName: string;
  status: NgoVerificationStatus;
  rejectionReason?: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const ngoPatch: Record<string, unknown> = {
    verificationStatus: params.status,
    updatedAt: now,
  };
  if (params.rejectionReason) {
    ngoPatch.rejectionReason = params.rejectionReason.slice(0, 240);
  }
  batch.update(doc(db, 'ngos', params.ngoId), ngoPatch);
  batch.update(doc(db, 'publicProfiles', params.ngoId), {
    ngoVerified: params.status === 'verified',
    accountStatus: params.status === 'suspended' ? 'suspended' : 'active',
    updatedAt: now,
  });
  batch.update(doc(db, 'users', params.ngoId), {
    accountStatus: params.status === 'suspended' ? 'suspended' : 'active',
    updatedAt: now,
  });

  try {
    await batch.commit();
    await adminLogAction({
      adminId: params.adminId,
      adminEmail: params.adminEmail,
      action: `NGO_${params.status.toUpperCase()}`,
      targetType: 'ngo',
      targetId: params.ngoId,
      details: `Set ${params.ngoName} verification status to ${params.status}.${params.rejectionReason ? ` Note: ${params.rejectionReason}` : ''}`,
    });
    await sendNotification({
      recipientId: params.ngoId,
      senderId: params.adminId,
      type: 'ngo_verified',
      title: `NGO Verification Update: ${params.status.toUpperCase()}`,
      message:
        params.status === 'verified'
          ? 'Your Visakhapatnam NGO registration is verified! You can now request and distribute surplus food.'
          : `Your NGO verification status was updated to ${params.status}.${params.rejectionReason ? ` Reason: ${params.rejectionReason}` : ''}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `ngos/${params.ngoId}`);
  }
}

export async function adminToggleAccountStatus(params: {
  adminId: string;
  adminEmail: string;
  user: UserProfile;
  nextStatus: 'active' | 'suspended';
}): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'users', params.user.uid), {
    accountStatus: params.nextStatus,
    updatedAt: now,
  });
  batch.update(doc(db, 'publicProfiles', params.user.uid), {
    accountStatus: params.nextStatus,
    updatedAt: now,
  });

  if (params.user.role === 'restaurant') {
    batch.update(doc(db, 'restaurants', params.user.uid), {
      accountStatus: params.nextStatus,
      updatedAt: now,
    });
  } else if (params.user.role === 'individual_donor') {
    batch.update(doc(db, 'individualDonors', params.user.uid), {
      accountStatus: params.nextStatus,
      updatedAt: now,
    });
  } else if (params.user.role === 'event_organizer') {
    batch.update(doc(db, 'eventOrganizers', params.user.uid), {
      accountStatus: params.nextStatus,
      updatedAt: now,
    });
  } else if (params.user.role === 'ngo') {
    batch.update(doc(db, 'ngos', params.user.uid), {
      verificationStatus: params.nextStatus === 'suspended' ? 'suspended' : 'pending',
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
    await adminLogAction({
      adminId: params.adminId,
      adminEmail: params.adminEmail,
      action: `ACCOUNT_${params.nextStatus.toUpperCase()}`,
      targetType: params.user.role,
      targetId: params.user.uid,
      details: `${params.nextStatus === 'suspended' ? 'Suspended' : 'Reactivated'} ${params.user.name} (${params.user.role}).`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${params.user.uid}`);
  }
}

export async function adminUpdateDonationStatus(params: {
  adminId: string;
  adminEmail: string;
  donation: DonationRecord;
  nextStatus: DonationStatus;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'donations', params.donation.donationId), {
      status: params.nextStatus,
      updatedAt: serverTimestamp(),
    });
    await adminLogAction({
      adminId: params.adminId,
      adminEmail: params.adminEmail,
      action: 'DONATION_STATUS_OVERRIDE',
      targetType: 'donation',
      targetId: params.donation.donationId,
      details: `Changed donation "${params.donation.foodName}" status from ${params.donation.status} to ${params.nextStatus}.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `donations/${params.donation.donationId}`);
  }
}
