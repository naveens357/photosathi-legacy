/**
 * PhotoSathi Helper: a rule-based assistant in the chat dock (D-036).
 *
 * It is not an AI model (Guardrail 4: no paid services). It matches the
 * visitor's words against a fixed list of topics and answers with short,
 * accurate text and links to the right page. "Find me a ..." messages are
 * read by the API's smart search (D-077), the same as the search box, and
 * run as a real search, so every creator it names exists.
 *
 * The answers describe rules that the Django API enforces (D-001); the
 * helper never decides anything itself. It also knows about content
 * creators, influencers and editors (D-043) and projects with a group
 * chat (D-044).
 */
import { api } from "./api";
import { describeFilters, smartSearch } from "./assistant";
import { formatNPR } from "./format";
import type { Category, CreatorProfile, Paginated } from "./types";

export interface HelperLink {
  label: string;
  href: string;
}

export interface HelperReply {
  text: string;
  links?: HelperLink[];
}

/** Suggested first questions, shown as tappable chips. */
export const STARTERS = [
  "Find a wedding photographer in Kathmandu under 60000",
  "How does booking work?",
  "How do payments work?",
  "How do I compare creators?",
  "Find an influencer for my café",
  "I'm a photographer. How do I join?",
];

export const GREETING: HelperReply = {
  text: "Hi! I'm the PhotoSathi Helper. I can find creators for you or explain how booking, payments, reviews and studios work. What do you need?",
};

interface Topic {
  words: RegExp;
  reply: HelperReply;
}

// Order matters: the first topic whose words match wins. Words match the
// start of a word, so "payments" and "bookings" count too.
const TOPICS: Topic[] = [
  {
    words: /\b(hi|hello|hey|namaste|namaskar)\b/,
    reply: GREETING,
  },
  // Content creators, editors and projects (D-043, D-044) come before
  // the booking and studio topics, whose words ("hire", "team") they share.
  {
    words: /\b(influencer|content creator|reels?|social media|tiktok|instagram)/,
    reply: {
      text: "Content creators and influencers shoot and post content for your business, such as reels and social media posts. Their profiles show their Instagram, TikTok or YouTube pages and a follower count the creator typed in themselves (self-reported, not checked by PhotoSathi).",
      links: [{ label: "Find content creators", href: "/creators?service=content" }],
    },
  },
  {
    words: /\b(editor|editing|retouch|colou?r grad)/,
    reply: {
      text: "Editors retouch photos and cut videos. You can book one on their own or hire one into a project next to your photographer.",
      links: [{ label: "Find editors", href: "/creators?service=editing" }],
    },
  },
  {
    words: /\b(projects?|group chat|team chat|hire (a|my|the) team)\b/,
    reply: {
      text: "A project is one brief that several people are hired into, for example a photographer, a content creator and an editor for a product launch. Clients and studios start a project, then send each person a normal booking request linked to it. Everyone hired joins the project's group chat once their booking is confirmed.",
      links: [{ label: "My projects", href: "/projects" }],
    },
  },
  {
    words: /\bcompar/,
    reply: {
      text: "Press Compare on any two creator cards or profiles. A bar appears at the bottom of the screen; press Compare now to see their prices, ratings, services, packages and portfolios side by side.",
      links: [{ label: "Find creators", href: "/creators" }],
    },
  },
  {
    words: /\b(pay|paid|deposit|advance|esewa|khalti|money)/,
    reply: {
      text: "No money moves through PhotoSathi. You pay the creator directly (cash, bank transfer, eSewa or Khalti). Either side records each payment on the booking and the other side confirms it, so both of you can see what's been paid and what's still owed.",
      links: [{ label: "My bookings", href: "/bookings" }],
    },
  },
  {
    words: /\b(deliver|file|drive|dropbox|onedrive|edited|album link)/,
    reply: {
      text: "Finished work arrives as a Google Drive, Dropbox or OneDrive link on the booking. The booking also has a deliverables checklist with progress, so you can review each item and ask for changes.",
      links: [{ label: "My bookings", href: "/bookings" }],
    },
  },
  {
    words: /\b(review|rating|rated|star|trust|fake|verif)/,
    reply: {
      text: 'Only a client with a completed booking can leave a review, and every review needs a written reason for its stars. "Verified" means a PhotoSathi admin checked the creator\'s identity and portfolio.',
      links: [{ label: "Top-rated creators", href: "/creators?ordering=rating" }],
    },
  },
  {
    words: /\b(cancel|decline|counter|change the date|reschedul)/,
    reply: {
      text: "After you send a request, the creator can accept, decline or suggest a different price. You can cancel a request before it's confirmed. To change details later, message the creator from the booking.",
      links: [{ label: "My bookings", href: "/bookings" }],
    },
  },
  {
    words: /\b(book|hire|hiring|request|reserv)/,
    reply: {
      text: "1. Open a creator's profile and pick a package. 2. Send a booking request with the date and place. 3. The creator accepts, declines or suggests a price. 4. Once confirmed, track payments and deliverables on the booking. 5. After the work is delivered, mark it complete and leave a review.",
      links: [
        { label: "Find creators", href: "/creators" },
        { label: "How it works", href: "/#how-it-works" },
      ],
    },
  },
  {
    words: /\b(studio|team|freelancer|crew)/,
    reply: {
      text: "Studios have their own profile with their team. They can invite PhotoSathi creators to join or list people with a link, and hire freelancers for big jobs through the normal booking flow. Clients review studios like any creator.",
      links: [
        { label: "Browse studios", href: "/creators?kind=studio" },
        { label: "Register a studio", href: "/register?role=studio" },
      ],
    },
  },
  {
    words:
      /\b(join|sign ?up|register|list my work|become a|i'?m a (photographer|cinematographer|videographer))\b/,
    reply: {
      text: "Create a creator account, then add your profile, shoot types, packages in NPR and portfolio photos or videos from My studio. Clients can then find you in search, message you and send booking requests.",
      links: [
        { label: "List your work", href: "/register?role=creator" },
        { label: "Register a studio", href: "/register?role=studio" },
      ],
    },
  },
  {
    words: /\b(insight|earning|income|profit|report|csv)/,
    reply: {
      text: "Insights shows creators and studios what they've booked versus received, money owed in and out, job margins after crew costs and a price check, with a CSV export.",
      links: [{ label: "Open insights", href: "/insights" }],
    },
  },
  {
    words: /\b(messag|chat|contact|talk)/,
    reply: {
      text: "Open a creator's profile and press Message. Your conversations appear in this chat box and on the Messages page.",
      links: [{ label: "Messages", href: "/messages" }],
    },
  },
  {
    words: /\b(login|log in|password|account|forgot)/,
    reply: {
      text: "Log in with your email and password or with Google. Forgot your password? We'll email you a link to choose a new one.",
      links: [
        { label: "Log in", href: "/login" },
        { label: "Forgot password", href: "/forgot-password" },
      ],
    },
  },
];

let categoryCache: Promise<Category[]> | null = null;

/** Shoot types, to name a category slug in replies. */
function categories(): Promise<Category[]> {
  categoryCache ??= api<Category[]>("/api/v1/categories/").catch(() => {
    categoryCache = null;
    return [];
  });
  return categoryCache;
}

// Filters that on their own show the message is a search ("wedding in
// Pokhara"); a service alone ("I'm a photographer") needs a search verb,
// so questions about joining reach the topics below.
const STRONG_FILTERS = ["category", "district", "niche", "min_price", "max_price", "available_on"];
const LOOKING = /\b(find|need|looking|want|search|show|recommend|suggest|hire)\b/;

/**
 * Read a "find me ..." message into search filters, or null when it isn't
 * a search. The reading is done by the API's smart search (D-077), the
 * same one as the search box, so the Helper understands districts, towns,
 * BS dates, lakh amounts and Nepali script exactly as search does.
 */
async function readSearch(text: string): Promise<Record<string, string> | null> {
  try {
    const result = await smartSearch(text);
    const strong = STRONG_FILTERS.some((key) => key in result.filters);
    if (result.understood && (strong || LOOKING.test(text))) return result.filters;
  } catch {
    // The API is unreachable: fall through to a plain search link below.
  }
  return /\b(find|search|show|recommend|suggest)\b/.test(text) ? {} : null;
}

/** Search creators with those filters and describe the best matches. */
async function searchReply(filters: Record<string, string>): Promise<HelperReply> {
  const params = new URLSearchParams({ ordering: "rating", ...filters });
  const searchHref = `/creators?${params.toString()}`;
  const all = await categories();
  const labels = describeFilters(filters, (slug) => all.find((c) => c.slug === slug)?.name);
  const matching = labels.length ? ` matching ${labels.join(" · ")}` : "";

  try {
    const page = await api<Paginated<CreatorProfile>>(`/api/v1/creators/?${params.toString()}`);
    if (page.count === 0) {
      return {
        text: `I couldn't find creators${matching} yet. Try a nearby district, other days or a higher budget.`,
        links: [{ label: "Search all creators", href: "/creators" }],
      };
    }
    const top = page.results.slice(0, 3);
    return {
      text: `I found ${page.count} creator${page.count === 1 ? "" : "s"}${matching}.${
        page.count > 1 ? " Top rated:" : ""
      }`,
      links: [
        ...top.map((creator) => ({
          label: `${creator.display_name}${
            creator.starting_price_npr ? ` · from ${formatNPR(creator.starting_price_npr)}` : ""
          }`,
          href: `/creators/${creator.id}`,
        })),
        ...(page.count > top.length ? [{ label: `See all ${page.count}`, href: searchHref }] : []),
      ],
    };
  } catch {
    return {
      text: "I couldn't reach the creator search just now. You can search directly instead.",
      links: [{ label: "Find creators", href: searchHref }],
    };
  }
}

/** The helper's answer to one message. */
export async function helperReply(message: string): Promise<HelperReply> {
  const text = message.toLowerCase().trim();
  if (!text) return GREETING;

  const filters = await readSearch(text);
  if (filters) return searchReply(filters);

  const topic = TOPICS.find((t) => t.words.test(text));
  if (topic) return topic.reply;

  return {
    text: 'Sorry, I didn\'t catch that. I can find creators (for example "wedding photographer in Kathmandu under 80000") or explain booking, payments, reviews, studios, projects and comparing.',
    links: [
      { label: "Find creators", href: "/creators" },
      { label: "How it works", href: "/#how-it-works" },
    ],
  };
}
