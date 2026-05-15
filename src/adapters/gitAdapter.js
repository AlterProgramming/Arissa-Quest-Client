import { runLocalCommand } from './processAdapter.js';
import { resolveWorkspaceTarget } from './workspaceAdapter.js';

export async function getGitStatus(workspaceRoot, input = {}) {
  const workspace = await resolveWorkspaceTarget(workspaceRoot, input);
  const cwd = workspace.targetPath;

  const [repoRootResult, statusResult] = await Promise.all([
    runLocalCommand('git', ['rev-parse', '--show-toplevel'], { cwd }),
    runLocalCommand('git', ['status', '--porcelain=1', '--branch'], { cwd }),
  ]);

  const status = parseGitStatus(statusResult.stdout);

  return {
    workspace,
    repoRoot: repoRootResult.stdout.trim(),
    branch: status.branch,
    tracking: status.tracking,
    ahead: status.ahead,
    behind: status.behind,
    detached: status.detached,
    isClean: status.entries.length === 0,
    entries: status.entries,
    rawBranch: status.rawBranch,
    durationMs: Math.max(repoRootResult.durationMs, statusResult.durationMs),
  };
}

function parseGitStatus(output) {
  const lines = String(output ?? '')
    .split(/\r?\n/)
    .filter(Boolean);

  const branchLine = lines.find((line) => line.startsWith('## ')) ?? '## unknown';
  const entries = lines
    .filter((line) => !line.startsWith('## '))
    .map((line) => parseGitEntry(line));

  const rawBranch = branchLine.slice(3);
  const trackingSplit = rawBranch.split('...');
  const branchToken = trackingSplit[0].split(' [')[0].trim();
  const branch = branchToken.replace(/^No commits yet on /, '') || 'unknown';
  const tracking = trackingSplit[1]
    ? trackingSplit[1].split(' [')[0].trim()
    : null;

  return {
    rawBranch,
    branch,
    tracking,
    ahead: extractDirectionalCount(rawBranch, 'ahead'),
    behind: extractDirectionalCount(rawBranch, 'behind'),
    detached: rawBranch.includes('HEAD (') || rawBranch.startsWith('HEAD '),
    entries,
  };
}

function parseGitEntry(line) {
  const statusCode = line.slice(0, 2);
  const pathText = line.slice(3).trim();
  const [fromPath, toPath] = pathText.includes(' -> ')
    ? pathText.split(' -> ')
    : [pathText, null];

  return {
    status: statusCode,
    path: toPath ?? fromPath,
    previousPath: toPath ? fromPath : null,
  };
}

function extractDirectionalCount(branchLine, direction) {
  const match = branchLine.match(new RegExp(`${direction} (\\d+)`));
  return match ? Number.parseInt(match[1], 10) : 0;
}
