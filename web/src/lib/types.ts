/**
 * TypeScript shapes of the JSON the PhotoSathi API returns.
 *
 * They mirror the Django serializers, so a mismatch shows up as a type
 * error here rather than as a blank screen.
 */

export type Role = "client" | "creator" | "admin";

export interface User {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  role: Role;
  /** "individual" or "studio" for creators (D-025); null otherwise. */
  creator_kind: CreatorKind | null;
  /** Profile picture or studio logo path (D-041); null if none. */
  avatar: string | null;
  date_joined: string;
  /** False until a password sign-up opens the emailed link (D-053). */
  email_verified: boolean;
  /** A client hiring for a business (D-070); "" for people. */
  business_name: string;
  business_type: string;
  /** False for accounts made with Google that never set a password (D-071). */
  has_password: boolean;
}

export type CreatorKind = "individual" | "studio";

export interface Category {
  id: number;
  name: string;
  slug: string;
}

export interface Choices {
  districts: Record<string, string[]>;
  languages: { value: string; label: string }[];
  rate_types: { value: RateType; label: string }[];
  /** Influencer niches and business types (D-070). */
  niches: { value: string; label: string }[];
  business_types: { value: string; label: string }[];
}

export type RateType = "hour" | "day" | "package";

export interface Package {
  id: number;
  title: string;
  description: string;
  category: string | null;
  category_name?: string | null;
  price_npr: number;
  rate_type: RateType;
  /** What happens if the client cancels (D-062). */
  cancellation_policy: CancellationPolicy;
  cancellation_text: string;
  is_active: boolean;
}

export type CancellationPolicy = "flexible" | "moderate" | "strict";

export interface Photo {
  id: number;
  album: number;
  image: string;
  thumbnail: string;
  width: number;
  height: number;
  caption: string;
  /** Where the subject is, in % from left and top (D-075). */
  focus_x: number;
  focus_y: number;
}

export interface Video {
  id: number;
  album: number;
  url: string;
  embed_url: string;
  title: string;
}

export interface Album {
  id: number;
  title: string;
  description: string;
  category: string | null;
  category_name?: string | null;
  photos: Photo[];
  videos: Video[];
  created_at: string;
}

export interface CreatorProfile {
  id: number;
  display_name: string;
  bio: string;
  district: string;
  city: string;
  specialisations: string[];
  specialisation_details: Category[];
  offers_photo: boolean;
  offers_video: boolean;
  /** Shoots and posts content for a business: content creator or influencer (D-043). */
  offers_content: boolean;
  /** Edits other people's photos or videos (D-043). */
  offers_editing: boolean;
  /** Social links ("" if none); the API checks each one points at its own site (D-043). */
  instagram_url: string;
  tiktok_url: string;
  youtube_url: string;
  /** Total followers as the creator states them; never checked, so always shown as self-reported. */
  followers: number | null;
  /** Aerial photos and video with a drone (D-072). */
  offers_drone: boolean;
  /** Average views per reel or video, self-reported (D-073). */
  avg_views: number | null;
  /** An admin checked the follower and view numbers (D-073). */
  followers_checked: boolean;
  /** The influencer confirmed their account is public (D-073). */
  account_public: boolean;
  /** What an influencer makes content about, e.g. "food" (D-070). */
  content_niches: string[];
  /** A studio's address or Google Maps link, and the map built from it (D-070). */
  map_location: string;
  map_embed_url: string | null;
  map_link: string | null;
  gear: string;
  languages: string[];
  is_verified: boolean;
  kind: CreatorKind;
  business_name: string;
  website: string;
  starting_price_npr: number | null;
  average_rating: number | null;
  review_count: number;
  cover_thumbnail: string | null;
  /** Where the card image's subject is, [x%, y%] (D-075). */
  cover_focus: [number, number];
  /** The creator's photo or studio logo (D-041). */
  avatar: string | null;
  updated_at: string;
}

export interface CreatorDetail extends CreatorProfile {
  packages: Package[];
  albums: Album[];
  /** Public team of a studio: confirmed members and people not on PhotoSathi. */
  team: PublicTeamMember[];
  /** Studios an individual creator confirmed they work with. */
  studios: { id: number; name: string; role: string }[];
  /** Average part ratings, null until someone rated that part (D-062). */
  rating_breakdown: {
    quality: number | null;
    communication: number | null;
    punctuality: number | null;
  };
}

export type TeamRole =
  | "photographer"
  | "cinematographer"
  | "editor"
  | "assistant"
  | "drone"
  | "designer"
  | "manager"
  | "other";

export interface PublicTeamMember {
  id: number;
  creator: number | null;
  display_name: string;
  role: TeamRole;
  link: string;
  on_photosathi: boolean;
}

/** A team member as the studio manages it. */
export interface TeamMember {
  id: number;
  creator: number | null;
  display_name: string;
  name: string;
  role: TeamRole;
  link: string;
  status: "invited" | "active" | "declined" | "listed";
}

/** A studio's invitation as the invited creator sees it. */
export interface Invitation {
  id: number;
  studio_id: number;
  studio_name: string;
  role: TeamRole;
  status: "invited" | "active" | "declined";
  created_at: string;
}

export interface Review {
  id: number;
  rating: number;
  /** Optional part ratings, 1-5 (D-062). */
  quality: number | null;
  communication: number | null;
  punctuality: number | null;
  comment: string;
  /** The creator's public answer ("" if none) (D-062). */
  reply: string;
  replied_at: string | null;
  client_name: string;
  package_title: string | null;
  event_date: string;
  created_at: string;
}

export type BookingStatus =
  "requested" | "countered" | "confirmed" | "declined" | "cancelled" | "delivered" | "completed";

export interface BookingAction {
  action: string;
  label: string;
}

export interface Booking {
  id: number;
  status: BookingStatus;
  client_name: string;
  creator: number;
  creator_name: string;
  package: number | null;
  package_title: string | null;
  /** The package's cancellation policy in words, if booked from a package (D-062). */
  cancellation_text: string | null;
  /** One of several answers to the client's price request (D-063). */
  is_quote: boolean;
  event_date: string;
  /** Every shoot day, sorted; event_date is the first (D-068). */
  event_dates: string[];
  event_district: string;
  event_location: string;
  details: string;
  offered_price_npr: number;
  counter_price_npr: number | null;
  counter_note: string;
  agreed_price_npr: number | null;
  delivery_link: string;
  delivery_note: string;
  created_at: string;
  confirmed_at: string | null;
  delivered_at: string | null;
  completed_at: string | null;
  my_role: "client" | "creator" | null;
  actions: BookingAction[];
  has_review: boolean;
  /** True if a studio hired this creator as a freelancer (D-025). */
  hired_by_studio: boolean;
  for_booking: number | null;
  /** The client job this crew booking is for; shown to the studio only. */
  for_booking_label: string | null;
  money: MoneyTotals;
  progress: { total: number; approved: number };
  /** Freelancers hired for this job; shown to the studio only. */
  crew: { id: number; creator_name: string; status: BookingStatus; money: MoneyTotals }[];
  /** The project this hire belongs to (D-044), if any. */
  project: number | null;
  project_title: string | null;
  /** What the person does on the project; "" when it isn't part of one. */
  project_role: ProjectRole | "";
}

/** What someone hired into a project does there (D-044). */
export type ProjectRole = "content" | "photographer" | "videographer" | "editor" | "other";

/** One person hired, or asked, to work on a project (D-044). */
export interface ProjectTeamMember {
  creator_id: number;
  user_id: number;
  name: string;
  avatar: string | null;
  project_role: ProjectRole;
  /** Status of the booking that brought them in. */
  status: BookingStatus;
  /** True once that booking is confirmed (or later): they can use the group chat. */
  hired: boolean;
  /** Shown to the project owner only, so they can open the booking. */
  booking_id: number | null;
}

/** A message in a project's group chat (D-044). */
export interface ProjectMessage {
  id: number;
  project: number;
  sender: number;
  sender_name: string;
  sender_avatar: string | null;
  body: string;
  created_at: string;
}

/**
 * A project: one brief that a client or studio hires several creators
 * into, with a group chat for the hired team (D-044).
 */
export interface Project {
  id: number;
  title: string;
  brief: string;
  shoot_date: string | null;
  district: string;
  location: string;
  budget_npr: number | null;
  status: "open" | "done" | "cancelled";
  owner: { id: number; name: string; avatar: string | null };
  /** "invited" means a pending booking request: brief and team, but no chat yet. */
  my_role: "owner" | "member" | "invited";
  team: ProjectTeamMember[];
  unread_count: number;
  last_message: ProjectMessage | null;
  created_at: string;
  updated_at: string;
}

export interface MoneyTotals {
  agreed: number | null;
  paid: number;
  confirmed: number;
  balance: number | null;
}

export type PaymentMethod = "cash" | "esewa" | "khalti" | "bank" | "other";

export interface Payment {
  id: number;
  amount_npr: number;
  method: PaymentMethod;
  paid_on: string;
  note: string;
  recorded_by_name: string;
  recorded_by_me: boolean;
  confirmed: boolean;
  confirmed_at: string | null;
}

export type DeliverableStatus = "todo" | "in_progress" | "in_review" | "changes" | "approved";

export interface Deliverable {
  id: number;
  title: string;
  due_date: string | null;
  status: DeliverableStatus;
  status_label: string;
  feedback: string;
  assigned_to: number | null;
  assigned_name: string | null;
  moves: { status: DeliverableStatus; label: string }[];
  updated_at: string;
}

export interface MoneySide {
  agreed: number;
  paid: number;
  balance: number;
  bookings: ({
    id: number;
    with: string;
    event_date: string;
    status: BookingStatus;
  } & MoneyTotals)[];
}

export interface Message {
  id: number;
  conversation: number;
  sender: number;
  body: string;
  is_read: boolean;
  created_at: string;
}

export interface Conversation {
  id: number;
  other_party: {
    id: number;
    name: string;
    role: Role;
    creator_profile_id: number | null;
    avatar: string | null;
  };
  last_message: Message | null;
  unread_count: number;
  /** Who blocked whom, if anyone (D-059); nobody can send while set. */
  blocked: "by_me" | "by_them" | null;
  updated_at: string;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/** GET /api/v1/insights/ (D-027). */
export interface Insights {
  provider: {
    booked_total: number;
    received_total: number;
    outstanding_total: number;
    average_booking: number | null;
    bookings_won: number;
    requests_total: number;
    acceptance_rate: number | null;
    pending_requests: number;
    repeat_clients: number;
    rating: { average: number | null; count: number };
    monthly: { month: string; booked: number; received: number }[];
    receivables: {
      booking: number;
      client: string;
      event_date: string;
      /** Every shoot day (D-068). */
      event_dates?: string[];
      balance: number;
      overdue: boolean;
    }[];
    jobs: {
      booking: number;
      client: string;
      event_date: string;
      /** Every shoot day (D-068). */
      event_dates?: string[];
      income: number;
      crew_cost: number;
      margin: number;
      margin_percent: number | null;
    }[];
    top_packages: { title: string; bookings: number; value: number }[];
    upcoming: {
      booking: number;
      client: string;
      event_date: string;
      /** Every shoot day (D-068). */
      event_dates?: string[];
      location: string;
    }[];
    deliverables_due: {
      id: number;
      booking: number;
      title: string;
      due_date: string;
      status: string;
      overdue: boolean;
    }[];
  } | null;
  hirer: {
    committed_total: number;
    paid_total: number;
    owed_total: number;
    payables: {
      booking: number;
      creator: string;
      event_date: string;
      /** Every shoot day (D-068). */
      event_dates?: string[];
      balance: number;
      is_crew: boolean;
    }[];
  };
  benchmarks: {
    package: string;
    category: string;
    rate_type: RateType;
    your_price: number;
    median_price: number;
    sample_size: number;
  }[];
  awaiting_confirmation: number;
}

/** One line in the notification bell (D-060). */
export interface AppNotification {
  id: number;
  text: string;
  target_type:
    "booking" | "conversation" | "project" | "invitation" | "team" | "reviews" | "followup";
  target_id: number | null;
  is_read: boolean;
  updated_at: string;
}

/** GET /api/v1/notifications/ */
export interface NotificationList {
  unread: number;
  results: AppNotification[];
}

/** One creator's answer to a price request (D-063). */
export interface QuoteAnswer {
  booking: number;
  creator: number;
  creator_name: string;
  avatar: string | null;
  status: BookingStatus;
  /** Their price (counter-offer), once sent. */
  price_npr: number | null;
  note: string;
  agreed_price_npr: number | null;
}

/** A brief sent to two or three creators at once (D-063). */
export interface Quote {
  id: number;
  event_date: string;
  event_district: string;
  event_location: string;
  details: string;
  budget_npr: number;
  created_at: string;
  answers: QuoteAnswer[];
}
