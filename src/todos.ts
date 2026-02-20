import { gql, DEFAULT_GRAPHQL_URL } from './api';
import {
  LIST_TODOS,
  CREATE_DRAFT_ISSUE,
  UPDATE_DRAFT_TITLE,
  UPDATE_SINGLE_SELECT_FIELD,
  UPDATE_DATE_FIELD,
  CLEAR_FIELD,
  DELETE_TODO,
} from './queries';
import type { FieldMeta, TodoItem, TodoPriority, TodoStatus } from './types';

function today(): string {
  return new Date().toISOString().split('T')[0];
}

// ─── GraphQL 응답에서 TodoItem 파싱 ──────────────────────────
function parseItem(node: Record<string, unknown>, fieldMeta: FieldMeta): TodoItem | null {
  const content = node.content as { __typename?: string; id?: string; title?: string } | null;
  if (!content || content.__typename !== 'DraftIssue' || !content.id || !content.title) return null;

  const fieldValues = (node.fieldValues as { nodes: Array<Record<string, unknown>> }).nodes;

  let status: TodoStatus = 'Todo';
  let priority: TodoPriority | null = null;
  let dueDate: string | null = null;
  let completedAt: string | null = null;

  for (const fv of fieldValues) {
    const field = fv.field as { id?: string } | null;
    if (!field?.id) continue;

    if (fv.__typename === 'ProjectV2ItemFieldSingleSelectValue') {
      if (field.id === fieldMeta.statusFieldId) {
        status = (fv.name as TodoStatus) || 'Todo';
      } else if (field.id === fieldMeta.priorityFieldId) {
        priority = (fv.name as TodoPriority) || null;
      }
    } else if (fv.__typename === 'ProjectV2ItemFieldDateValue') {
      if (field.id === fieldMeta.dueDateFieldId) {
        dueDate = (fv.date as string) || null;
      } else if (field.id === fieldMeta.completedAtFieldId) {
        completedAt = (fv.date as string) || null;
      }
    }
  }

  return {
    itemId: node.id as string,
    draftIssueId: content.id,
    title: content.title,
    status,
    priority,
    dueDate,
    completedAt,
  };
}

// ─── TODO 목록 전체 조회 (페이지네이션 자동 처리) ────────────
export async function listTodos(token: string, fieldMeta: FieldMeta, apiUrl = DEFAULT_GRAPHQL_URL): Promise<TodoItem[]> {
  const items: TodoItem[] = [];
  let cursor: string | null = null;

  while (true) {
    const data = await gql(token, LIST_TODOS, {
      projectId: fieldMeta.projectId,
      cursor,
    }, apiUrl);

    const project = (data.node as { items?: { pageInfo: { hasNextPage: boolean; endCursor: string }; nodes: Array<Record<string, unknown>> } });
    if (!project?.items) break;

    for (const node of project.items.nodes) {
      const item = parseItem(node, fieldMeta);
      if (item) items.push(item);
    }

    if (!project.items.pageInfo.hasNextPage) break;
    cursor = project.items.pageInfo.endCursor;
  }

  return items;
}

// ─── TODO 생성 ───────────────────────────────────────────────
export async function createTodo(
  token: string,
  fieldMeta: FieldMeta,
  title: string,
  status: TodoStatus = 'Todo',
  priority: TodoPriority | null = null,
  dueDate: string | null = null,
  apiUrl = DEFAULT_GRAPHQL_URL,
): Promise<TodoItem> {
  const createData = await gql(token, CREATE_DRAFT_ISSUE, {
    projectId: fieldMeta.projectId,
    title,
  }, apiUrl);

  const projectItem = (createData.addProjectV2DraftIssue as {
    projectItem: { id: string; content: { id: string } }
  }).projectItem;

  const itemId = projectItem.id;
  const draftIssueId = projectItem.content.id;

  // 필드 병렬 설정
  const updates: Promise<unknown>[] = [];

  updates.push(gql(token, UPDATE_SINGLE_SELECT_FIELD, {
    projectId: fieldMeta.projectId,
    itemId,
    fieldId: fieldMeta.statusFieldId,
    optionId: fieldMeta.statusOptions[status],
  }, apiUrl));

  if (priority) {
    updates.push(gql(token, UPDATE_SINGLE_SELECT_FIELD, {
      projectId: fieldMeta.projectId,
      itemId,
      fieldId: fieldMeta.priorityFieldId,
      optionId: fieldMeta.priorityOptions[priority],
    }, apiUrl));
  }

  if (dueDate) {
    updates.push(gql(token, UPDATE_DATE_FIELD, {
      projectId: fieldMeta.projectId,
      itemId,
      fieldId: fieldMeta.dueDateFieldId,
      date: dueDate,
    }, apiUrl));
  }

  await Promise.all(updates);

  return { itemId, draftIssueId, title, status, priority, dueDate, completedAt: null };
}

// ─── 제목 수정 ───────────────────────────────────────────────
export async function updateTitle(token: string, item: TodoItem, newTitle: string, apiUrl = DEFAULT_GRAPHQL_URL): Promise<void> {
  await gql(token, UPDATE_DRAFT_TITLE, {
    draftIssueId: item.draftIssueId,
    title: newTitle,
  }, apiUrl);
}

// ─── 상태 수정 (completedAt 자동 처리) ──────────────────────
export async function updateStatus(
  token: string,
  fieldMeta: FieldMeta,
  item: TodoItem,
  newStatus: TodoStatus,
  apiUrl = DEFAULT_GRAPHQL_URL,
): Promise<void> {
  const updates: Promise<unknown>[] = [];

  updates.push(gql(token, UPDATE_SINGLE_SELECT_FIELD, {
    projectId: fieldMeta.projectId,
    itemId: item.itemId,
    fieldId: fieldMeta.statusFieldId,
    optionId: fieldMeta.statusOptions[newStatus],
  }, apiUrl));

  if (newStatus === 'Done' && !item.completedAt) {
    // Done으로 변경 시 오늘 날짜 자동 기록
    updates.push(gql(token, UPDATE_DATE_FIELD, {
      projectId: fieldMeta.projectId,
      itemId: item.itemId,
      fieldId: fieldMeta.completedAtFieldId,
      date: today(),
    }, apiUrl));
  } else if (newStatus !== 'Done' && item.completedAt) {
    // Done에서 복귀 시 completedAt 초기화
    updates.push(gql(token, CLEAR_FIELD, {
      projectId: fieldMeta.projectId,
      itemId: item.itemId,
      fieldId: fieldMeta.completedAtFieldId,
    }, apiUrl));
  }

  await Promise.all(updates);
}

// ─── 우선순위 수정 ───────────────────────────────────────────
export async function updatePriority(
  token: string,
  fieldMeta: FieldMeta,
  item: TodoItem,
  newPriority: TodoPriority | null,
  apiUrl = DEFAULT_GRAPHQL_URL,
): Promise<void> {
  if (newPriority) {
    await gql(token, UPDATE_SINGLE_SELECT_FIELD, {
      projectId: fieldMeta.projectId,
      itemId: item.itemId,
      fieldId: fieldMeta.priorityFieldId,
      optionId: fieldMeta.priorityOptions[newPriority],
    }, apiUrl);
  } else {
    await gql(token, CLEAR_FIELD, {
      projectId: fieldMeta.projectId,
      itemId: item.itemId,
      fieldId: fieldMeta.priorityFieldId,
    }, apiUrl);
  }
}

// ─── 마감일 수정 ─────────────────────────────────────────────
export async function updateDueDate(
  token: string,
  fieldMeta: FieldMeta,
  item: TodoItem,
  newDueDate: string | null,
  apiUrl = DEFAULT_GRAPHQL_URL,
): Promise<void> {
  if (newDueDate) {
    await gql(token, UPDATE_DATE_FIELD, {
      projectId: fieldMeta.projectId,
      itemId: item.itemId,
      fieldId: fieldMeta.dueDateFieldId,
      date: newDueDate,
    }, apiUrl);
  } else {
    await gql(token, CLEAR_FIELD, {
      projectId: fieldMeta.projectId,
      itemId: item.itemId,
      fieldId: fieldMeta.dueDateFieldId,
    }, apiUrl);
  }
}

// ─── TODO 삭제 ───────────────────────────────────────────────
export async function deleteTodo(token: string, fieldMeta: FieldMeta, item: TodoItem, apiUrl = DEFAULT_GRAPHQL_URL): Promise<void> {
  await gql(token, DELETE_TODO, {
    projectId: fieldMeta.projectId,
    itemId: item.itemId,
  }, apiUrl);
}

// ─── TODO 전체 수정 (편집 모달에서 저장 시) ─────────────────
export async function updateTodo(
  token: string,
  fieldMeta: FieldMeta,
  item: TodoItem,
  updates: { title?: string; status?: TodoStatus; priority?: TodoPriority | null; dueDate?: string | null },
  apiUrl = DEFAULT_GRAPHQL_URL,
): Promise<void> {
  const promises: Promise<unknown>[] = [];

  if (updates.title !== undefined && updates.title !== item.title) {
    promises.push(updateTitle(token, item, updates.title, apiUrl));
  }

  if (updates.status !== undefined && updates.status !== item.status) {
    promises.push(updateStatus(token, fieldMeta, item, updates.status, apiUrl));
  } else if (updates.status === undefined) {
    // status 변경 없어도 priority/dueDate 병렬 처리
  }

  if (updates.priority !== undefined && updates.priority !== item.priority) {
    promises.push(updatePriority(token, fieldMeta, item, updates.priority, apiUrl));
  }

  if (updates.dueDate !== undefined && updates.dueDate !== item.dueDate) {
    promises.push(updateDueDate(token, fieldMeta, item, updates.dueDate, apiUrl));
  }

  await Promise.all(promises);
}
