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
  date_joined: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
}

export interface Choices {
  districts: Record<string, string[]>;
  languages: { value: string; label: string }[];
  rate_types: { value: RateType; label: string }[];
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
  is_active: boolean;
}

export interface Photo {
  id: number;
  album: number;
  image: string;
  thumbnail: string;
  width: number;
  height: number;
  caption: string;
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
  gear: string;
  languages: string[];
  is_verified: boolean;
  starting_price_npr: number | null;
  average_rating: number | null;
  review_count: number;
  cover_thumbnail: string | null;
  updated_at: string;
}

export interface CreatorDetail extends CreatorProfile {
  packages: Package[];
  albums: Album[];
}

export interface Review {
  id: number;
  rating: number;
  comment: string;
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
  event_date: string;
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
  };
  last_message: Message | null;
  unread_count: number;
  updated_at: string;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}
