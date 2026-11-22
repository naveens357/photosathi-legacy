/**
 * Types and labels for the business manager (D-078), in the same words as
 * the API (backend/business). The API adds up every figure; pages only
 * show them.
 */
import type { TeamRole } from "./types";

export type JobStatus =
  "enquiry" | "confirmed" | "editing" | "delivered" | "completed" | "cancelled";
export type TaskStatus = "todo" | "doing" | "done";
export type MoneyKind = "income" | "expense";
export type PayType = "salary" | "per_job";
export type StockReason = "purchase" | "used" | "adjust";

export interface JobMoney {
  price: number | null;
  received: number;
  balance: number | null;
  crew: number;
  stock: number;
  other: number;
  costs: number;
  profit: number | null;
}

export interface Job {
  id: number;
  source: "app" | "outside";
  booking: number | null;
  title: string;
  client_name: string;
  client_phone: string;
  category: string | null;
  category_name?: string;
  event_dates: string[];
  district: string;
  location: string;
  price_npr: number | null;
  status: JobStatus;
  notes: string;
  money: JobMoney;
  created_at: string;
}

export interface Assignment {
  id: number;
  job: number;
  member: number;
  member_name: string;
  role: TeamRole;
  fee_npr: number;
}

export interface Task {
  id: number;
  job: number | null;
  job_title?: string;
  client?: number | null;
  client_name?: string;
  assignee: number | null;
  assignee_name: string | null;
  kind: "task" | "deliverable" | "follow_up";
  title: string;
  details: string;
  due_date: string | null;
  status: TaskStatus;
  done_at: string | null;
}

export interface MyTask {
  id: number;
  studio: string;
  job_title?: string;
  job_dates?: string[];
  kind: "task" | "deliverable" | "follow_up";
  title: string;
  details: string;
  due_date: string | null;
  status: TaskStatus;
}

export interface MoneyLine {
  id: number | null;
  date: string;
  kind: MoneyKind;
  category: string;
  amount: number;
  label: string;
  source: "manual" | "app";
}

export interface Transaction {
  id: number;
  kind: MoneyKind;
  category: string;
  amount_npr: number;
  date: string;
  job: number | null;
  job_title?: string;
  member: number | null;
  member_name: string | null;
  note: string;
}

export interface StockItem {
  id: number;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  low_at: number;
  unit_cost_npr: number;
  is_low: boolean;
}

export interface StockMovement {
  id: number;
  change: number;
  reason: StockReason;
  job: number | null;
  job_title?: string;
  unit_cost_npr: number;
  note: string;
  date: string;
}

export interface JobDetail extends Job {
  assignments: Assignment[];
  tasks: Task[];
  stock_used: StockMovement[];
  transactions: Transaction[];
}

export interface StaffRow {
  member_id: number;
  name: string;
  role: TeamRole;
  on_photosathi: boolean;
  pay_type: PayType;
  monthly_salary_npr: number | null;
  default_fee_npr: number | null;
  phone: string;
  jobs: number;
  fees_agreed: number;
  salary_paid: number;
  fees_paid: number;
  paid_total: number;
  owed: number;
}

export interface StaffReport {
  year: number;
  members: StaffRow[];
  totals: { salary_paid: number; freelancer_paid: number; owed: number };
}

export interface BusinessSummary {
  this_month: { month: string; income: number; expense: number; profit: number };
  year: { year: number; income: number; expense: number; profit: number };
  months: { month: string; income: number; expense: number; profit: number }[];
  expense_by_category: { category: string; label: string; amount: number }[];
  active_jobs: number;
  upcoming_jobs: { id: number; title: string; date: string }[];
  tasks_open: number;
  tasks_overdue: number;
  low_stock: { id: number; name: string; quantity: number; unit: string }[];
  staff_owed: number;
}

export const JOB_STATUS_LABEL: Record<JobStatus, string> = {
  enquiry: "Enquiry",
  confirmed: "Confirmed",
  editing: "Shot, now editing",
  delivered: "Delivered",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "To do",
  doing: "In progress",
  done: "Done",
};

export const INCOME_CATEGORIES: Record<string, string> = {
  job_payment: "Payment for a job",
  other_income: "Other income",
};

export const EXPENSE_CATEGORIES: Record<string, string> = {
  salary: "Staff salary",
  freelancer: "Freelancer fee",
  stock: "Stock (albums, frames…)",
  equipment: "Equipment and repairs",
  rent: "Rent and bills",
  travel: "Travel and food",
  marketing: "Marketing",
  other: "Other expense",
};

export const CATEGORY_LABEL: Record<string, string> = {
  ...INCOME_CATEGORIES,
  ...EXPENSE_CATEGORIES,
};

export const STOCK_CATEGORY_LABEL: Record<string, string> = {
  album: "Albums",
  frame: "Frames",
  print: "Print paper",
  storage: "Pen drives and cards",
  packaging: "Boxes and packaging",
  other: "Other",
};

export const STOCK_REASON_LABEL: Record<StockReason, string> = {
  purchase: "Bought",
  used: "Used on a job",
  adjust: "Correction",
};

export const PAY_TYPE_LABEL: Record<PayType, string> = {
  salary: "Permanent (monthly salary)",
  per_job: "Freelancer (paid per job)",
};

/** "2026-11" as "Nov 2026". */
export function monthLabel(key: string): string {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("en-GB", {
    month: "short",
    year: "numeric",
  });
}

/* ---------- CRM (D-079) ---------- */

export interface ClientStats {
  jobs: number;
  total_spend: number;
  received: number;
  first_shoot: string | null;
  last_shoot: string | null;
  repeat: boolean;
}

export interface Client {
  id: number;
  name: string;
  phone: string;
  email: string;
  notes: string;
  tags: string[];
  on_photosathi: boolean;
  stats: ClientStats;
}

export interface DocumentLine {
  description: string;
  quantity: number;
  unit_price_npr: number;
}

export type DocumentKind = "quote" | "invoice";
export type DocumentStatus = "draft" | "sent" | "accepted" | "declined" | "paid" | "cancelled";

export interface BusinessDocument {
  id: number;
  kind: DocumentKind;
  number: string;
  client: number | null;
  client_name?: string;
  job: number | null;
  job_title?: string;
  title: string;
  issue_date: string;
  due_date: string | null;
  items: DocumentLine[];
  discount_npr: number;
  subtotal: number;
  total: number;
  notes: string;
  status: DocumentStatus;
}

export interface ClientDetail extends Client {
  jobs: Job[];
  tasks: Task[];
  documents: BusinessDocument[];
}

export interface FollowUpSettings {
  review_requests: boolean;
  anniversaries: boolean;
  checkins: boolean;
}

export const DOCUMENT_STATUS_LABEL: Record<DocumentStatus, string> = {
  draft: "Draft",
  sent: "Sent",
  accepted: "Accepted",
  declined: "Declined",
  paid: "Paid",
  cancelled: "Cancelled",
};
