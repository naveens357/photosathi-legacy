/**
 * Types and labels for the business manager (D-078), matching the
 * website's lib/business.ts and the API (backend/business). The app has
 * the everyday parts: overview, jobs, tasks, money and stock.
 */
export type JobStatus = "enquiry" | "confirmed" | "editing" | "delivered" | "completed" | "cancelled";
export type TaskStatus = "todo" | "doing" | "done";

export interface Job {
  id: number;
  source: "app" | "outside";
  title: string;
  client_name: string;
  event_dates: string[];
  status: JobStatus;
  money: { price: number | null; received: number; costs: number; profit: number | null };
}

export interface Task {
  id: number;
  job_title?: string;
  assignee_name: string | null;
  kind: "task" | "deliverable";
  title: string;
  due_date: string | null;
  status: TaskStatus;
}

export interface MyTask {
  id: number;
  studio: string;
  job_title?: string;
  kind: "task" | "deliverable";
  title: string;
  due_date: string | null;
  status: TaskStatus;
}

export interface MoneyLine {
  id: number | null;
  date: string;
  kind: "income" | "expense";
  category: string;
  amount: number;
  label: string;
  source: "manual" | "app";
}

export interface StockItem {
  id: number;
  name: string;
  unit: string;
  quantity: number;
  is_low: boolean;
}

export interface BusinessSummary {
  this_month: { income: number; expense: number; profit: number };
  year: { year: number; income: number; expense: number; profit: number };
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
  editing: "Editing",
  delivered: "Delivered",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "To do",
  doing: "In progress",
  done: "Done",
};

export const INCOME_CATEGORIES = [
  { value: "job_payment", label: "Job payment" },
  { value: "other_income", label: "Other income" },
];

export const EXPENSE_CATEGORIES = [
  { value: "travel", label: "Travel" },
  { value: "equipment", label: "Equipment" },
  { value: "rent", label: "Rent, bills" },
  { value: "freelancer", label: "Freelancer" },
  { value: "salary", label: "Salary" },
  { value: "marketing", label: "Marketing" },
  { value: "other", label: "Other" },
];

export const CATEGORY_LABEL: Record<string, string> = Object.fromEntries(
  [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES, { value: "stock", label: "Stock" }].map((c) => [c.value, c.label]),
);
