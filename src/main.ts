import { Plugin, Notice, TFile } from 'obsidian';
import { GitHubTodoSettingTab } from './settings';
import { bootstrapProject } from './project';
import { listTodos } from './todos';
import { runArchive, pruneOldArchives } from './archive';
import { injectTodosIntoDailyNote, DailyNoteWatcher, findTodayDailyNote } from './dailyNote';
import { TodoView, TODO_VIEW_TYPE } from './TodoView';
import { DEFAULT_SETTINGS } from './types';
import type { FieldMeta, PluginSettings, TodoItem } from './types';

export default class GitHubTodoPlugin extends Plugin {
  settings!: PluginSettings;
  items: TodoItem[] = [];
  private dailyNoteWatcher: DailyNoteWatcher | null = null;

  async onload(): Promise<void> {
    await this.loadSettings();

    // 뷰 등록
    this.registerView(TODO_VIEW_TYPE, leaf => new TodoView(leaf, this));

    // 설정 탭 등록
    this.addSettingTab(new GitHubTodoSettingTab(this.app, this));

    // 리본 아이콘
    this.addRibbonIcon('check-square', 'GitHub TODO', () => {
      this.activateView();
    });

    // 커맨드 등록
    this.addCommand({
      id: 'open-panel',
      name: 'Open GitHub TODO Panel',
      callback: () => this.activateView(),
    });

    this.addCommand({
      id: 'create-todo',
      name: 'Create new GitHub TODO',
      callback: async () => {
        await this.activateView();
        // TodoView가 열린 후 생성 모달 오픈
        const view = this.getTodoView();
        if (view) (view as unknown as { openCreateModal: () => void }).openCreateModal?.();
      },
    });

    this.addCommand({
      id: 'run-archive',
      name: 'Archive completed GitHub TODOs',
      callback: () => this.runArchiveCommand(),
    });

    this.addCommand({
      id: 'inject-daily',
      name: 'Inject GitHub TODOs into today\'s Daily Note',
      callback: () => this.injectDailyNote(),
    });

    // 앱 준비 후 초기화
    this.app.workspace.onLayoutReady(async () => {
      if (this.settings.token && this.settings.owner && this.settings.projectNumber) {
        await this.bootstrapProject(false);

        if (this.settings.autoArchive) {
          await this.runArchiveCommand(false);
        }

        if (this.settings.dailyNoteEnabled) {
          await this.injectDailyNote();
          this.setupDailyNoteWatcher();
        }
      }
    });

    // Daily Note 파일 변경 감지
    this.registerEvent(
      this.app.vault.on('modify', (file) => {
        if (file instanceof TFile && this.dailyNoteWatcher) {
          this.dailyNoteWatcher.onFileModified(file, this.items);
        }
      })
    );

    // Daily Note 파일 오픈 시 자동 삽입
    this.registerEvent(
      this.app.workspace.on('file-open', async (file) => {
        if (!file || !this.settings.dailyNoteEnabled || !this.settings.fieldMeta) return;

        const dailyFile = findTodayDailyNote(this.app, this.settings);
        if (dailyFile && dailyFile.path === file.path && this.items.length > 0) {
          await injectTodosIntoDailyNote(this.app, this.settings, this.items);

          // 체크박스 초기 상태 기록
          if (this.dailyNoteWatcher) {
            const content = await this.app.vault.read(file);
            this.dailyNoteWatcher.initStates(content);
          }
        }
      })
    );
  }

  async onunload(): Promise<void> {
    this.app.workspace.detachLeavesOfType(TODO_VIEW_TYPE);
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  // 프로젝트 부트스트랩 (필드 메타 조회/캐싱)
  async bootstrapProject(forceRefresh = false): Promise<void> {
    if (!forceRefresh && this.settings.fieldMeta) return;

    try {
      const fieldMeta = await bootstrapProject(this.settings);
      this.settings.fieldMeta = fieldMeta;
      this.settings.projectId = fieldMeta.projectId;
      await this.saveSettings();

      // DailyNoteWatcher 업데이트
      if (this.dailyNoteWatcher) {
        this.dailyNoteWatcher.updateFieldMeta(fieldMeta);
      }
    } catch (e) {
      new Notice(`GitHub TODO bootstrap failed: ${e.message}`);
      throw e;
    }
  }

  // 사이드 패널 활성화
  async activateView(): Promise<void> {
    const { workspace } = this.app;

    let leaf = workspace.getLeavesOfType(TODO_VIEW_TYPE)[0];
    if (!leaf) {
      leaf = workspace.getRightLeaf(false) ?? workspace.getLeaf(true);
      await leaf.setViewState({ type: TODO_VIEW_TYPE, active: true });
    }

    workspace.revealLeaf(leaf);
  }

  private getTodoView(): TodoView | null {
    const leaves = this.app.workspace.getLeavesOfType(TODO_VIEW_TYPE);
    if (leaves.length === 0) return null;
    return leaves[0].view as TodoView;
  }

  restartTodoViewSyncTimer(): void {
    this.getTodoView()?.restartSyncTimer();
  }

  // 아카이브 실행
  async runArchiveCommand(notify = true): Promise<void> {
    if (!this.settings.fieldMeta) {
      if (notify) new Notice('GitHub TODO: Not configured yet.');
      return;
    }

    try {
      if (notify) new Notice('Archiving completed TODOs...');

      // 최신 목록 조회
      const items = await listTodos(this.settings.token, this.settings.fieldMeta, this.settings.apiBaseUrl);
      this.items = items;

      const { archived } = await runArchive(
        this.app,
        this.settings.token,
        this.settings.fieldMeta,
        this.settings,
        items,
      );

      const { deleted } = await pruneOldArchives(this.app, this.settings);

      // 아카이브된 항목을 목록에서 제거
      if (archived > 0) {
        this.items = await listTodos(this.settings.token, this.settings.fieldMeta);
        this.getTodoView()?.refreshItems(this.items);
      }

      if (notify) {
        const parts: string[] = [];
        if (archived > 0) parts.push(`${archived} TODOs archived`);
        if (deleted > 0) parts.push(`${deleted} old entries deleted`);
        new Notice(parts.length > 0 ? parts.join(', ') + '.' : 'Nothing to archive.');
      }
    } catch (e) {
      if (notify) new Notice(`Archive failed: ${e.message}`);
    }
  }

  // Daily Note에 오늘 할 일 삽입
  async injectDailyNote(): Promise<void> {
    if (!this.settings.dailyNoteEnabled || !this.settings.fieldMeta) return;

    try {
      if (this.items.length === 0) {
        this.items = await listTodos(this.settings.token, this.settings.fieldMeta);
      }
      await injectTodosIntoDailyNote(this.app, this.settings, this.items);
    } catch (e) {
      new Notice(`Daily Note injection failed: ${e.message}`);
    }
  }

  private setupDailyNoteWatcher(): void {
    if (!this.settings.fieldMeta) return;
    this.dailyNoteWatcher = new DailyNoteWatcher(
      this.app,
      this.settings,
      this.settings.fieldMeta as FieldMeta,
    );
  }
}
