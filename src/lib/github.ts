import type { ForkRecord, IssueRecord, PrRecord, RepoRecord } from "../types";

const GRAPHQL_URL = "https://api.github.com/graphql";

const QUERY_STARS_PAGE = `
query($cursor: String) {
  viewer {
    login
    starredRepositories(first: 80, after: $cursor, orderBy: {field: STARRED_AT, direction: DESC}) {
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        starredAt
        node {
          nameWithOwner
          name
          owner { login }
          description
          url
          createdAt
          pushedAt
          isArchived
          openGraphImageUrl
          archivedAt
          stargazerCount
          primaryLanguage { name color }
          licenseInfo { spdxId }
          latestRelease { tagName publishedAt }
          defaultBranchRef {
            target {
              ... on Commit {
                messageHeadline
              }
            }
          }
        }
      }
    }
  }
}
`;

const QUERY_FOOTPRINTS = `
query($login: String!, $prQuery: String!, $issueQuery: String!) {
  user(login: $login) {
    repositories(first: 100, isFork: true, ownerAffiliations: OWNER) {
      nodes {
        createdAt
        pushedAt
        parent { nameWithOwner }
      }
    }
  }
  prs: search(query: $prQuery, type: ISSUE, first: 100) {
    nodes {
      ... on PullRequest {
        title
        state
        createdAt
        repository { nameWithOwner }
      }
    }
  }
  issues: search(query: $issueQuery, type: ISSUE, first: 100) {
    nodes {
      ... on Issue {
        title
        state
        createdAt
        repository { nameWithOwner }
      }
    }
  }
}
`;

const QUERY_README = `
query($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    readmeUpper: object(expression: "HEAD:README.md") { ... on Blob { text } }
    readmeLower: object(expression: "HEAD:readme.md") { ... on Blob { text } }
  }
}
`;

async function runGraphql<T>(
  token: string,
  query: string,
  variables: Record<string, unknown>
): Promise<T> {
  const resp = await fetch(GRAPHQL_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!resp.ok) {
    throw new Error(`GitHub API 错误 (${resp.status})`);
  }
  const json = (await resp.json()) as { data?: T; errors?: Array<{ message: string }> };
  if (json.errors?.length) {
    throw new Error(json.errors[0].message);
  }
  if (!json.data) {
    throw new Error("GitHub 返回数据为空");
  }
  return json.data;
}

export async function fetchViewerLogin(token: string): Promise<string> {
  const resp = await fetch("https://api.github.com/user", {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
    },
  });
  if (!resp.ok) throw new Error("GitHub 令牌无效或已过期");
  const data = (await resp.json()) as { login: string };
  return data.login;
}

type FpData = {
  user: {
    repositories: {
      nodes: Array<{
        createdAt: string;
        pushedAt: string;
        parent: { nameWithOwner: string } | null;
      }>;
    };
  };
  prs: {
    nodes: Array<{
      title?: string;
      state?: string;
      createdAt?: string;
      repository?: { nameWithOwner: string };
    }>;
  };
  issues: {
    nodes: Array<{
      title?: string;
      state?: string;
      createdAt?: string;
      repository?: { nameWithOwner: string };
    }>;
  };
};

function fetchFootprints(token: string, login: string) {
  return runGraphql<FpData>(token, QUERY_FOOTPRINTS, {
    login,
    prQuery: `is:pr author:${login}`,
    issueQuery: `is:issue author:${login}`,
  });
}

export async function fetchAllStarsAndFootprints(
  token: string,
  onPage?: (repos: readonly RepoRecord[]) => void
): Promise<{ login: string; repos: RepoRecord[] }> {
  let cursor: string | null = null;
  let login = "";
  let footprints: Promise<FpData | null> | undefined;
  const repos: RepoRecord[] = [];

  while (true) {
    type PageData = {
      viewer: {
        login: string;
        starredRepositories: {
          pageInfo: { hasNextPage: boolean; endCursor: string | null };
          edges: Array<{
            starredAt: string;
            node: {
              nameWithOwner: string;
              name: string;
              owner: { login: string };
              description: string | null;
              url: string;
              createdAt: string;
              pushedAt: string;
              isArchived: boolean;
              openGraphImageUrl: string | null;
              archivedAt: string | null;
              stargazerCount: number;
              primaryLanguage: { name: string; color: string | null } | null;
              licenseInfo: { spdxId: string | null } | null;
              latestRelease: { tagName: string; publishedAt: string | null } | null;
              defaultBranchRef: { target: { messageHeadline?: string } | null } | null;
            };
          }>;
        };
      };
    };

    const data: PageData = await runGraphql<PageData>(token, QUERY_STARS_PAGE, { cursor });
    if (!login) {
      login = data.viewer.login;
      footprints = fetchFootprints(token, login).catch(() => null);
    }
    const conn: PageData["viewer"]["starredRepositories"] = data.viewer.starredRepositories;

    for (const edge of conn.edges) {
      const n = edge.node;
      if (!n?.nameWithOwner) continue;
      repos.push({
        nameWithOwner: n.nameWithOwner,
        owner: n.owner.login,
        name: n.name,
        description: n.description,
        url: n.url,
        language: n.primaryLanguage?.name ?? null,
        languageColor: n.primaryLanguage?.color ?? null,
        stargazerCount: n.stargazerCount ?? 0,
        createdAt: n.createdAt,
        pushedAt: n.pushedAt,
        starredAt: edge.starredAt,
        isArchived: Boolean(n.isArchived),
        ogImageUrl: n.openGraphImageUrl,
        archivedAt: n.archivedAt,
        licenseSpdx: n.licenseInfo?.spdxId ?? null,
        latestReleaseTag: n.latestRelease?.tagName ?? null,
        latestReleaseAt: n.latestRelease?.publishedAt ?? null,
        lastCommitMsg: n.defaultBranchRef?.target?.messageHeadline ?? null,
        fork: null,
        prs: [],
        issues: [],
        aiSummary: null,
        decision: null,
        decidedAt: null,
      });
    }

    onPage?.(repos);
    if (!conn.pageInfo.hasNextPage) break;
    if (!conn.pageInfo.endCursor || conn.pageInfo.endCursor === cursor) throw new Error("Incomplete Star list");
    cursor = conn.pageInfo.endCursor;
  }

  if (login) {
    try {
      const fp = await footprints;
      if (!fp) return { login, repos };

      const forksMap = new Map<string, ForkRecord>();
      for (const f of fp.user?.repositories?.nodes ?? []) {
        if (f.parent?.nameWithOwner) {
          forksMap.set(f.parent.nameWithOwner, {
            createdAt: f.createdAt,
            pushedAt: f.pushedAt,
          });
        }
      }

      const prsMap = new Map<string, PrRecord[]>();
      for (const p of fp.prs?.nodes ?? []) {
        const key = p.repository?.nameWithOwner;
        if (!key || !p.title) continue;
        const arr = prsMap.get(key) ?? [];
        arr.push({ title: p.title, state: p.state || "OPEN", createdAt: p.createdAt || "" });
        prsMap.set(key, arr);
      }

      const issuesMap = new Map<string, IssueRecord[]>();
      for (const i of fp.issues?.nodes ?? []) {
        const key = i.repository?.nameWithOwner;
        if (!key || !i.title) continue;
        const arr = issuesMap.get(key) ?? [];
        arr.push({ title: i.title, state: i.state || "OPEN", createdAt: i.createdAt || "" });
        issuesMap.set(key, arr);
      }

      for (const r of repos) {
        r.fork = forksMap.get(r.nameWithOwner) ?? null;
        r.prs = prsMap.get(r.nameWithOwner) ?? [];
        r.issues = issuesMap.get(r.nameWithOwner) ?? [];
      }
    } catch {
      // Footprints are progressive enhancement; continue cleanly if search quota hit
    }
  }

  return { login, repos };
}

export async function fetchRepoCover(token: string, repo: RepoRecord) {
  const result = await runGraphql<{ repository: { openGraphImageUrl: string | null } }>(
    token,
    "query($owner:String!,$name:String!){repository(owner:$owner,name:$name){openGraphImageUrl}}",
    { owner: repo.owner, name: repo.name }
  );
  return result.repository.openGraphImageUrl;
}

export async function fetchReadmeExcerpt(
  token: string,
  owner: string,
  name: string
): Promise<string> {
  try {
    type ReadmeData = {
      repository: {
        readmeUpper: { text?: string } | null;
        readmeLower: { text?: string } | null;
      } | null;
    };
    const data = await runGraphql<ReadmeData>(token, QUERY_README, { owner, name });
    const raw =
      data.repository?.readmeUpper?.text || data.repository?.readmeLower?.text || "";
    const cleaned = raw
      .split("\n")
      .filter((line) => {
        const t = line.trim();
        return t && !t.startsWith("[![") && !t.startsWith("<img") && !t.startsWith("<p align");
      })
      .join("\n");
    return cleaned.slice(0, 1500);
  } catch {
    return "";
  }
}

export async function unstarReposBatch(
  token: string,
  repoIds: string[]
): Promise<{ succeeded: string[]; failed: string[] }> {
  const succeeded: string[] = [];
  const failed: string[] = [];

  for (const nwo of repoIds) {
    try {
      const resp = await fetch(`https://api.github.com/user/starred/${nwo}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
        },
      });
      if (resp.ok || resp.status === 404) {
        succeeded.push(nwo);
      } else {
        failed.push(nwo);
      }
    } catch {
      failed.push(nwo);
    }
  }

  return { succeeded, failed };
}
