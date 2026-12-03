const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);
const count = value => Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;

export function selectSpotlight(repos, user) {
  return repos.filter(repo => repo.name && !repo.isFork && !repo.isArchived &&
    !repo.isPrivate && !repo.private && repo.name.toLowerCase() !== user.toLowerCase())
    .sort((a, b) => count(b.stars) - count(a.stars) ||
      (b.pushedAt || '').localeCompare(a.pushedAt || '') || a.name.localeCompare(b.name))[0] ?? null;
}

export function renderProjectSpotlight(repos, user) {
  const repo = selectSpotlight(repos, user);
  if (!repo) return 'No public projects to spotlight yet. Check back after the next profile refresh.';

  const url = `https://github.com/${encodeURIComponent(user)}/${encodeURIComponent(repo.name)}`;
  const language = repo.primaryLanguage;
  const color = /^#[\da-f]{6}$/i.test(language?.color || '') ? language.color.slice(1) : '8b949e';
  const label = (language?.name || 'Language not specified').replaceAll('-', '--').replaceAll('_', '__');
  const badge = `https://img.shields.io/badge/${encodeURIComponent(label)}-${color}?style=flat-square`;
  const stars = count(repo.stars), forks = count(repo.forks);
  const pushed = new Date(repo.pushedAt || NaN);
  const date = Number.isNaN(pushed.getTime()) ? 'Not available' : pushed.toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'
  });

  return `<table>
  <tr><td>
    <h3><a href="${url}">${escapeHtml(repo.name)}</a></h3>
    <p>${escapeHtml(repo.description?.trim() || 'Explore the repository for code, setup instructions, and project details.')}</p>
    <p><img src="${badge}" alt="${escapeHtml(language?.name || 'Language not specified')}"/> &nbsp; <a href="${url}/stargazers">⭐ ${stars} star${stars === 1 ? '' : 's'}</a> &nbsp; <a href="${url}/forks">🍴 ${forks} fork${forks === 1 ? '' : 's'}</a></p>
    <p><a href="${url}">Explore repository →</a> · Last pushed: <strong>${date}</strong></p>
  </td></tr>
</table>
<sub>Most-starred active public project; ties use the latest push. Refreshes automatically every six hours.</sub>`;
}
