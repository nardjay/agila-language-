'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { freshFS, interp } = require('./helpers.js');

const VFS = interp.VFS;

test.beforeEach(() => freshFS({}, ['/lib', '/lib/sub']));

test('createFile/createFolder reject invalid names', () => {
  assert.equal(VFS.createFile('/lib/a.agila', ''), true);
  assert.equal(VFS.createFile('/lib/a.agila', ''), false, 'duplicate');
  assert.equal(VFS.createFile('/lib/../evil.agila', ''), false, 'traversal');
  assert.equal(VFS.createFile('/nope/a.agila', ''), false, 'missing folder');
  assert.equal(VFS.createFolder('/lib'), false, 'duplicate folder');
  assert.equal(VFS.createFolder('/lib/ok'), true);
});

test('find/parent/basename walk the tree safely', () => {
  VFS.createFile('/lib/a.agila', 'x');
  assert.equal(VFS.find('/lib/a.agila').content, 'x');
  assert.equal(VFS.find('/lib'), VFS.parent('/lib/a.agila'));
  assert.equal(VFS.basename('/lib/a.agila'), 'a.agila');
  assert.equal(VFS.find('/lib/../../etc/passwd'), null);
  assert.equal(VFS.find(null), null);
});

test('rename refuses separators and duplicates', () => {
  VFS.createFile('/lib/a.agila', '');
  VFS.createFile('/lib/b.agila', '');
  assert.equal(VFS.rename('/lib/a.agila', 'c.agila'), true);
  assert.equal(VFS.rename('/lib/c.agila', 'b.agila'), false);
  assert.equal(VFS.rename('/lib/c.agila', 'x/y'), false);
  assert.equal(VFS.rename('/lib/c.agila', '..'), false);
});

test('serialize/deserialize round-trips and validates', () => {
  VFS.createFile('/lib/a.agila', 'hello');
  const json = VFS.serialize();
  const fresh = new interp.VirtualFS();
  assert.equal(fresh.deserialize(json), true);
  assert.equal(fresh.read('/lib/a.agila'), 'hello');
});

test('deserialize rejects malformed trees instead of loading them', () => {
  const fresh = new interp.VirtualFS();
  const bad = [
    '{"name":"","type":"file","content":"x"}',                                    // root must be a folder
    '{"name":"","type":"folder","children":[{"name":"a","type":"file"}]}',         // file without content
    '{"name":"","type":"folder","children":[{"name":"..","type":"file","content":""}]}', // bad name
    '{"name":"","type":"folder","children":[{"name":"a","type":"file","content":""},{"name":"a","type":"file","content":""}]}', // duplicates
    'not json',
  ];
  for (const json of bad) assert.equal(fresh.deserialize(json), false, json);
  assert.equal(fresh.tree.children.length, 0, 'a rejected tree must not be partially applied');
});

test('deserialize keeps the previous tree when validation fails', () => {
  VFS.createFile('/keep.agila', 'keep me');
  assert.equal(VFS.deserialize('garbage'), false);
  assert.equal(VFS.read('/keep.agila'), 'keep me');
});
