import { requestUrl } from 'obsidian';

export const DEFAULT_GRAPHQL_URL = 'https://api.github.com/graphql';

export async function gql(token: string, query: string, variables: Record<string, unknown> = {}, apiUrl = DEFAULT_GRAPHQL_URL): Promise<Record<string, unknown>> {
  const response = await requestUrl({
    url: apiUrl,
    method: 'POST',
    headers: {
      'Authorization': `bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query, variables }),
    throw: false,
  });

  if (response.status === 401) {
    throw new Error('GitHub authentication failed. Please check your Personal Access Token.');
  }

  if (response.status === 403) {
    throw new Error('GitHub API access denied. Ensure your token has the "project" scope.');
  }

  if (response.status >= 500) {
    throw new Error(`GitHub API server error (${response.status}). Please try again later.`);
  }

  const json = response.json as { data?: Record<string, unknown>; errors?: Array<{ message: string }> };

  if (json.errors && json.errors.length > 0) {
    throw new Error(`GitHub GraphQL error: ${json.errors[0].message}`);
  }

  if (!json.data) {
    throw new Error('GitHub API returned empty response.');
  }

  return json.data;
}
