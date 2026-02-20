import { ItemView, WorkspaceLeaf, Notice } from 'obsidian';
import type GitHubTodoPlugin from './main';
import { listTodos, updateStatus, deleteTodo } from './todos';
import { EditModal } from './EditModal';
import type { TodoItem, TodoPriority, TodoStatus } from './types';

export const TODO_VIEW_TYPE = 'github-todo-view';

const STATUS_CYCLE: TodoStatus[] = ['Todo', 'In Progress', 'Done'];
const STATUS_EMOJI: Record<TodoStatus, string> = {
  'Todo': '○',
  'In Progress': '◐',
  'Done': '●',
};
const PRIORITY_EMOJI: Record<string, string> = {
  'High': '🔴',
  'Medium': '🟡',
  'Low': '🔵',
};

export class TodoView extends ItemView {
  plugin: GitHubTodoPlugin;
  private items: TodoItem[] = [];
  private filterStatus: TodoStatus | '' = '';
  private filterPriority: TodoPriority | '' = '';
  private filterOverdue = false;
  private loading = false;
  private syncTimer: number | null = null;

  constructor(leaf: WorkspaceLeaf, plugin: GitHubTodoPlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string { return TODO_VIEW_TYPE; }
  getDisplayText(): string { return 'GitHub TODO'; }
  getIcon(): string { return 'check-square'; }

  async onOpen(): Promise<void> {
    await this.render();
    await this.loadItems();
    this.startSyncTimer();
  }

  async onClose(): Promise<void> {
    this.stopSyncTimer();
    this.contentEl.empty();
  }

  private startSyncTimer(): void {
    this.stopSyncTimer();
    const minutes = this.plugin.settings.syncIntervalMinutes;
    if (minutes <= 0) return;
    this.syncTimer = window.setInterval(() => this.loadItems(), minutes * 60 * 1000);
  }

  private stopSyncTimer(): void {
    if (this.syncTimer !== null) {
      window.clearInterval(this.syncTimer);
      this.syncTimer = null;
    }
  }

  // 설정 변경 시 타이머 재시작
  restartSyncTimer(): void {
    this.startSyncTimer();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('gh-todo-view');

    // ─── 헤더 ────────────────────────────────────────────────
    const header = contentEl.createDiv({ cls: 'gh-todo-header' });
    header.createEl('span', { text: 'GitHub TODO', cls: 'gh-todo-title' });

    const headerBtns = header.createDiv({ cls: 'gh-todo-header-btns' });

    const addBtn = headerBtns.createEl('button', { cls: 'gh-todo-btn', attr: { 'aria-label': 'New TODO' } });
    addBtn.innerHTML = '+';
    addBtn.addEventListener('click', () => this.openCreateModal());

    const refreshBtn = headerBtns.createEl('button', { cls: 'gh-todo-btn', attr: { 'aria-label': 'Refresh' } });
    refreshBtn.innerHTML = '↻';
    refreshBtn.addEventListener('click', () => this.loadItems());

    // ─── 필터바 ──────────────────────────────────────────────
    const filterBar = contentEl.createDiv({ cls: 'gh-todo-filters' });

    const statusSelect = filterBar.createEl('select', { cls: 'gh-todo-select' });
    [['', 'All Status'], ['Todo', 'Todo'], ['In Progress', 'In Progress'], ['Done', 'Done']]
      .forEach(([val, label]) => {
        const opt = statusSelect.createEl('option', { value: val, text: label });
        if (val === this.filterStatus) opt.selected = true;
      });
    statusSelect.addEventListener('change', () => {
      this.filterStatus = statusSelect.value as TodoStatus | '';
      this.renderList();
    });

    const prioritySelect = filterBar.createEl('select', { cls: 'gh-todo-select' });
    [['', 'All Priority'], ['High', 'High'], ['Medium', 'Medium'], ['Low', 'Low']]
      .forEach(([val, label]) => {
        const opt = prioritySelect.createEl('option', { value: val, text: label });
        if (val === this.filterPriority) opt.selected = true;
      });
    prioritySelect.addEventListener('change', () => {
      this.filterPriority = prioritySelect.value as TodoPriority | '';
      this.renderList();
    });

    const overdueLabel = filterBar.createEl('label', { cls: 'gh-todo-overdue-label' });
    const overdueCheck = overdueLabel.createEl('input', { type: 'checkbox' });
    overdueCheck.checked = this.filterOverdue;
    overdueLabel.createSpan({ text: '⏰ Overdue' });
    overdueCheck.addEventListener('change', () => {
      this.filterOverdue = overdueCheck.checked;
      this.renderList();
    });

    // ─── 목록 컨테이너 ───────────────────────────────────────
    contentEl.createDiv({ cls: 'gh-todo-list', attr: { id: 'gh-todo-list' } });
  }

  async loadItems(): Promise<void> {
    if (this.loading) return;
    this.loading = true;

    const listEl = this.contentEl.querySelector('#gh-todo-list') as HTMLElement;
    if (listEl) {
      listEl.empty();
      listEl.createDiv({ text: 'Loading...', cls: 'gh-todo-loading' });
    }

    try {
      const { settings } = this.plugin;
      if (!settings.token || !settings.fieldMeta) {
        if (listEl) {
          listEl.empty();
          listEl.createDiv({
            text: 'Please configure GitHub settings first.',
            cls: 'gh-todo-empty',
          });
        }
        return;
      }

      this.items = await listTodos(settings.token, settings.fieldMeta, settings.apiBaseUrl);
      this.plugin.items = this.items;  // Daily Note 동기화에도 반영
      this.renderList();
    } catch (e) {
      if (listEl) {
        listEl.empty();
        listEl.createDiv({ text: `Error: ${e.message}`, cls: 'gh-todo-error' });
      }
      new Notice(`GitHub TODO: ${e.message}`);
    } finally {
      this.loading = false;
    }
  }

  private renderList(): void {
    const listEl = this.contentEl.querySelector('#gh-todo-list') as HTMLElement;
    if (!listEl) return;

    listEl.empty();

    const todayStr = new Date().toISOString().split('T')[0];
    const filtered = this.items.filter(item => {
      if (this.filterStatus && item.status !== this.filterStatus) return false;
      if (this.filterPriority && item.priority !== this.filterPriority) return false;
      if (this.filterOverdue) {
        if (!item.dueDate || item.dueDate >= todayStr || item.status === 'Done') return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      listEl.createDiv({ text: 'No TODOs found.', cls: 'gh-todo-empty' });
      return;
    }

    // 정렬: Done 항목 맨 아래, 그 다음 마감일 순
    filtered.sort((a, b) => {
      if (a.status === 'Done' && b.status !== 'Done') return 1;
      if (a.status !== 'Done' && b.status === 'Done') return -1;
      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate && !b.dueDate) return -1;
      if (!a.dueDate && b.dueDate) return 1;
      return 0;
    });

    for (const item of filtered) {
      this.renderCard(listEl, item, todayStr);
    }
  }

  private renderCard(container: HTMLElement, item: TodoItem, todayStr: string): void {
    const card = container.createDiv({ cls: 'gh-todo-card' });
    if (item.status === 'Done') card.addClass('gh-todo-card--done');

    // ─── 상태 뱃지 (클릭 시 순환) ────────────────────────────
    const statusBadge = card.createSpan({
      text: STATUS_EMOJI[item.status],
      cls: `gh-todo-badge gh-todo-badge--status gh-todo-badge--${item.status.toLowerCase().replace(' ', '-')}`,
      attr: { title: `Status: ${item.status} (click to change)` },
    });
    statusBadge.addEventListener('click', async () => {
      const idx = STATUS_CYCLE.indexOf(item.status);
      const next = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];
      try {
        await updateStatus(this.plugin.settings.token, this.plugin.settings.fieldMeta!, item, next, this.plugin.settings.apiBaseUrl);
        const prevStatus = item.status;
        item.status = next;
        if (next === 'Done') item.completedAt = todayStr;
        if (prevStatus === 'Done' && next !== 'Done') item.completedAt = null;
        this.renderList();
      } catch (e) {
        new Notice(`Failed to update status: ${e.message}`);
      }
    });

    // ─── 제목 ────────────────────────────────────────────────
    card.createSpan({ text: item.title, cls: 'gh-todo-title' });

    // ─── 메타 정보 줄 ────────────────────────────────────────
    const meta = card.createDiv({ cls: 'gh-todo-meta' });

    if (item.priority) {
      meta.createSpan({
        text: `${PRIORITY_EMOJI[item.priority] ?? ''} ${item.priority}`,
        cls: `gh-todo-badge gh-todo-badge--priority gh-todo-badge--${item.priority.toLowerCase()}`,
      });
    }

    if (item.dueDate) {
      const isOverdue = item.dueDate < todayStr && item.status !== 'Done';
      meta.createSpan({
        text: `📅 ${item.dueDate}`,
        cls: `gh-todo-due ${isOverdue ? 'gh-todo-due--overdue' : ''}`,
      });
    }

    // 아카이브 예정 뱃지
    const { archiveDaysThreshold } = this.plugin.settings;
    if (item.status === 'Done' && item.completedAt) {
      const completedDays = Math.floor(
        (new Date(todayStr).getTime() - new Date(item.completedAt).getTime()) / (1000 * 60 * 60 * 24)
      );
      if (completedDays >= archiveDaysThreshold - 3) {
        meta.createSpan({ text: '📦 Archive 예정', cls: 'gh-todo-archive-badge' });
      }
    }

    // ─── 액션 버튼 ───────────────────────────────────────────
    const actions = card.createDiv({ cls: 'gh-todo-actions' });

    const editBtn = actions.createEl('button', { cls: 'gh-todo-btn gh-todo-btn--icon', text: '✏' });
    editBtn.addEventListener('click', () => this.openEditModal(item));

    const deleteBtn = actions.createEl('button', { cls: 'gh-todo-btn gh-todo-btn--icon gh-todo-btn--danger', text: '🗑' });
    deleteBtn.addEventListener('click', () => this.confirmDelete(item));
  }

  private openCreateModal(): void {
    if (!this.plugin.settings.fieldMeta) {
      new Notice('Please configure GitHub settings first.');
      return;
    }

    new EditModal(this.app, {
      token: this.plugin.settings.token,
      fieldMeta: this.plugin.settings.fieldMeta,
      apiUrl: this.plugin.settings.apiBaseUrl,
      onSave: (newItem) => {
        this.items.unshift(newItem);
        this.renderList();
        new Notice('TODO created!');
      },
    }).open();
  }

  private openEditModal(item: TodoItem): void {
    if (!this.plugin.settings.fieldMeta) return;

    new EditModal(this.app, {
      token: this.plugin.settings.token,
      fieldMeta: this.plugin.settings.fieldMeta,
      apiUrl: this.plugin.settings.apiBaseUrl,
      item,
      onSave: (updated) => {
        const idx = this.items.findIndex(i => i.itemId === item.itemId);
        if (idx !== -1) this.items[idx] = updated;
        this.renderList();
        new Notice('TODO updated!');
      },
    }).open();
  }

  private async confirmDelete(item: TodoItem): Promise<void> {
    const confirmed = confirm(`Delete "${item.title}"?`);
    if (!confirmed) return;

    try {
      await deleteTodo(this.plugin.settings.token, this.plugin.settings.fieldMeta!, item, this.plugin.settings.apiBaseUrl);
      this.items = this.items.filter(i => i.itemId !== item.itemId);
      this.renderList();
      new Notice('TODO deleted.');
    } catch (e) {
      new Notice(`Failed to delete: ${e.message}`);
    }
  }

  // 외부에서 items를 업데이트 후 재렌더링
  refreshItems(items: TodoItem[]): void {
    this.items = items;
    this.renderList();
  }
}
