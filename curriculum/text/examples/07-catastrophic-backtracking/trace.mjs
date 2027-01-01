// A tiny backtracking matcher for /^(a+)+b/ that counts its work.
// Each matcher takes the input, a position, and a continuation k(end) that tries the rest of the pattern.
import assert from 'node:assert/strict';

function run(input) {
  let steps = 0; // every time a+ hands a candidate end position to the rest of the pattern
  const splits = []; // every sequence of groups that reached the final 'b' test
  const current = [];

  // a+ is greedy: take the longest run of 'a', then give characters back one at a time.
  const aPlus = (i, k) => {
    let longest = i;
    while (input[longest] === 'a') longest++;
    for (let end = longest; end > i; end--) {
      steps++;
      current.push(input.slice(i, end));
      if (k(end)) return true;
      current.pop();
    }
    return false;
  };

  // (a+)+ is greedy too: after one group, try another group before trying to continue.
  const group = (i, k) => aPlus(i, (end) => group(end, k) || k(end));

  const tail = (end) => {
    splits.push(current.join('|')); // the groups chosen so far, then test the literal 'b'
    return input[end] === 'b';
  };
  const matched = group(0, tail);
  return { matched, steps, splits };
}

// Input "aaac": the pattern cannot match, so the engine tries every sequence of groups that fits in "aaa".
const small = run('aaac');
console.log('group sequences tried for "aaac":');
for (const s of small.splits) console.log('  ' + s);
assert.equal(small.matched, false);
assert.deepEqual(small.splits, ['aaa', 'aa|a', 'aa', 'a|aa', 'a|a|a', 'a|a', 'a']);

// One more 'a' doubles the number of sequences and roughly doubles the steps.
const counts = [];
for (let n = 4; n <= 16; n += 4) counts.push([n, run('a'.repeat(n) + 'c')]);
for (const [n, r] of counts) console.log(`n=${n}: ${r.splits.length} sequences, ${r.steps} steps`);
for (const [n, r] of counts) assert.equal(r.splits.length, 2 ** n - 1); // every composition of every m <= n
for (let i = 1; i < counts.length; i++) {
  const ratio = counts[i][1].steps / counts[i - 1][1].steps;
  assert.ok(ratio > 14 && ratio < 18, `4 more characters should multiply the work by about 16, got ${ratio}`);
}
console.log('ok');
