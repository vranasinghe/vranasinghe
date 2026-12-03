import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, writeFile, mkdir, mkdtemp, rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {resolve, join, sep} from 'node:path';
import {selectSpotlight, renderProjectSpotlight} from '../scripts/lib/spotlight.mjs';

test('selects the most-starred original public project without mutating input', () => {
  const repos = [
    {name:'profile', stars:100},
    {name:'fork', stars:90, isFork:true},
    {name:'archive', stars:80, isArchived:true},
    {name:'private', stars:70, isPrivate:true},
    {name:'winner', stars:5},
    {name:'latest', stars:1, pushedAt:'2026-12-03T00:00:00Z'}
  ];
  const original = structuredClone(repos);
  assert.equal(selectSpotlight(repos, 'PROFILE').name, 'winner');
  assert.deepEqual(repos, original);
});

test('breaks star ties by latest push, then repository name', () => {
  const older = {name:'older', stars:0, pushedAt:'2026-12-01T00:00:00Z'};
  const recent = {name:'recent', stars:0, pushedAt:'2026-12-02T00:00:00Z'};
  assert.equal(selectSpotlight([older, recent], 'profile').name, 'recent');
  assert.equal(selectSpotlight([{name:'z'}, {name:'a'}], 'profile').name, 'a');
});

test('renders real project details with safe HTML and a canonical repository link', () => {
  const html = renderProjectSpotlight([{
    name:'project', url:'javascript:alert(1)', description:'Build <tools> & "tests"',
    stars:2, forks:1, primaryLanguage:{name:'C++', color:'#f34b7d'},
    pushedAt:'2026-12-02T23:00:00Z'
  }], 'profile');
  assert.match(html, /https:\/\/github\.com\/profile\/project/);
  assert.match(html, /Build &lt;tools&gt; &amp; &quot;tests&quot;/);
  assert.match(html, /C%2B%2B-f34b7d/);
  assert.match(html, /2 stars/);
  assert.match(html, /1 fork<\/a>/);
  assert.match(html, /Dec 2, 2026/);
  assert.doesNotMatch(html, /javascript:/);
});

test('handles missing project details and an empty eligible list', () => {
  assert.equal(selectSpotlight([], 'profile'), null);
  assert.match(renderProjectSpotlight([{name:'fork', isFork:true}], 'profile'), /No public projects/);
  const html = renderProjectSpotlight([{name:'minimal', pushedAt:'invalid'}], 'profile');
  assert.match(html, /Explore the repository for code/);
  assert.match(html, /Language not specified/);
  assert.match(html, /0 stars/);
  assert.match(html, /Not available/);
});

test('README updater refreshes the spotlight, preserves surrounding content, and is idempotent', async () => {
  await mkdir('.cache', {recursive:true});
  const dir = await mkdtemp(resolve('.cache', 'spotlight-test-'));
  try {
    const initial = 'Before\n<!-- PROJECT-SPOTLIGHT:START -->\nOld\n<!-- PROJECT-SPOTLIGHT:END -->\nAfter\n' +
      '<!-- RECENT-REPOS:START --><!-- RECENT-REPOS:END -->\n' +
      '<!-- ACTIVITY:START --><!-- ACTIVITY:END -->\n' +
      '<!-- FOLLOWERS-BADGE:START -->FOLLOWERS-0-00aaff<!-- FOLLOWERS-BADGE:END -->\n' +
      '<!-- REPOS-BADGE:START -->REPOS-0-00aaff<!-- REPOS-BADGE:END -->\n';
    await writeFile(join(dir, 'README.md'), initial);
    await mkdir(join(dir, '.cache'));
    const fixture = {followers:0, repoCount:1, events:[], repos:[{name:'first', stars:1}]};
    const dataFile = join(dir, '.cache', 'profile-data.json');
    await writeFile(dataFile, JSON.stringify(fixture));
    const update = () => execFileSync(process.execPath, [resolve('scripts/update-readme.mjs')], {cwd:dir});
    update();
    const first = await readFile(join(dir, 'README.md'), 'utf8');
    assert.match(first, /^Before\n<!-- PROJECT-SPOTLIGHT:START -->/);
    assert.match(first, /<!-- PROJECT-SPOTLIGHT:END -->\nAfter\n/);
    assert.match(first, />first<\/a>/);
    update();
    assert.equal(await readFile(join(dir, 'README.md'), 'utf8'), first);
    fixture.repos.push({name:'new-winner', stars:2});
    await writeFile(dataFile, JSON.stringify(fixture));
    update();
    assert.match(await readFile(join(dir, 'README.md'), 'utf8'), />new-winner<\/a>/);
  } finally {
    assert.ok(dir.startsWith(resolve('.cache') + sep));
    await rm(dir, {recursive:true, force:true});
  }
});
