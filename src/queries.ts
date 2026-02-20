// ─── 프로젝트 메타데이터 조회 ────────────────────────────────
export const GET_PROJECT_METADATA_USER = `
query GetProjectMetadataUser($owner: String!, $projectNumber: Int!) {
  user(login: $owner) {
    projectV2(number: $projectNumber) {
      id
      title
      fields(first: 25) {
        nodes {
          __typename
          ... on ProjectV2Field {
            id
            name
            dataType
          }
          ... on ProjectV2SingleSelectField {
            id
            name
            dataType
            options {
              id
              name
            }
          }
        }
      }
    }
  }
}
`;

export const GET_PROJECT_METADATA_ORG = `
query GetProjectMetadataOrg($owner: String!, $projectNumber: Int!) {
  organization(login: $owner) {
    projectV2(number: $projectNumber) {
      id
      title
      fields(first: 25) {
        nodes {
          __typename
          ... on ProjectV2Field {
            id
            name
            dataType
          }
          ... on ProjectV2SingleSelectField {
            id
            name
            dataType
            options {
              id
              name
            }
          }
        }
      }
    }
  }
}
`;

// ─── TODO 목록 조회 ──────────────────────────────────────────
export const LIST_TODOS = `
query ListTodos($projectId: ID!, $cursor: String) {
  node(id: $projectId) {
    ... on ProjectV2 {
      items(first: 50, after: $cursor) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          id
          fieldValues(first: 12) {
            nodes {
              __typename
              ... on ProjectV2ItemFieldTextValue {
                text
                field {
                  ... on ProjectV2Field {
                    id
                    name
                  }
                }
              }
              ... on ProjectV2ItemFieldSingleSelectValue {
                name
                optionId
                field {
                  ... on ProjectV2SingleSelectField {
                    id
                    name
                  }
                }
              }
              ... on ProjectV2ItemFieldDateValue {
                date
                field {
                  ... on ProjectV2Field {
                    id
                    name
                  }
                }
              }
            }
          }
          content {
            __typename
            ... on DraftIssue {
              id
              title
            }
          }
        }
      }
    }
  }
}
`;

// ─── TODO 생성 ───────────────────────────────────────────────
export const CREATE_DRAFT_ISSUE = `
mutation CreateDraftIssue($projectId: ID!, $title: String!) {
  addProjectV2DraftIssue(input: {
    projectId: $projectId
    title: $title
  }) {
    projectItem {
      id
      content {
        ... on DraftIssue {
          id
        }
      }
    }
  }
}
`;

// ─── 제목 수정 (DraftIssue 전용) ─────────────────────────────
export const UPDATE_DRAFT_TITLE = `
mutation UpdateDraftTitle($draftIssueId: ID!, $title: String!) {
  updateProjectV2DraftIssue(input: {
    draftIssueId: $draftIssueId
    title: $title
  }) {
    draftIssue {
      id
      title
    }
  }
}
`;

// ─── 싱글셀렉트 필드 수정 (Status, Priority) ─────────────────
export const UPDATE_SINGLE_SELECT_FIELD = `
mutation UpdateSingleSelectField(
  $projectId: ID!
  $itemId: ID!
  $fieldId: ID!
  $optionId: String!
) {
  updateProjectV2ItemFieldValue(input: {
    projectId: $projectId
    itemId: $itemId
    fieldId: $fieldId
    value: { singleSelectOptionId: $optionId }
  }) {
    projectV2Item {
      id
    }
  }
}
`;

// ─── 날짜 필드 수정 (Due Date, Completed At) ─────────────────
export const UPDATE_DATE_FIELD = `
mutation UpdateDateField(
  $projectId: ID!
  $itemId: ID!
  $fieldId: ID!
  $date: Date!
) {
  updateProjectV2ItemFieldValue(input: {
    projectId: $projectId
    itemId: $itemId
    fieldId: $fieldId
    value: { date: $date }
  }) {
    projectV2Item {
      id
    }
  }
}
`;

// ─── 날짜 필드 초기화 ────────────────────────────────────────
export const CLEAR_FIELD = `
mutation ClearField(
  $projectId: ID!
  $itemId: ID!
  $fieldId: ID!
) {
  clearProjectV2ItemFieldValue(input: {
    projectId: $projectId
    itemId: $itemId
    fieldId: $fieldId
  }) {
    projectV2Item {
      id
    }
  }
}
`;

// ─── TODO 삭제 ───────────────────────────────────────────────
export const DELETE_TODO = `
mutation DeleteTodo($projectId: ID!, $itemId: ID!) {
  deleteProjectV2Item(input: {
    projectId: $projectId
    itemId: $itemId
  }) {
    deletedItemId
  }
}
`;

// ─── 싱글셀렉트 필드 생성 ────────────────────────────────────
export const CREATE_SINGLE_SELECT_FIELD = `
mutation CreateSingleSelectField(
  $projectId: ID!
  $name: String!
  $options: [ProjectV2SingleSelectFieldOptionInput!]!
) {
  createProjectV2Field(input: {
    projectId: $projectId
    dataType: SINGLE_SELECT
    name: $name
    singleSelectOptions: $options
  }) {
    projectV2Field {
      __typename
      ... on ProjectV2SingleSelectField {
        id
        name
        options {
          id
          name
        }
      }
    }
  }
}
`;

// ─── 날짜 필드 생성 ──────────────────────────────────────────
export const CREATE_DATE_FIELD = `
mutation CreateDateField($projectId: ID!, $name: String!) {
  createProjectV2Field(input: {
    projectId: $projectId
    dataType: DATE
    name: $name
  }) {
    projectV2Field {
      ... on ProjectV2Field {
        id
        name
      }
    }
  }
}
`;
