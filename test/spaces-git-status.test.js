'use strict';

// Herdr draws a Space's ahead/behind counts from its own `git_status` token, and
// only while they are nonzero. The plugin took row two of a Spaces entry for the
// vendor logos, and the token went out with the branch it used to sit beside —
// so a Space with three commits to push looked exactly like one with none. The
// branch was right to go: a Space is picked by what is running in it. The counts
// are a different thing, a to-do rather than an identity, and an empty token
// costs no room. Row two names the built-in again, after the logos, unless
// `space_git_status = false` says otherwise; and a block written before this
// came back is recognised on start, so an upgrade refreshes it by itself.

const test = require('node:test');
const assert = require('node:assert/strict');

const config = require('../lib/config');
const managed = require('../lib/managed-config');
const identity = require('../lib/identity');

// The two rows of the block's `[ui.sidebar.spaces]` table, each the list of its
// entries: a `{ … }` cell or a bare `"token"` string.
function spacesRows(block) {
  const table = block.indexOf('[ui.sidebar.spaces]');
  assert.notEqual(table, -1, 'the block has no Spaces table');
  const open = block.indexOf('rows = [', table) + 'rows = ['.length - 1;
  let depth = 0;
  let close = -1;
  for (let at = open; at < block.length; at += 1) {
    if (block[at] === '[') depth += 1;
    else if (block[at] === ']' && --depth === 0) {
      close = at;
      break;
    }
  }
  assert.notEqual(close, -1, 'the Spaces rows never close');
  return block
    .slice(open + 1, close)
    .split(/\n\s*\],?\s*\n\s*\[/)
    .map((row) => [...row.matchAll(/\{[^{}]+\}|"[^"\s]+"/g)].map((entry) => entry[0]));
}

const isGitStatus = (entry) => entry.includes('git_status');
const names = (entries) => entries.some(isGitStatus);

test('row two ends with Herdr’s own git_status, and both rows still fit', () => {
  for (const variant of ['light', 'dark']) {
    const block = managed.sidebarBlock(variant);
    const [marks, logos] = spacesRows(block);
    assert.equal(names(marks), false, `${variant}: the name row gained a token`);
    const named = logos.filter(isGitStatus).length;
    assert.equal(named, 1, `${variant}: named ${named} times on the logo row`);
    assert.equal(logos.at(-1), '"git_status"', `${variant}: not the closing entry of row two`);
    assert.ok(marks.length <= 16 && logos.length <= 16, `${variant}: a row is over Herdr's ceiling`);
    assert.equal(managed.blockOverLimit(`${block}\n`), false, variant);
  }
});

test('the token carries no colour of its own', () => {
  // Herdr paints it green ahead and red behind, and a cell with an `fg` would
  // paint over that; the token takes fixed styles only, so it is a bare string.
  const last = spacesRows(managed.sidebarBlock('light'))[1].at(-1);
  assert.equal(last, '"git_status"');
});

test('space_git_status = false leaves the token out', () => {
  const before = config.spaceGitStatus;
  config.spaceGitStatus = false;
  try {
    const rows = spacesRows(managed.sidebarBlock('dark'));
    assert.equal(names(rows.flat()), false);
    assert.equal(managed.blockOverLimit(`${managed.sidebarBlock('dark')}\n`), false);
  } finally {
    config.spaceGitStatus = before;
  }
});

test('a block written before the token came back is stale; one written since is not', () => {
  // What 1.5.2 wrote: the same block without the token on the logo row.
  const before1252 = managed.sidebarBlock('dark').replace(/,\n    "git_status"/, '');
  assert.equal(before1252.includes('git_status'), false, 'the stand-in for the old block still names it');
  assert.equal(managed.spacesGitStatusStale(`${before1252}\n`), true);
  assert.equal(managed.spacesGitStatusStale(`${managed.sidebarBlock('dark')}\n`), false);
  assert.equal(managed.spacesGitStatusStale('[ui]\n'), false, 'no block, nothing to refresh');
  assert.equal(
    managed.spacesGitStatusStale(
      `${identity.markers('sidebar').start}\n[ui.sidebar.agents]\nrows = [["$logo"]]\n${identity.markers('sidebar').end}\n`,
    ),
    false,
    'a block with no Spaces table is not this check’s to judge',
  );
});

test('turning the setting off makes a block that still names the token stale', () => {
  const before = config.spaceGitStatus;
  const current = `${managed.sidebarBlock('dark')}\n`;
  const before1252 = current.replace(/,\n    "git_status"/, '');
  config.spaceGitStatus = false;
  try {
    assert.equal(managed.spacesGitStatusStale(current), true);
    assert.equal(managed.spacesGitStatusStale(before1252), false);
  } finally {
    config.spaceGitStatus = before;
  }
});

test('only the Spaces table is read', () => {
  // A token of that name in the Agents rows is not the one this is about.
  const before1252 = managed
    .sidebarBlock('dark')
    .replace(/,\n    "git_status"/, '')
    .replace('rows = [[', 'rows = [["git_status"], [');
  assert.equal(managed.spacesGitStatusStale(`${before1252}\n`), true);
});
