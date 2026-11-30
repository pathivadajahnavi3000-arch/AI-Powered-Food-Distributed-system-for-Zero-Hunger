export type UserRole = 'individual_donor' | 'restaurant' | 'ngo' | 'event_organizer';

export type LocationSource = 'manual_locality' | 'google_places_verified';

export type AccountStatus = 'active' | 'suspended' | 'pending';

export type NgoVerificationStatus = 'pending' | 'verified' | 'rejected' | 'suspended';

export type FoodCategory =
  | 'Cooked Meals'
  | 'Vegetarian'
  | 'Non-Vegetarian'
  | 'Bakery & Bread'
  | 'Packaged Food'
  | 'Fruits & Produce'
  | 'Desserts & Beverages';

export type DonationStatus =
  | 'Available'
  | 'Requested'
  | 'Accepted'
  | 'Ready for Pickup'
  | 'Collected'
  | 'Distributed'
  | 'Expired'
  | 'Cancelled';

export type RequestStatus = 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';

export type BadgeKey = 'first_donation' | 'hunger_fighter' | 'food_hero' | 'points_1000';

export type NotificationType =
  | 'donation_match'
  | 'request_received'
  | 'request_approved'
  | 'request_rejected'
  | 'pickup_update'
  | 'distribution_completed'
  | 'badge_unlocked'
  | 'ngo_verified';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  locality: string;
  address: string;
  city: 'Visakhapatnam';
  state: 'Andhra Pradesh';
  locationSource: LocationSource;
  placeId?: string;
  verifiedLat?: number;
  verifiedLng?: number;
  accountStatus: AccountStatus;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface PublicProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  locality: string;
  locationSource: LocationSource;
  verifiedLat?: number;
  verifiedLng?: number;
  totalDonations: number;
  totalMeals: number;
  points: number;
  currentStreak: number;
  longestStreak: number;
  badges: string[];
  ngoVerified: boolean;
  accountStatus: AccountStatus;
  updatedAt: unknown;
}

export interface RestaurantProfile {
  uid: string;
  businessName: string;
  cuisineType: string;
  fssaiNumber?: string;
  operatingHours?: string;
  locality: string;
  address: string;
  locationSource: LocationSource;
  placeId?: string;
  verifiedLat?: number;
  verifiedLng?: number;
  accountStatus: AccountStatus;
  totalDonations: number;
  totalMeals: number;
  points: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface NgoProfile {
  uid: string;
  organizationName: string;
  registrationNumber: string;
  locality: string;
  locationSource: LocationSource;
  placeId?: string;
  verifiedLat?: number;
  verifiedLng?: number;
  capacityMealsPerDay: number;
  acceptedCategories: string[];
  vehicleAvailable: boolean;
  verificationStatus: NgoVerificationStatus;
  rejectionReason?: string;
  totalClaimed: number;
  totalDistributed: number;
  totalMealsDistributed: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface NgoPrivateContact {
  uid: string;
  address: string;
  contactPhone: string;
  contactEmail: string;
  updatedAt: unknown;
}

export interface IndividualDonorProfile {
  uid: string;
  displayName: string;
  locality: string;
  preferredPickupWindow?: string;
  accountStatus: AccountStatus;
  totalDonations: number;
  totalMeals: number;
  points: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface EventOrganizerProfile {
  uid: string;
  organizationName: string;
  eventTypes?: string;
  locality: string;
  accountStatus: AccountStatus;
  totalEvents: number;
  totalDonations: number;
  totalMeals: number;
  points: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface EventRecord {
  eventId: string;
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
  status: 'Upcoming' | 'Surplus Reported' | 'Completed' | 'Cancelled';
  createdAt: unknown;
  updatedAt: unknown;
}

export interface DonationRecord {
  donationId: string;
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
  addressAreaHint?: string;
  locationSource: LocationSource;
  placeId?: string;
  verifiedLat?: number;
  verifiedLng?: number;
  description: string;
  imageUrl?: string;
  status: DonationStatus;
  assignedNgoId?: string;
  assignedNgoName?: string;
  recommendedNgoIds?: string[];
  aiMatchSummary?: string;
  rewardsProcessed: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface PickupContactRecord {
  donorId: string;
  fullAddress: string;
  contactName: string;
  contactPhone: string;
  pickupNotes?: string;
  updatedAt: unknown;
}

export interface DonationRequestRecord {
  requestId: string;
  donationId: string;
  donorId: string;
  ngoId: string;
  ngoName: string;
  ngoLocality: string;
  status: RequestStatus;
  pickupEta: string;
  notes?: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface RewardRecord {
  uid: string;
  role: 'individual_donor' | 'restaurant' | 'event_organizer';
  displayName: string;
  points: number;
  awardedMilestones: string[];
  totalVerifiedMeals: number;
  totalCompletedDonations: number;
  updatedAt: unknown;
}

export interface BadgeRecord {
  badgeId: string;
  uid: string;
  badgeKey: BadgeKey;
  badgeName: string;
  description: string;
  unlockedAt: unknown;
}

export interface StreakRecord {
  uid: string;
  currentStreak: number;
  longestStreak: number;
  lastDonationDate: string;
  activeDates: string[];
  updatedAt: unknown;
}

export interface NotificationRecord {
  notificationId: string;
  recipientId: string;
  senderId: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedDonationId?: string;
  read: boolean;
  createdAt: unknown;
}

export interface AdminLogRecord {
  logId: string;
  adminId: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: unknown;
}

export interface AiNgoRecommendation {
  ngoId: string;
  organizationName: string;
  locality: string;
  matchScore: number;
  distanceLabel: string;
  reason: string;
  urgencyLevel: 'Critical' | 'High' | 'Standard';
}

export interface AiMatchResult {
  recommendations: AiNgoRecommendation[];
  summary: string;
  safetyReminder: string;
}

export interface AiInsightsResult {
  headline: string;
  topLocalities: string[];
  peakPatterns: string;
  recommendations: string[];
  safetyComplianceNote: string;
}

export const FOOD_CATEGORIES: FoodCategory[] = [
  'Cooked Meals',
  'Vegetarian',
  'Non-Vegetarian',
  'Bakery & Bread',
  'Packaged Food',
  'Fruits & Produce',
  'Desserts & Beverages',
];

export const ROLE_LABELS: Record<UserRole, string> = {
  individual_donor: 'Individual Donor',
  restaurant: 'Restaurant',
  ngo: 'NGO',
  event_organizer: 'Event Organizer',
};

export const BADGE_DEFINITIONS: Record<BadgeKey, { name: string; description: string; criterion: string }> = {
  first_donation: {
    name: 'First Donation',
    description: 'Completed your first verified food rescue in Visakhapatnam.',
    criterion: '1+ completed donation',
  },
  hunger_fighter: {
    name: 'Hunger Fighter',
    description: 'Reached 20+ verified meals distributed to local communities.',
    criterion: '20+ verified meals',
  },
  food_hero: {
    name: 'Food Hero',
    description: 'Reached 50+ verified meals distributed across Visakhapatnam.',
    criterion: '50+ verified meals',
  },
  points_1000: {
    name: '1000+ Badge',
    description: 'Accumulated 1,000+ AI powered Food Distributed system for Zero Hunger impact points from verified rescues.',
    criterion: '1,000+ reward points',
  },
};
