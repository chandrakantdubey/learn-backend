import os from 'node:os';
import assert from 'node:assert/strict';
assert.ok(Number(process.versions.node.split('.')[0])>=22,'Use Node 22 or later');
console.log(JSON.stringify({node:process.version,platform:os.platform(),arch:os.arch(),cwd:process.cwd()},null,2));
