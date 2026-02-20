import { App, Modal, Setting, Notice } from 'obsidian';
import type { FieldMeta, TodoItem, TodoPriority, TodoStatus } from './types';
import { createTodo, updateTodo } from './todos';

interface EditModalOptions {
  token: string;
  fieldMeta: FieldMeta;
  apiUrl: string;
  item?: TodoItem;                    // 없으면 생성 모드
  onSave: (item: TodoItem) => void;   // 저장 후 콜백
}

export class EditModal extends Modal {
  private opts: EditModalOptions;

  constructor(app: App, opts: EditModalOptions) {
    super(app);
    this.opts = opts;
  }

  onOpen(): void {
    const { contentEl, opts } = this;
    const isCreate = !opts.item;

    contentEl.createEl('h2', { text: isCreate ? 'New TODO' : 'Edit TODO' });

    let title = opts.item?.title ?? '';
    let status: TodoStatus = opts.item?.status ?? 'Todo';
    let priority: TodoPriority | null = opts.item?.priority ?? null;
    let dueDate: string = opts.item?.dueDate ?? '';

    // ─── 제목 ───────────────────────────────────────────────
    new Setting(contentEl)
      .setName('Title')
      .addText(text => {
        text.setValue(title)
          .setPlaceholder('Enter TODO title...')
          .onChange(v => { title = v; });
        text.inputEl.style.width = '100%';
        // 포커스
        setTimeout(() => text.inputEl.focus(), 50);
      });

    // ─── 상태 ───────────────────────────────────────────────
    new Setting(contentEl)
      .setName('Status')
      .addDropdown(drop => drop
        .addOption('Todo', 'Todo')
        .addOption('In Progress', 'In Progress')
        .addOption('Done', 'Done')
        .setValue(status)
        .onChange(v => { status = v as TodoStatus; })
      );

    // ─── 우선순위 ────────────────────────────────────────────
    new Setting(contentEl)
      .setName('Priority')
      .addDropdown(drop => drop
        .addOption('', '— None —')
        .addOption('High', 'High')
        .addOption('Medium', 'Medium')
        .addOption('Low', 'Low')
        .setValue(priority ?? '')
        .onChange(v => { priority = v ? v as TodoPriority : null; })
      );

    // ─── 마감일 (필수) ──────────────────────────────────────────────
    new Setting(contentEl)
      .setName('Due Date *')
      .addText(text => {
        text.inputEl.type = 'date';
        text.setValue(dueDate);
        text.onChange(v => { dueDate = v; });
      });

    // ─── 버튼 ────────────────────────────────────────────────
    const btnContainer = contentEl.createDiv({ cls: 'gh-todo-modal-buttons' });

    const cancelBtn = btnContainer.createEl('button', { text: 'Cancel' });
    cancelBtn.addEventListener('click', () => this.close());

    const saveBtn = btnContainer.createEl('button', {
      text: isCreate ? 'Create' : 'Save',
      cls: 'mod-cta',
    });

    saveBtn.addEventListener('click', async () => {
      if (!title.trim()) {
        new Notice('Title is required.');
        return;
      }

      if (!dueDate) {
        new Notice('Due Date is required.');
        return;
      }

      saveBtn.disabled = true;
      saveBtn.textContent = isCreate ? 'Creating...' : 'Saving...';

      try {
        let savedItem: TodoItem;

        if (isCreate) {
          savedItem = await createTodo(
            opts.token,
            opts.fieldMeta,
            title.trim(),
            status,
            priority,
            dueDate || null,
            opts.apiUrl,
          );
        } else {
          await updateTodo(opts.token, opts.fieldMeta, opts.item!, {
            title: title.trim(),
            status,
            priority,
            dueDate: dueDate || null,
          }, opts.apiUrl);
          savedItem = {
            ...opts.item!,
            title: title.trim(),
            status,
            priority,
            dueDate: dueDate || null,
          };
        }

        opts.onSave(savedItem);
        this.close();
      } catch (e) {
        new Notice(`Error: ${e.message}`);
        saveBtn.disabled = false;
        saveBtn.textContent = isCreate ? 'Create' : 'Save';
      }
    });
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
