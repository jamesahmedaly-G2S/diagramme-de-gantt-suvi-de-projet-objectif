// Types partagés entre le serveur et l'interface. Les participants sont désignés par leur nom (unique).
export type Status = 'todo' | 'in_progress' | 'done';
export type Segment = [string, string];   // [début, fin] en AAAA-MM-JJ

export interface Task {
  id: string;
  title: string;
  epic: string;
  theme?: string;
  subtheme?: string;
  status: Status;
  flux?: string;
  priority?: string;
  phase?: string;
  issueNum?: string;
  special?: string;
  assignees: string[];
  deps: string[];
  segments: Segment[];
  notes: string[];
  updatedAt: number;
  updatedBy?: string;
}

export interface Report {
  id: string;
  date: string;
  title: string;
  participants: string[];
  tasks: string[];
  content: string[];
  updatedBy?: string;
}

export interface ProjectData {
  participants: { id: string; name: string; hasAccount: boolean }[];
  stages: string[];
  tasks: Task[];
  weekendsOff: boolean;
  offDays: string[];
  personOffDays: Record<string, string[]>;
  reports: Report[];
}

export interface Me { id: string; name: string; email: string; role: string; participant?: string }

export type TaskInput = Omit<Task, 'updatedAt' | 'updatedBy'>;
export type ReportInput = Omit<Report, 'updatedBy'>;

export type ActionResult = { ok: true; data: ProjectData } | { ok: false; error: string };
