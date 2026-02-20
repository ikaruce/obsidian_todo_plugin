import { gql } from './api';
import {
  GET_PROJECT_METADATA_USER,
  GET_PROJECT_METADATA_ORG,
  CREATE_SINGLE_SELECT_FIELD,
  CREATE_DATE_FIELD,
} from './queries';
import type { FieldMeta, PluginSettings, TodoPriority, TodoStatus } from './types';

interface FieldNode {
  __typename: string;
  id: string;
  name: string;
  dataType: string;
  options?: Array<{ id: string; name: string }>;
}

interface ProjectData {
  id: string;
  title: string;
  fields: { nodes: FieldNode[] };
}

async function fetchProjectData(settings: PluginSettings): Promise<ProjectData> {
  const vars = { owner: settings.owner, projectNumber: settings.projectNumber };
  const apiUrl = settings.apiBaseUrl;

  if (settings.ownerType === 'organization') {
    const data = await gql(settings.token, GET_PROJECT_METADATA_ORG, vars, apiUrl);
    const project = (data.organization as { projectV2: ProjectData })?.projectV2;
    if (!project) throw new Error(`Project #${settings.projectNumber} not found for organization "${settings.owner}"`);
    return project;
  }

  const data = await gql(settings.token, GET_PROJECT_METADATA_USER, vars, apiUrl);
  const project = (data.user as { projectV2: ProjectData })?.projectV2;
  if (!project) throw new Error(`Project #${settings.projectNumber} not found for user "${settings.owner}"`);
  return project;
}

async function ensureSingleSelectField(
  token: string,
  projectId: string,
  name: string,
  options: Array<{ name: string; color: string }>,
  existing: FieldNode | undefined,
  apiUrl: string,
): Promise<{ id: string; optionMap: Record<string, string> }> {
  if (existing) {
    const optionMap: Record<string, string> = {};
    for (const opt of existing.options ?? []) {
      optionMap[opt.name] = opt.id;
    }
    return { id: existing.id, optionMap };
  }

  const data = await gql(token, CREATE_SINGLE_SELECT_FIELD, {
    projectId,
    name,
    options: options.map(o => ({ name: o.name, color: o.color, description: '' })),
  }, apiUrl);

  const field = (data.createProjectV2Field as { projectV2Field: { id: string; options: Array<{ id: string; name: string }> } }).projectV2Field;
  const optionMap: Record<string, string> = {};
  for (const opt of field.options) {
    optionMap[opt.name] = opt.id;
  }
  return { id: field.id, optionMap };
}

async function ensureDateField(
  token: string,
  projectId: string,
  name: string,
  existing: FieldNode | undefined,
  apiUrl: string,
): Promise<string> {
  if (existing) return existing.id;

  const data = await gql(token, CREATE_DATE_FIELD, { projectId, name }, apiUrl);
  const field = (data.createProjectV2Field as { projectV2Field: { id: string } }).projectV2Field;
  return field.id;
}

export async function bootstrapProject(settings: PluginSettings): Promise<FieldMeta> {
  const project = await fetchProjectData(settings);
  const fields = project.fields.nodes;
  const { token, apiBaseUrl: apiUrl } = settings;

  // 기존 필드 검색
  const statusField = fields.find(f => f.__typename === 'ProjectV2SingleSelectField' && f.name === 'Status');
  const priorityField = fields.find(f => f.__typename === 'ProjectV2SingleSelectField' && f.name === 'Priority');
  const dueDateField = fields.find(f => f.dataType === 'DATE' && f.name === 'Due Date');
  const completedAtField = fields.find(f => f.dataType === 'DATE' && f.name === 'Completed At');

  // Status 필드 (없으면 생성)
  const status = await ensureSingleSelectField(
    token,
    project.id,
    'Status',
    [
      { name: 'Todo', color: 'BLUE' },
      { name: 'In Progress', color: 'YELLOW' },
      { name: 'Done', color: 'GREEN' },
    ],
    statusField,
    apiUrl,
  );

  // Priority 필드 (없으면 생성)
  const priority = await ensureSingleSelectField(
    token,
    project.id,
    'Priority',
    [
      { name: 'High', color: 'RED' },
      { name: 'Medium', color: 'YELLOW' },
      { name: 'Low', color: 'BLUE' },
    ],
    priorityField,
    apiUrl,
  );

  // Due Date 필드 (없으면 생성)
  const dueDateFieldId = await ensureDateField(token, project.id, 'Due Date', dueDateField, apiUrl);

  // Completed At 필드 (없으면 생성)
  const completedAtFieldId = await ensureDateField(token, project.id, 'Completed At', completedAtField, apiUrl);

  return {
    projectId: project.id,
    statusFieldId: status.id,
    statusOptions: status.optionMap as Record<TodoStatus, string>,
    priorityFieldId: priority.id,
    priorityOptions: priority.optionMap as Record<TodoPriority, string>,
    dueDateFieldId,
    completedAtFieldId,
  };
}
