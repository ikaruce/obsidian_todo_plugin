export type TodoStatus = 'Todo' | 'In Progress' | 'Done';
export type TodoPriority = 'High' | 'Medium' | 'Low';

export interface TodoItem {
  itemId: string;           // ProjectV2Item node ID (삭제/필드 수정용)
  draftIssueId: string;     // DraftIssue node ID (제목 수정용)
  title: string;
  status: TodoStatus;
  priority: TodoPriority | null;
  dueDate: string | null;       // YYYY-MM-DD
  completedAt: string | null;   // YYYY-MM-DD (Done 설정 시 자동 기록)
}

export interface FieldMeta {
  projectId: string;
  statusFieldId: string;
  statusOptions: Record<TodoStatus, string>; // option name → option id
  priorityFieldId: string;
  priorityOptions: Record<TodoPriority, string>;
  dueDateFieldId: string;
  completedAtFieldId: string;
}

export interface PluginSettings {
  // GitHub 설정
  token: string;
  owner: string;
  projectNumber: number;
  ownerType: 'user' | 'organization';
  apiBaseUrl: string;  // GitHub Enterprise: https://<hostname>/api/graphql
  // 아카이브 설정
  archiveFolder: string;
  autoArchive: boolean;
  archiveDaysThreshold: number;   // 기본 30
  deleteAfterDays: number;        // 기본 365
  // Daily Note 설정
  dailyNoteEnabled: boolean;
  dailyNoteDateFormat: string;    // 기본 "YYYY-MM-DD"
  dailyNoteFolder: string;        // 기본 "" (루트)
  dailyNoteSectionHeader: string; // 기본 "## GitHub TODOs"
  // 패널 설정
  syncIntervalMinutes: number;    // 자동 동기화 주기 (0 = 비활성화)
  // 캐시 (내부용)
  projectId?: string;
  fieldMeta?: FieldMeta;
}

export const DEFAULT_SETTINGS: PluginSettings = {
  token: '',
  owner: '',
  projectNumber: 1,
  ownerType: 'user',
  apiBaseUrl: 'https://api.github.com/graphql',
  archiveFolder: 'Todo Archive',
  autoArchive: false,
  archiveDaysThreshold: 30,
  deleteAfterDays: 365,
  dailyNoteEnabled: false,
  dailyNoteDateFormat: 'YYYY-MM-DD',
  dailyNoteFolder: '',
  dailyNoteSectionHeader: '## GitHub TODOs',
  syncIntervalMinutes: 5,
};
