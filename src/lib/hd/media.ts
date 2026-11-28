// ============================================================
// Hotspot Lagbe — GitHub repo API media hosting
// ------------------------------------------------------------
// PROJECT_RULES.md §3:
//   • Images and any other files are hosted in the OWNER's own
//     GitHub repository via the GitHub REST API.
//   • Repo / branch / folder / PAT are configured in the Master
//     Admin Panel → Media & Storage and LOADED FROM THE DATABASE
//     (db.mediaCfg in Firebase RTDB — never hardcoded).
//   • Uploaded files are served through jsDelivr CDN:
//       https://cdn.jsdelivr.net/gh/{owner}/{repo}@{branch}/{path}
//
// Upload flow (Git Data API — supports files far above the 1 MB
// Contents-API limit, up to the GitHub blob limit):
//   1 POST /git/blobs          -> blob sha (base64 content)
//   2 GET  /git/ref/heads/br   -> base commit sha
//   3 GET  /git/commits/sha    -> base tree sha
//   4 POST /git/trees          -> new tree (all staged files, ONE commit)
//   5 POST /git/commits        -> new commit
//   6 PATCH /git/refs/heads/br -> branch moves to the new commit
// ============================================================

export interface MediaCfg {
  repoOwner: string
  repoName: string
  branch: string
  basePath: string
  token: string
  updatedAt?: string
}

export interface MediaFile {
  name: string
  path: string
  size: number
  type: 'file' | 'dir'
  sha?: string
  jsDelivrUrl: string
  githubUrl: string
}

const GH_API = 'https://api.github.com'

function ghHeaders(token: string, acceptRaw = false): HeadersInit {
  const h: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: acceptRaw ? 'application/vnd.github.raw' : 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  }
  return h
}

export function jsDelivrUrl(cfg: MediaCfg, path: string): string {
  const p = path.replace(/^\/+/, '')
  return `https://cdn.jsdelivr.net/gh/${cfg.repoOwner}/${cfg.repoName}@${cfg.branch}/${p}`
}

export function githubUrl(cfg: MediaCfg, path: string): string {
  const p = path.replace(/^\/+/, '')
  return `https://github.com/${cfg.repoOwner}/${cfg.repoName}/blob/${cfg.branch}/${p}`
}

function safePart(name: string): string {
  const base = name.replace(/[^\w.\- ()]+/g, '_').replace(/\s+/g, '-').slice(0, 120)
  return base || 'file'
}

/** uploads/YYYYMM/thumb-<timestamp>-name.ext — timestamp keeps names unique */
export function remotePathFor(cfg: MediaCfg, fileName: string, at = new Date()): string {
  const ym = `${at.getFullYear()}${String(at.getMonth() + 1).padStart(2, '0')}`
  const stamp = `${ym}${String(at.getDate()).padStart(2, '0')}-${String(at.getHours()).padStart(2, '0')}${String(at.getMinutes()).padStart(2, '0')}${String(at.getSeconds()).padStart(2, '0')}`
  const dir = cfg.basePath ? `${cfg.basePath.replace(/^\/+|\/+$/g, '')}/${ym}` : ym
  return `${dir}/${stamp}-${safePart(fileName)}`
}

async function ghFetch(cfg: MediaCfg, path: string, init?: RequestInit, acceptRaw = false) {
  const res = await fetch(`${GH_API}${path}`, {
    ...init,
    headers: { ...ghHeaders(cfg.token, acceptRaw), ...(init?.headers ?? {}) },
  })
  return res
}

/** quick connectivity / permission test — GET the repo itself */
export async function ghTest(cfg: MediaCfg): Promise<{ ok: boolean; message: string; private?: boolean; defaultBranch?: string }> {
  try {
    const res = await ghFetch(cfg, `/repos/${cfg.repoOwner}/${cfg.repoName}`)
    if (res.status === 200) {
      const j = await res.json()
      const okPerm = await ghFetch(cfg, `/repos/${cfg.repoOwner}/${cfg.repoName}/git/ref/heads/${encodeURIComponent(cfg.branch)}`)
      if (okPerm.status === 200) return { ok: true, message: 'ok', private: !!j.private, defaultBranch: j.default_branch }
      if (okPerm.status === 404) return { ok: false, message: `branch_not_found:${cfg.branch}` }
      return { ok: false, message: `no_write_access(${okPerm.status})` }
    }
    if (res.status === 401) return { ok: false, message: 'invalid_token' }
    if (res.status === 404) return { ok: false, message: 'repo_not_found' }
    return { ok: false, message: `http_${res.status}` }
  } catch (e) {
    return { ok: false, message: `network:${String(e)}` }
  }
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => {
      const s = String(fr.result || '')
      resolve(s.includes(',') ? s.slice(s.indexOf(',') + 1) : s)
    }
    fr.onerror = () => reject(fr.error)
    fr.readAsDataURL(file)
  })
}

export interface UploadItem { file: File; path: string; status: 'pending' | 'uploading' | 'done' | 'error'; error?: string; url?: string }

/** Upload many files as ONE commit (atomic — partial failures roll back by not moving the ref). */
export async function ghUploadFiles(
  cfg: MediaCfg,
  files: File[],
  onItem?: (item: UploadItem) => void,
): Promise<{ ok: boolean; uploaded: MediaFile[]; message?: string }> {
  if (files.length === 0) return { ok: true, uploaded: [] }
  try {
    // 1) blobs (parallel)
    const staged: { path: string; sha: string }[] = []
    for (const f of files) {
      const path = remotePathFor(cfg, f.name)
      onItem?.({ file: f, path, status: 'uploading' })
      const b64 = await fileToBase64(f)
      const res = await ghFetch(cfg, `/repos/${cfg.repoOwner}/${cfg.repoName}/git/blobs`, {
        method: 'POST',
        body: JSON.stringify({ content: b64, encoding: 'base64' }),
      })
      if (res.status !== 201) {
        const j = await res.json().catch(() => ({}))
        const msg = j?.message || `blob_http_${res.status}`
        onItem?.({ file: f, path, status: 'error', error: msg })
        return { ok: false, uploaded: [], message: msg }
      }
      const j = await res.json()
      staged.push({ path, sha: j.sha })
    }

    // 2) branch head
    const refRes = await ghFetch(cfg, `/repos/${cfg.repoOwner}/${cfg.repoName}/git/ref/heads/${encodeURIComponent(cfg.branch)}`)
    if (refRes.status !== 200) {
      const msg = cfg.branch === 'main' || cfg.branch === 'master'
        ? `branch_not_found:${cfg.branch} — repo খালি হলে প্রথমে একটা ফাইল (যেমন README) কমিট করে branch তৈরি করুন`
        : `branch_not_found:${cfg.branch}`
      return { ok: false, uploaded: [], message: msg }
    }
    const refJson = await refRes.json()
    const baseCommitSha: string = refJson?.object?.sha
    if (!baseCommitSha) return { ok: false, uploaded: [], message: 'branch_has_no_commit' }

    // 3) base tree
    const commitRes = await ghFetch(cfg, `/repos/${cfg.repoOwner}/${cfg.repoName}/git/commits/${baseCommitSha}`)
    if (commitRes.status !== 200) return { ok: false, uploaded: [], message: `commit_http_${commitRes.status}` }
    const baseTreeSha: string = (await commitRes.json()).tree?.sha

    // 4) new tree with every staged file (base_tree keeps the rest of the repo intact)
    const treeRes = await ghFetch(cfg, `/repos/${cfg.repoOwner}/${cfg.repoName}/git/trees`, {
      method: 'POST',
      body: JSON.stringify({
        base_tree: baseTreeSha,
        tree: staged.map(s => ({ path: s.path, mode: '100644', type: 'blob', sha: s.sha })),
      }),
    })
    if (treeRes.status !== 201) {
      const j = await treeRes.json().catch(() => ({}))
      return { ok: false, uploaded: [], message: j?.message || `tree_http_${treeRes.status}` }
    }
    const newTreeSha: string = (await treeRes.json()).sha

    // 5) commit
    const commitRes2 = await ghFetch(cfg, `/repos/${cfg.repoOwner}/${cfg.repoName}/git/commits`, {
      method: 'POST',
      body: JSON.stringify({
        message: `Hotspot Lagbe media upload — ${staged.length} file(s) [auto via Admin Panel]`,
        tree: newTreeSha,
        parents: [baseCommitSha],
      }),
    })
    if (commitRes2.status !== 201) return { ok: false, uploaded: [], message: `commit_http_${commitRes2.status}` }
    const newCommitSha: string = (await commitRes2.json()).sha

    // 6) move the branch (fast-forward only)
    const refRes2 = await ghFetch(cfg, `/repos/${cfg.repoOwner}/${cfg.repoName}/git/refs/heads/${encodeURIComponent(cfg.branch)}`, {
      method: 'PATCH',
      body: JSON.stringify({ sha: newCommitSha, force: false }),
    })
    if (refRes2.status !== 200) return { ok: false, uploaded: [], message: `ref_http_${refRes2.status}` }

    const uploaded: MediaFile[] = staged.map(s => ({
      name: s.path.split('/').pop() || s.path,
      path: s.path,
      size: 0,
      type: 'file',
      jsDelivrUrl: jsDelivrUrl(cfg, s.path),
      githubUrl: githubUrl(cfg, s.path),
    }))
    for (const item of uploaded) onItem?.({ file: new File([], item.name), path: item.path, status: 'done', url: item.jsDelivrUrl })
    return { ok: true, uploaded }
  } catch (e) {
    return { ok: false, uploaded: [], message: `network:${String(e)}` }
  }
}

/** list files in the configured folder (GitHub Contents API) */
export async function ghList(cfg: MediaCfg): Promise<{ ok: boolean; files: MediaFile[]; message?: string }> {
  try {
    const dir = cfg.basePath.replace(/^\/+|\/+$/g, '')
    const res = await ghFetch(cfg, `/repos/${cfg.repoOwner}/${cfg.repoName}/contents/${dir}?ref=${encodeURIComponent(cfg.branch)}`)
    if (res.status === 404) return { ok: true, files: [] } // empty folder = nothing uploaded yet
    if (res.status !== 200) return { ok: false, files: [], message: `http_${res.status}` }
    const j = await res.json()
    if (!Array.isArray(j)) return { ok: true, files: [] }
    const files: MediaFile[] = j
      .filter((x: any) => x.type === 'file')
      .map((x: any) => ({
        name: x.name,
        path: x.path,
        size: x.size ?? 0,
        type: 'file' as const,
        sha: x.sha,
        jsDelivrUrl: jsDelivrUrl(cfg, x.path),
        githubUrl: githubUrl(cfg, x.path),
      }))
      .sort((a: MediaFile, b: MediaFile) => (a.path < b.path ? 1 : -1))
    return { ok: true, files }
  } catch (e) {
    return { ok: false, files: [], message: `network:${String(e)}` }
  }
}

/** delete one file (Contents API needs the file sha) */
export async function ghDelete(cfg: MediaCfg, file: MediaFile): Promise<{ ok: boolean; message?: string }> {
  try {
    if (!file.sha) {
      const res = await ghFetch(cfg, `/repos/${cfg.repoOwner}/${cfg.repoName}/contents/${encodeURIComponent(file.path).replace(/%2F/g, '/')}?ref=${encodeURIComponent(cfg.branch)}`)
      if (res.status !== 200) return { ok: false, message: `http_${res.status}` }
      file.sha = (await res.json()).sha
    }
    const res = await ghFetch(cfg, `/repos/${cfg.repoOwner}/${cfg.repoName}/contents/${encodeURIComponent(file.path).replace(/%2F/g, '/')}`, {
      method: 'DELETE',
      body: JSON.stringify({
        message: `Hotspot Lagbe media delete — ${file.name} [auto via Admin Panel]`,
        sha: file.sha,
        branch: cfg.branch,
      }),
    })
    if (res.status === 200) return { ok: true }
    const j = await res.json().catch(() => ({}))
    return { ok: false, message: j?.message || `http_${res.status}` }
  } catch (e) {
    return { ok: false, message: `network:${String(e)}` }
  }
}
