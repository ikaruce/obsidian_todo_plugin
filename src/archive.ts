import { App, TFile, normalizePath } from 'obsidian';
import { deleteTodo } from './todos';
import type { FieldMeta, PluginSettings, TodoItem } from './types';

function today(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function daysDiff(dateStr: string): number {
  const target = new Date(dateStr);
  target.setHours(0, 0, 0, 0);
  return Math.floor((today().getTime() - target.getTime()) / (1000 * 60 * 60 * 24));
}

function monthKey(dateStr: string): string {
  return dateStr.substring(0, 7); // "YYYY-MM"
}

function monthLabel(key: string): string {
  const [year, month] = key.split('-');
  const date = new Date(parseInt(year), parseInt(month) - 1, 1);
  return date.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long' });
}

function archiveEntryLine(item: TodoItem, dailyNoteEnabled: boolean): string {
  const meta: string[] = [`completed:${item.completedAt}`];
  if (item.dueDate) meta.push(`due:${item.dueDate}`);
  if (item.priority) meta.push(`priority:${item.priority}`);

  const dailyLink = dailyNoteEnabled && item.completedAt ? ` · [[${item.completedAt}]]` : '';
  return `- [x] ${item.title}${dailyLink} <!--${meta.join(' ')}-->`;
}

async function appendToMonthlyFile(
  app: App,
  archiveFolder: string,
  monthKey: string,
  lines: string[],
): Promise<void> {
  const folderPath = normalizePath(archiveFolder);
  const filePath = normalizePath(`${archiveFolder}/${monthKey}.md`);

  // 폴더 생성 (없으면)
  if (!app.vault.getAbstractFileByPath(folderPath)) {
    await app.vault.createFolder(folderPath);
  }

  const existing = app.vault.getAbstractFileByPath(filePath);
  if (existing instanceof TFile) {
    const content = await app.vault.read(existing);
    const newContent = content.trimEnd() + '\n' + lines.join('\n') + '\n';
    await app.vault.modify(existing, newContent);
  } else {
    const header = `# Todo Archive - ${monthLabel(monthKey)}\n\n`;
    await app.vault.create(filePath, header + lines.join('\n') + '\n');
  }
}

// ─── 30일 아카이브 실행 ──────────────────────────────────────
export async function runArchive(
  app: App,
  token: string,
  fieldMeta: FieldMeta,
  settings: PluginSettings,
  items: TodoItem[],
): Promise<{ archived: number }> {
  const toArchive = items.filter(item =>
    item.status === 'Done' &&
    item.completedAt &&
    daysDiff(item.completedAt) >= settings.archiveDaysThreshold
  );

  if (toArchive.length === 0) return { archived: 0 };

  // 월별로 그룹화
  const byMonth = new Map<string, TodoItem[]>();
  for (const item of toArchive) {
    const key = monthKey(item.completedAt!);
    if (!byMonth.has(key)) byMonth.set(key, []);
    byMonth.get(key)!.push(item);
  }

  // 월별 파일에 기록
  for (const [key, monthItems] of byMonth) {
    const lines = monthItems.map(item =>
      archiveEntryLine(item, settings.dailyNoteEnabled)
    );
    await appendToMonthlyFile(app, settings.archiveFolder, key, lines);
  }

  // GitHub Project에서 삭제
  await Promise.all(toArchive.map(item => deleteTodo(token, fieldMeta, item, settings.apiBaseUrl)));

  return { archived: toArchive.length };
}

// ─── 1년 초과 항목 삭제 ──────────────────────────────────────
export async function pruneOldArchives(
  app: App,
  settings: PluginSettings,
): Promise<{ deleted: number }> {
  const folderPath = normalizePath(settings.archiveFolder);
  const folder = app.vault.getAbstractFileByPath(folderPath);
  if (!folder) return { deleted: 0 };

  let deleted = 0;
  const files = app.vault.getMarkdownFiles().filter(f =>
    f.path.startsWith(folderPath + '/')
  );

  for (const file of files) {
    const content = await app.vault.read(file);
    const lines = content.split('\n');
    const metaRegex = /<!--completed:(\d{4}-\d{2}-\d{2})/;

    const filtered = lines.filter(line => {
      const match = line.match(metaRegex);
      if (!match) return true; // 메타 없는 줄은 유지
      const completedDate = match[1];
      if (daysDiff(completedDate) >= settings.deleteAfterDays) {
        deleted++;
        return false; // 삭제
      }
      return true;
    });

    if (filtered.length !== lines.length) {
      const newContent = filtered.join('\n');
      // 체크박스 줄이 하나도 없으면 파일 삭제
      const hasItems = filtered.some(l => l.trim().startsWith('- ['));
      if (!hasItems) {
        await app.vault.delete(file);
      } else {
        await app.vault.modify(file, newContent);
      }
    }
  }

  return { deleted };
}
