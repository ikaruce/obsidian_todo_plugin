import { App, PluginSettingTab, Setting, Notice } from 'obsidian';
import type GitHubTodoPlugin from './main';
import { DEFAULT_SETTINGS } from './types';

export class GitHubTodoSettingTab extends PluginSettingTab {
  plugin: GitHubTodoPlugin;

  constructor(app: App, plugin: GitHubTodoPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl('h2', { text: 'GitHub TODO Settings' });

    // ─── GitHub 설정 ───────────────────────────────────────
    containerEl.createEl('h3', { text: 'GitHub' });

    new Setting(containerEl)
      .setName('Personal Access Token')
      .setDesc('GitHub PAT with "project" scope. Generate at github.com/settings/tokens')
      .addText(text => text
        .setPlaceholder('ghp_xxxxxxxxxxxx')
        .setValue(this.plugin.settings.token)
        .onChange(async (value) => {
          this.plugin.settings.token = value.trim();
          // 토큰 변경 시 캐시 초기화
          this.plugin.settings.projectId = undefined;
          this.plugin.settings.fieldMeta = undefined;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName('GitHub Owner')
      .setDesc('Your GitHub username or organization name')
      .addText(text => text
        .setPlaceholder('username or org')
        .setValue(this.plugin.settings.owner)
        .onChange(async (value) => {
          this.plugin.settings.owner = value.trim();
          this.plugin.settings.projectId = undefined;
          this.plugin.settings.fieldMeta = undefined;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName('Owner Type')
      .setDesc('Is this a personal account or organization?')
      .addDropdown(drop => drop
        .addOption('user', 'User (personal)')
        .addOption('organization', 'Organization')
        .setValue(this.plugin.settings.ownerType)
        .onChange(async (value: 'user' | 'organization') => {
          this.plugin.settings.ownerType = value;
          this.plugin.settings.projectId = undefined;
          this.plugin.settings.fieldMeta = undefined;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName('Project Number')
      .setDesc('The number shown in your GitHub Project URL (e.g., github.com/users/you/projects/1)')
      .addText(text => text
        .setPlaceholder('1')
        .setValue(String(this.plugin.settings.projectNumber))
        .onChange(async (value) => {
          const num = parseInt(value);
          if (!isNaN(num) && num > 0) {
            this.plugin.settings.projectNumber = num;
            this.plugin.settings.projectId = undefined;
            this.plugin.settings.fieldMeta = undefined;
            await this.plugin.saveSettings();
          }
        })
      );

    new Setting(containerEl)
      .setName('GraphQL API URL')
      .setDesc('GitHub Enterprise: https://<hostname>/api/graphql  |  GitHub.com: leave default')
      .addText(text => text
        .setPlaceholder('https://api.github.com/graphql')
        .setValue(this.plugin.settings.apiBaseUrl)
        .onChange(async (value) => {
          this.plugin.settings.apiBaseUrl = value.trim() || DEFAULT_SETTINGS.apiBaseUrl;
          this.plugin.settings.projectId = undefined;
          this.plugin.settings.fieldMeta = undefined;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName('Test Connection')
      .setDesc('Verify your token and project settings')
      .addButton(btn => btn
        .setButtonText('Test')
        .onClick(async () => {
          btn.setButtonText('Testing...');
          btn.setDisabled(true);
          try {
            await this.plugin.bootstrapProject(true);
            new Notice('✓ Connection successful!');
          } catch (e) {
            new Notice(`✗ Connection failed: ${e.message}`);
          } finally {
            btn.setButtonText('Test');
            btn.setDisabled(false);
          }
        })
      );

    // ─── 패널 설정 ──────────────────────────────────────────
    containerEl.createEl('h3', { text: 'Panel' });

    new Setting(containerEl)
      .setName('Auto Sync Interval (minutes)')
      .setDesc('Automatically refresh the TODO panel at this interval. Set to 0 to disable.')
      .addText(text => text
        .setPlaceholder('5')
        .setValue(String(this.plugin.settings.syncIntervalMinutes))
        .onChange(async (value) => {
          const num = parseInt(value);
          if (!isNaN(num) && num >= 0) {
            this.plugin.settings.syncIntervalMinutes = num;
            await this.plugin.saveSettings();
            this.plugin.restartTodoViewSyncTimer();
          }
        })
      );

    // ─── 아카이브 설정 ──────────────────────────────────────
    containerEl.createEl('h3', { text: 'Archive' });

    new Setting(containerEl)
      .setName('Archive Folder')
      .setDesc('Obsidian folder path for monthly archive files')
      .addText(text => text
        .setPlaceholder('Todo Archive')
        .setValue(this.plugin.settings.archiveFolder)
        .onChange(async (value) => {
          this.plugin.settings.archiveFolder = value || DEFAULT_SETTINGS.archiveFolder;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName('Auto Archive on Startup')
      .setDesc('Run archive check automatically when Obsidian starts')
      .addToggle(toggle => toggle
        .setValue(this.plugin.settings.autoArchive)
        .onChange(async (value) => {
          this.plugin.settings.autoArchive = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName('Archive After (days)')
      .setDesc('Move completed TODOs to archive after this many days (default: 30)')
      .addText(text => text
        .setPlaceholder('30')
        .setValue(String(this.plugin.settings.archiveDaysThreshold))
        .onChange(async (value) => {
          const num = parseInt(value);
          if (!isNaN(num) && num > 0) {
            this.plugin.settings.archiveDaysThreshold = num;
            await this.plugin.saveSettings();
          }
        })
      );

    new Setting(containerEl)
      .setName('Delete Archive Entries After (days)')
      .setDesc('Permanently delete archived entries after this many days (default: 365)')
      .addText(text => text
        .setPlaceholder('365')
        .setValue(String(this.plugin.settings.deleteAfterDays))
        .onChange(async (value) => {
          const num = parseInt(value);
          if (!isNaN(num) && num > 0) {
            this.plugin.settings.deleteAfterDays = num;
            await this.plugin.saveSettings();
          }
        })
      );

    // ─── Daily Note 설정 ────────────────────────────────────
    containerEl.createEl('h3', { text: 'Daily Note Integration' });

    new Setting(containerEl)
      .setName('Enable Daily Note Integration')
      .setDesc('Automatically inject today\'s TODOs into your Daily Note')
      .addToggle(toggle => toggle
        .setValue(this.plugin.settings.dailyNoteEnabled)
        .onChange(async (value) => {
          this.plugin.settings.dailyNoteEnabled = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName('Daily Note Date Format')
      .setDesc('File name date format for your Daily Notes (e.g., YYYY-MM-DD)')
      .addText(text => text
        .setPlaceholder('YYYY-MM-DD')
        .setValue(this.plugin.settings.dailyNoteDateFormat)
        .onChange(async (value) => {
          this.plugin.settings.dailyNoteDateFormat = value || DEFAULT_SETTINGS.dailyNoteDateFormat;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName('Daily Note Folder')
      .setDesc('Folder containing your Daily Notes (leave empty for vault root)')
      .addText(text => text
        .setPlaceholder('Daily Notes')
        .setValue(this.plugin.settings.dailyNoteFolder)
        .onChange(async (value) => {
          this.plugin.settings.dailyNoteFolder = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName('Section Header')
      .setDesc('The markdown header used for the TODO section in Daily Notes')
      .addText(text => text
        .setPlaceholder('## GitHub TODOs')
        .setValue(this.plugin.settings.dailyNoteSectionHeader)
        .onChange(async (value) => {
          this.plugin.settings.dailyNoteSectionHeader = value || DEFAULT_SETTINGS.dailyNoteSectionHeader;
          await this.plugin.saveSettings();
        })
      );
  }
}
