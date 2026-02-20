import { App, TFile, normalizePath } from 'obsidian';
import { updateStatus } from './todos';
import type { FieldMeta, PluginSettings, TodoItem, TodoStatus } from './types';

// ─── 날짜 형식 유틸 ──────────────────────────────────────────
function formatDate(date: Date, format: string): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return format
    .replace('YYYY', String(y))
    .replace('MM', m)
    .replace('DD', d);
}

function todayStr(): string {
  return new Date().toISOString().split('T')[0];
}

// ─── 오늘 Daily Note 파일 찾기 ──────────────────────────────
export function findTodayDailyNote(app: App, settings: PluginSettings): TFile | null {
  const dateStr = formatDate(new Date(), settings.dailyNoteDateFormat);
  const folder = settings.dailyNoteFolder
    ? normalizePath(settings.dailyNoteFolder) + '/'
    : '';
  const path = normalizePath(`${folder}${dateStr}.md`);
  const file = app.vault.getAbstractFileByPath(path);
  return file instanceof TFile ? file : null;
}

// ─── TODO → Daily Note 삽입 텍스트 생성 ─────────────────────
function buildSectionContent(items: TodoItem[], dateStr: string): string {
  const todosForToday = items.filter(item => {
    if (item.status === 'Done') return false;
    if (item.status === 'In Progress') return true;
    // Due today or overdue
    if (item.dueDate && item.dueDate <= dateStr) return true;
    return false;
  });

  if (todosForToday.length === 0) {
    return `%% gh-todo-section:${dateStr} ids: %%\n\n*오늘 할 일 없음*\n\n%% gh-todo-end %%`;
  }

  const ids = todosForToday.map(item => item.itemId).join(',');

  const lines = todosForToday.map(item => {
    const isOverdue = item.dueDate && item.dueDate < dateStr;
    const overdueFlag = isOverdue ? ' ⚠️' : '';
    return `- [ ] ${item.title}${overdueFlag}`;
  });

  return `%% gh-todo-section:${dateStr} ids:${ids} %%\n\n${lines.join('\n')}\n\n%% gh-todo-end %%`;
}

// ─── Daily Note에 섹션 삽입/업데이트 ───────────────────────
export async function injectTodosIntoDailyNote(
  app: App,
  settings: PluginSettings,
  items: TodoItem[],
): Promise<void> {
  const file = findTodayDailyNote(app, settings);
  if (!file) return;

  const date = todayStr();
  const sectionContent = buildSectionContent(items, date);
  const header = settings.dailyNoteSectionHeader;
  const fullSection = `${header}\n${sectionContent}`;

  const content = await app.vault.read(file);

  // 기존 섹션 교체 or 맨 끝에 추가
  const sectionRegex = new RegExp(
    `${escapeRegex(header)}\\n%% gh-todo-section:[\\d-]+ ids:[^ ]* %%.*?%% gh-todo-end %%`,
    's'
  );

  let newContent: string;
  if (sectionRegex.test(content)) {
    newContent = content.replace(sectionRegex, fullSection);
  } else {
    newContent = content.trimEnd() + '\n\n' + fullSection + '\n';
  }

  await app.vault.modify(file, newContent);
}

// ─── 체크박스 상태 파싱 ──────────────────────────────────────
interface CheckboxState {
  itemId: string;
  checked: boolean;
}

function parseCheckboxStates(content: string): CheckboxState[] {
  const sectionMatch = content.match(
    /%% gh-todo-section:[\d-]+ ids:([^ ]*) %%(.*?)%% gh-todo-end %%/s
  );
  if (!sectionMatch) return [];

  const ids = sectionMatch[1] ? sectionMatch[1].split(',').filter(Boolean) : [];
  const sectionContent = sectionMatch[2];

  const states: CheckboxState[] = [];
  const lineRegex = /^- \[([ x])\] /gm;
  let match: RegExpExecArray | null;
  let index = 0;

  while ((match = lineRegex.exec(sectionContent)) !== null) {
    if (index < ids.length) {
      states.push({
        checked: match[1] === 'x',
        itemId: ids[index],
      });
    }
    index++;
  }

  return states;
}

// ─── 체크박스 변경 감지 및 GitHub 동기화 ────────────────────
export class DailyNoteWatcher {
  private app: App;
  private settings: PluginSettings;
  private fieldMeta: FieldMeta;
  private prevStates = new Map<string, boolean>(); // itemId → was checked
  private isSyncing = false; // 무한루프 방지

  constructor(app: App, settings: PluginSettings, fieldMeta: FieldMeta) {
    this.app = app;
    this.settings = settings;
    this.fieldMeta = fieldMeta;
  }

  updateFieldMeta(fieldMeta: FieldMeta): void {
    this.fieldMeta = fieldMeta;
  }

  async onFileModified(file: TFile, items: TodoItem[]): Promise<void> {
    if (this.isSyncing) return;
    if (!this.settings.dailyNoteEnabled) return;

    const dailyFile = findTodayDailyNote(this.app, this.settings);
    if (!dailyFile || dailyFile.path !== file.path) return;

    const content = await this.app.vault.read(file);
    const currentStates = parseCheckboxStates(content);

    for (const { itemId, checked } of currentStates) {
      const prev = this.prevStates.get(itemId);
      if (prev === undefined) {
        // 초기 상태 기록
        this.prevStates.set(itemId, checked);
        continue;
      }

      if (prev === checked) continue;

      // 상태 변경 감지
      this.prevStates.set(itemId, checked);
      const item = items.find(i => i.itemId === itemId);
      if (!item) continue;

      const newStatus: TodoStatus = checked ? 'Done' : 'In Progress';

      this.isSyncing = true;
      try {
        await updateStatus(this.settings.token, this.fieldMeta, item, newStatus, this.settings.apiBaseUrl);
        item.status = newStatus;
        if (newStatus === 'Done') {
          item.completedAt = todayStr();
        } else {
          item.completedAt = null;
        }
      } catch {
        // 동기화 실패 시 이전 상태 복원
        this.prevStates.set(itemId, prev);
      } finally {
        this.isSyncing = false;
      }
    }
  }

  initStates(content: string): void {
    const states = parseCheckboxStates(content);
    this.prevStates.clear();
    for (const { itemId, checked } of states) {
      this.prevStates.set(itemId, checked);
    }
  }
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
