# 12 — Launching Your Career

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md) · [Module projects](../projects/12-launching-your-career.md) · [Runnable example](../labs/foundations/12-algorithms.mjs)

117 lessons. Each lesson includes its explanation, worked example, result, deeper understanding, a practice problem with solution, and any associated project material. Use a disposable lab; **My notes** is for your own observations.

### Lesson 501

**Intro**

**Explanation.** Backend interviews assess problem solving, communication, correctness and trade-offs as well as syntax.

**Practice / apply.** Practice explaining assumptions, edge cases, complexity and tests before coding.

#### Worked example

```text
Interview approach: clarify contract → brute force → invariant/data structure → optimized implementation → tests → complexity.
```

**Expected result / takeaway:** Explain why the code works, not just what algorithm name you recognize.

#### Deeper understanding

Interview preparation rewards explaining assumptions and correctness, not memorizing a solution.

#### Practice problem and solution

**Problem:** How begin an ambiguous array problem?

<details>
<summary>Show solution</summary>

Ask about input constraints, duplicates, empty input and required output; write examples before code.

</details>

**My notes:**

## Data Structures and Algorithms

### Lesson 502

**Welcome**

**Explanation.** Data structures organize state; algorithms transform it. Select structures by operations, constraints and complexity rather than familiarity.

**Practice / apply.** Compare lookup, insertion and traversal for array, map and tree.

#### Worked example

```text
Array for indexed access; Map for identity lookup; Queue for FIFO work; Heap for priority; Graph for relationships.
```

**Expected result / takeaway:** Select by required operations, not familiarity with a structure.

#### Deeper understanding

Select structures by workload and operations; asymptotic cost is only one factor.

#### Practice problem and solution

**Problem:** Which structure for frequent membership checks?

<details>
<summary>Show solution</summary>

Set, with expected efficient lookup; consider memory overhead.

</details>

**My notes:**

### Lesson 503

**Mission: Save the Dinosaurs**

**Explanation.** Treat the dinosaur theme as a practice domain; translate narrative into inputs, outputs and invariants.

**Practice / apply.** Define a toy population dataset and one measurable query.

#### Worked example

```text
Dinosaur dataset: ages [8,2,5], friendships A-B and B-C. Tasks: age range, first unique age, connectivity.
```

**Expected result / takeaway:** Translate story into precise inputs, outputs and edge cases.

#### Deeper understanding

Translate a narrative problem into a precise mathematical contract.

#### Practice problem and solution

**Problem:** Given ages [5,2,5], define age range as min/max.

<details>
<summary>Show solution</summary>

{min:2,max:5}; explicitly decide empty input result.

</details>

**My notes:**

### Lesson 504

**Big O Notation**

**Explanation.** Big O describes asymptotic growth as input size increases; ignore constant factors for the bound, but benchmark actual performance separately.

**Practice / apply.** Compare a linear loop O(n) and nested independent loops O(n²).

#### Worked example

```js
let count=0;for(let i=0;i<5;i++)for(let j=0;j<5;j++)count++;console.log(count);
```

**Expected result / takeaway:** 25 iterations; independent nested loops over n items are O(n²).

#### 1. Problem-solving method and complexity

For every problem: clarify inputs and outputs, state constraints, show a small example, propose a straightforward solution, identify bottlenecks, choose a better data structure or invariant, implement and test. Complexity describes growth with input size, not exact runtime. Distinguish worst-case, expected and amortized bounds; report auxiliary memory including recursion stack.

| Structure / algorithm | Typical useful bound | Caveat |
| --- | --- | --- |
| Array index | O(1) | Middle insertion/removal O(n) |
| Hash map / Set | Expected O(1) lookup | Hash/implementation assumptions |
| Stack / deque | O(1) end operation | Array shift is generally O(n) |
| Linked list | O(1) insertion given node | Search O(n) |
| Balanced BST | O(log n) lookup | Unbalanced O(n) |
| Binary heap | O(log n) push/pop | Peek O(1), heapify O(n) |
| BFS / DFS | O(V+E) | Adjacency list + visited set |
| Merge sort | O(n log n) | O(n) auxiliary array |
| Binary search | O(log n) | Monotonic/sorted search space |

Example: a loop over n items nested inside another independent n loop takes O(n²). A loop halving n each iteration takes O(log n). Two independent arrays of lengths n and m require O(n+m) for scanning both, not necessarily O(n). Avoid reducing complexity mechanically when the actual number of loop iterations depends on input.

#### Deeper understanding

Big O upper-bounds growth; worst-case and expected complexity are different assumptions.

#### Practice problem and solution

**Problem:** Simplify 5n²+3n+100.

<details>
<summary>Show solution</summary>

O(n²); the quadratic term dominates asymptotically.

</details>

**My notes:**

### Lesson 505

**Challenge: Time Complexity Analysis**

**Explanation.** Analyze loops by iteration counts, including dependent loops and early termination. Distinguish worst, average and best cases.

**Practice / apply.** Analyze a loop that halves n and one that visits every pair.

#### Worked example

```js
let steps=0;for(let n=16;n>1;n=Math.floor(n/2))steps++;console.log(steps);
```

**Expected result / takeaway:** 4 iterations; halving gives O(log n). Compare with an n-item scan.

#### Deeper understanding

Dependent loops may not multiply naïvely.

#### Practice problem and solution

**Problem:** Outer n iterations, inner i iterations: total?

<details>
<summary>Show solution</summary>

n(n-1)/2, hence O(n²).

</details>

**My notes:**

### Lesson 506

**Space Complexity**

**Explanation.** Space complexity measures auxiliary memory as input grows, including recursion stack. Input storage is often excluded when reporting auxiliary space.

**Practice / apply.** Compare in-place reversal with allocating a copied array.

#### Worked example

```js
const a=[1,2,3];const copy=[...a].reverse();console.log(a,copy);
```

**Expected result / takeaway:** Copy uses O(n) auxiliary space; in-place reverse can use O(1) extra space.

#### Deeper understanding

Space includes auxiliary arrays and recursion stack, not just local variables.

#### Practice problem and solution

**Problem:** Reverse a copied array of n elements: auxiliary space?

<details>
<summary>Show solution</summary>

O(n); in-place reversal needs O(1) extra excluding input.

</details>

**My notes:**

### Lesson 507

**Big O Simplification Rules**

**Explanation.** Drop constant factors and lower-order terms for asymptotic bounds; use separate variables for independent input sizes.

**Practice / apply.** Simplify 3n²+10n+7 and O(n+m) without assuming n=m.

#### Worked example

```text
3n²+10n+7 → O(n²); 2n+3m → O(n+m); n log n+n → O(n log n).
```

**Expected result / takeaway:** Drop constants/lower-order terms, but do not merge independent input sizes.

#### Deeper understanding

Independent sizes must remain independent in complexity expressions.

#### Practice problem and solution

**Problem:** One scan of n records and another of m records.

<details>
<summary>Show solution</summary>

O(n+m), not necessarily O(n).

</details>

**My notes:**

### Lesson 508

**Arrays**

**Explanation.** Arrays support indexed access O(1); insertion/removal in the middle often shifts elements O(n). Dynamic arrays append amortized O(1).

**Practice / apply.** Compare push, pop, shift and random index lookup.

#### Worked example

```js
const a=[10,20,30];a.push(40);console.log(a[1],a.pop(),a);
```

**Expected result / takeaway:** 20,40,[10,20,30]. Indexing O(1), append amortized O(1), middle insertion may shift items.

#### Deeper understanding

Arrays have efficient index access but shifting elements can cost linear time.

#### Practice problem and solution

**Problem:** Why avoid repeated shift for a large queue?

<details>
<summary>Show solution</summary>

It may move/reindex elements each time; use a head index or deque.

</details>

**My notes:**

### Lesson 509

**Challenge: Dinosaur Age Range**

**Explanation.** A range over ages may be computed in one pass if it means min/max; clarify the problem's exact meaning before selecting an algorithm.

**Practice / apply.** Track min and max in a loop; test empty input and equal ages.

#### Worked example

```js
function ageRange(a){if(!a.length)return null;let min=a[0],max=a[0];for(const x of a){min=Math.min(min,x);max=Math.max(max,x);}return {min,max};}console.log(ageRange([8,2,5]));
```

**Expected result / takeaway:** {min:2,max:8}; O(n) time and O(1) extra space, empty input returns null.

#### Deeper understanding

Single-pass extrema maintain min/max invariant after each element.

#### Practice problem and solution

**Problem:** Find range of [-4,-8,-2].

<details>
<summary>Show solution</summary>

min=-8, max=-2; initialize from first value rather than zero.

</details>

**My notes:**

### Lesson 510

**Strings**

**Explanation.** Strings are immutable in JS and indexing uses UTF-16 code units; Unicode grapheme handling may need additional logic.

**Practice / apply.** Compare length, spread iteration and normalization for non-ASCII text.

#### Worked example

```js
const s='A🌷';console.log(s.length,[...s].length);
```

**Expected result / takeaway:** 3 UTF-16 code units, 2 code points. Neither necessarily counts user-perceived graphemes.

#### Deeper understanding

JS strings are UTF-16; code units differ from code points and graphemes.

#### Practice problem and solution

**Problem:** Why is '🌷'.length 2?

<details>
<summary>Show solution</summary>

The emoji uses a surrogate pair; spread iterates one code point.

</details>

**My notes:**

### Lesson 511

**Challenge: Palindromes**

**Explanation.** A palindrome reads identically in both directions under a defined normalization policy. Two pointers avoid allocating a reversed copy after normalization.

**Practice / apply.** Test empty string, punctuation, mixed case and Unicode assumptions.

#### Worked example

```js
function palindrome(s){s=s.toLowerCase().replace(/[^a-z0-9]/g,'');for(let l=0,r=s.length-1;l<r;l++,r--)if(s[l]!==s[r])return false;return true;}console.log(palindrome('A man, a plan, a canal: Panama!'));
```

**Expected result / takeaway:** true under explicit ASCII normalization; O(n) time, normalization allocates O(n).

#### Deeper understanding

Palindrome normalization depends on contract.

#### Practice problem and solution

**Problem:** Does 'A,b,a' pass ignoring case/punctuation?

<details>
<summary>Show solution</summary>

Yes; normalized aba. Without normalization it may fail.

</details>

**My notes:**

### Lesson 512

**Intro to Sorting and Searching Algorithms**

**Explanation.** Sorting orders values; searching locates targets. Sorted data enables binary search but sorting itself has a cost.

**Practice / apply.** Compare repeated linear scans with sort-once plus repeated binary search.

#### Worked example

```js
const a=[4,1,3];console.log(a.includes(3),[...a].sort((x,y)=>x-y));
```

**Expected result / takeaway:** true and [1,3,4]. Linear search requires no ordering; binary search requires sorted/monotonic input.

#### Deeper understanding

Sorting may be justified when many subsequent searches use the same dataset.

#### Practice problem and solution

**Problem:** Compare q linear scans vs sort plus q binary searches.

<details>
<summary>Show solution</summary>

O(qn) vs O(n log n+q log n); weigh updates and memory.

</details>

**My notes:**

### Lesson 513

**Bubble Sort**

**Explanation.** Bubble sort repeatedly swaps adjacent out-of-order elements; average/worst O(n²), best O(n) with early stop, stable if equal items are not swapped.

**Practice / apply.** Trace [4,2,3,1] and count swaps.

#### Worked example

```js
function bubbleSort(a){a=[...a];for(let end=a.length-1;end>0;end--){let moved=false;for(let i=0;i<end;i++)if(a[i]>a[i+1]){[a[i],a[i+1]]=[a[i+1],a[i]];moved=true;}if(!moved)break;}return a;}console.log(bubbleSort([4,1,3,1]));
```

**Expected result / takeaway:** [1,1,3,4]; worst O(n²), early-exit best O(n), copy uses O(n) extra space.

#### Deeper understanding

Bubble sort swaps adjacent inversions, preserving stability when equals aren't swapped.

#### Practice problem and solution

**Problem:** Trace first pass [3,2,1].

<details>
<summary>Show solution</summary>

[2,1,3]; largest moves to end.

</details>

**My notes:**

### Lesson 514

**Detour: Recursion**

**Explanation.** Recursion solves a problem by reducing it to smaller instances with a terminating base case. Stack depth contributes to space.

**Practice / apply.** Implement factorial for bounded nonnegative input and identify the base case.

#### Worked example

```js
function factorial(n){if(!Number.isInteger(n)||n<0||n>18)throw Error('Expected integer 0..18');return n<=1?1:n*factorial(n-1);}console.log(factorial(5));
```

**Expected result / takeaway:** 120; recursion must reach base case. O(n) call-stack space (within bounded example).

#### Deeper understanding

Recursion requires progress and base case; stack depth matters.

#### Practice problem and solution

**Problem:** What is factorial(0)?

<details>
<summary>Show solution</summary>

1; base case must stop recursion there.

</details>

**My notes:**

### Lesson 515

**Merge Sort**

**Explanation.** Merge sort recursively splits and merges sorted halves in O(n log n) time; array implementations usually use O(n) auxiliary space.

**Practice / apply.** Merge [1,4] and [2,3]; explain stable tie handling.

#### Worked example

```js
function mergeSort(a){if(a.length<2)return [...a];const m=Math.floor(a.length/2),l=mergeSort(a.slice(0,m)),r=mergeSort(a.slice(m));let i=0,j=0,out=[];while(i<l.length&&j<r.length)out.push(l[i]<=r[j]?l[i++]:r[j++]);return out.concat(l.slice(i),r.slice(j));}console.log(mergeSort([4,1,3,1]));
```

**Expected result / takeaway:** [1,1,3,4]; O(n log n) time and O(n) peak auxiliary array storage, plus recursion stack.

#### 2. Arrays, strings, sorting and searching

All JavaScript examples below are original practice implementations, not copied Scrimba challenge answers. Use Node's built-in test/assert modules to verify them. For numeric arrays, assume finite numbers; for string exercises, use the explicitly specified normalization policy.

```js
// algorithms.mjs
export function ageRange(xs) {
  if (!xs.length) return null;
  let min=xs[0], max=xs[0];
  for (const x of xs) { if (x<min) min=x; if (x>max) max=x; }
  return { min,max };
}
export function palindrome(text) {
  const s = [...text.toLowerCase().replace(/[^a-z0-9]/g,'')];
  for (let l=0,r=s.length-1;l<r;l++,r--) if (s[l]!==s[r]) return false;
  return true;
}
export function bubbleSort(input) {
  const a=[...input];
  for (let end=a.length-1;end>0;end--) {
    let swapped=false;
    for (let i=0;i<end;i++) {
      if (a[i]>a[i+1]) { [a[i],a[i+1]]=[a[i+1],a[i]]; swapped=true; }
    }
    if (!swapped) break;
  }
  return a;
}
export function mergeSort(a) {
  if (a.length<2) return [...a];
  const mid=Math.floor(a.length/2);
  const left=mergeSort(a.slice(0,mid)), right=mergeSort(a.slice(mid));
  let i=0,j=0; const out=[];
  while(i<left.length && j<right.length)
    out.push(left[i]<=right[j]?left[i++]:right[j++]);
  return out.concat(left.slice(i),right.slice(j));
}
export function linearSearch(a,target) {
  for(let i=0;i<a.length;i++) if(a[i]===target) return i;
  return -1;
}
export function lowerBound(a,target) {
  let l=0,r=a.length; // answer belongs to [l,r]
  while(l<r) {
    const m=l+Math.floor((r-l)/2);
    if(a[m]<target) l=m+1; else r=m;
  }
  return l;
}
export function upperBound(a,target) {
  let l=0,r=a.length;
  while(l<r) {
    const m=l+Math.floor((r-l)/2);
    if(a[m]<=target) l=m+1; else r=m;
  }
  return l;
}
export function binarySearch(a,target) {
  const i=lowerBound(a,target);
  return i<a.length && a[i]===target ? i : -1;
}
```

Bubble sort maintains the invariant that the suffix after end is sorted and final. Merge sort combines sorted halves; taking equal values from the left preserves stability. Lower bound searches for the first index whose value is at least target; each iteration shrinks a half-open interval. The exact search returns -1 if that index is absent or unequal. JavaScript strings use UTF-16 code units; spreading iterates code points, not necessarily user-perceived grapheme clusters. The palindrome implementation deliberately accepts only ASCII alphanumerics after lowercasing.

#### Deeper understanding

Merge sort combines sorted halves with two pointers; stable if ties favor left.

#### Practice problem and solution

**Problem:** Merge [1,4] and [2,3].

<details>
<summary>Show solution</summary>

[1,2,3,4]; linear merge.

</details>

**My notes:**

### Lesson 516

**Challenge: Linear Search**

**Explanation.** Linear search checks elements sequentially; O(n) worst-case and O(1) auxiliary space. No ordering requirement.

**Practice / apply.** Return the first matching index or -1; test empty and absent targets.

#### Worked example

```js
function linearSearch(a,t){for(let i=0;i<a.length;i++)if(a[i]===t)return i;return -1;}console.log(linearSearch([8,2,5],2),linearSearch([],2));
```

**Expected result / takeaway:** 1,-1; O(n) worst-case, O(1) auxiliary space.

#### Deeper understanding

Linear search requires no ordering.

#### Practice problem and solution

**Problem:** Find first index of 5 in [2,5,5].

<details>
<summary>Show solution</summary>

1; worst O(n), early exit.

</details>

**My notes:**

### Lesson 517

**Binary Search**

**Explanation.** Binary search repeatedly discards half a sorted search space; O(log n) time and O(1) iterative extra space.

**Practice / apply.** Maintain low/high bounds; compute mid and test first, last and missing target.

#### Worked example

```js
function binarySearch(a,t){let l=0,r=a.length-1;while(l<=r){const m=l+Math.floor((r-l)/2);if(a[m]===t)return m;if(a[m]<t)l=m+1;else r=m-1;}return -1;}console.log(binarySearch([1,3,5],5));
```

**Expected result / takeaway:** 2; each iteration halves the remaining sorted interval, O(log n).

#### Deeper understanding

Binary search requires a monotonic predicate.

#### Practice problem and solution

**Problem:** Search [1,4,9] for 6.

<details>
<summary>Show solution</summary>

Absent (-1); compare mid and discard impossible half.

</details>

**My notes:**

### Lesson 518

**Maps**

**Explanation.** Map stores key/value associations, useful for frequency counts and indexing. Hash-based implementations typically provide expected constant-time lookup.

**Practice / apply.** Count frequencies with Map and distinguish missing key from stored undefined.

#### Worked example

```js
const counts=new Map();for(const x of [2,2,3])counts.set(x,(counts.get(x)??0)+1);console.log([...counts]);
```

**Expected result / takeaway:** [[2,2],[3,1]]; expected O(n) counting with hash-based lookup.

#### Deeper understanding

Map distinguishes absent key from key mapped to undefined using has().

#### Practice problem and solution

**Problem:** Count [a,b,a] frequencies.

<details>
<summary>Show solution</summary>

Map a→2,b→1; update with (map.get(x)??0)+1.

</details>

**My notes:**

### Lesson 519

**Challenge: Tag Sum Lottery**

**Explanation.** A two-sum style task can track previously seen values and check complements; clarify duplicate/index rules.

**Practice / apply.** For target t, check map.has(t-x) before adding x; test repeated values.

#### Worked example

```js
function twoSum(a,t){const seen=new Map();for(let i=0;i<a.length;i++){if(seen.has(t-a[i]))return [seen.get(t-a[i]),i];seen.set(a[i],i);}return null;}console.log(twoSum([3,3],6));
```

**Expected result / takeaway:** [0,1]; checking complement before insert avoids reusing the same element.

#### Deeper understanding

Complement search checks prior elements before inserting current.

#### Practice problem and solution

**Problem:** twoSum([2,2],4) returns?

<details>
<summary>Show solution</summary>

[0,1]; never reuse same index.

</details>

**My notes:**

### Lesson 520

**Stacks**

**Explanation.** A stack is LIFO; push/pop at one end. It models nested structure, undo and DFS.

**Practice / apply.** Use an array stack and trace pushes/pops.

#### Worked example

```js
const stack=[];stack.push('A');stack.push('B');console.log(stack.pop(),stack.pop());
```

**Expected result / takeaway:** B,A; last in, first out.

#### Deeper understanding

A stack models nested operations and reverse order.

#### Practice problem and solution

**Problem:** Push A,B,C; pop twice.

<details>
<summary>Show solution</summary>

C then B; A remains.

</details>

**My notes:**

### Lesson 521

**Challenge: Expression Validation**

**Explanation.** Bracket validation uses a stack of opening symbols and checks matching closes. Reject premature closing and leftover openings.

**Practice / apply.** Test '([])', '([)]', ')' and empty input.

#### Worked example

```js
function validBrackets(s){const close=new Map([[')','('],[']','['],['}','{']]),open=new Set(close.values()),stack=[];for(const c of s){if(open.has(c))stack.push(c);else if(!close.has(c)||stack.pop()!==close.get(c))return false;}return !stack.length;}console.log(validBrackets('([])'),validBrackets('([)]'));
```

**Expected result / takeaway:** true,false; a stack enforces correct nesting, O(n) time and worst-case O(n) space.

#### Deeper understanding

Bracket matching needs correct opening type and empty final stack.

#### Practice problem and solution

**Problem:** Is '([)]' valid?

<details>
<summary>Show solution</summary>

No; first closing ')' mismatches top '['.

</details>

**My notes:**

### Lesson 522

**Queues**

**Explanation.** A queue is FIFO; efficient implementations use a deque, ring buffer or head index rather than repeated array shift for large inputs.

**Practice / apply.** Implement enqueue/dequeue with head index and handle empty state.

#### Worked example

```js
const queue=['A','B','C'];let head=0;console.log(queue[head++],queue[head++]);
```

**Expected result / takeaway:** A,B; head index avoids shifting every element. Compact periodically to release storage.

#### Deeper understanding

Queues preserve FIFO; head-index implementations should release consumed references.

#### Practice problem and solution

**Problem:** Enqueue A,B then dequeue twice.

<details>
<summary>Show solution</summary>

A then B; empty queue returns explicit absent value.

</details>

**My notes:**

### Lesson 523

**Challenge: First Unique Dinosaur Age**

**Explanation.** Frequency counting plus a second ordered scan finds the first unique value in O(n) expected time.

**Practice / apply.** Build counts in a Map and return the first count-1 age; test no unique value.

#### Worked example

```js
function firstUnique(a){const m=new Map();for(const x of a)m.set(x,(m.get(x)??0)+1);return a.find(x=>m.get(x)===1);}console.log(firstUnique([2,2,3,4,4]));
```

**Expected result / takeaway:** 3; count first, scan in original order second, expected O(n).

#### Deeper understanding

First unique uses counts followed by original-order scan.

#### Practice problem and solution

**Problem:** Find first unique in [1,2,1,3,3].

<details>
<summary>Show solution</summary>

2; don't sort if first encounter order matters.

</details>

**My notes:**

### Lesson 524

**Learning Tip: Visualize**

**Explanation.** Visualize intermediate state and invariants using small examples; diagrams help catch off-by-one and ordering errors.

**Practice / apply.** Draw the array/stack/queue state after every operation in a five-element example.

#### Worked example

```text
Stack trace for ([()]) : [] → [(] → [(,[] → [(,[,(] → [(,[] → [(] → [].
```

**Expected result / takeaway:** Drawing states exposes nesting and off-by-one errors. Use stack snapshots to reason about invariants.

#### Deeper understanding

Visualization should track invariants rather than just final output.

#### Practice problem and solution

**Problem:** Draw stack after reading '([]'.

<details>
<summary>Show solution</summary>

Only '(' remains unmatched.

</details>

**My notes:**

### Lesson 525

**Linked Lists**

**Explanation.** Linked lists store nodes connected by references; insertion is O(1) given the relevant node, search by index O(n).

**Practice / apply.** Draw head → node → node → null and trace insertion.

#### Worked example

```js
const head={value:'A',next:{value:'B',next:null}};console.log(head.next.value);
```

**Expected result / takeaway:** B; linked nodes are navigated by references, not random-access indices.

#### Deeper understanding

Linked list search is O(n); append is O(1) with tail pointer.

#### Practice problem and solution

**Problem:** What happens when inserting first node?

<details>
<summary>Show solution</summary>

Set both head and tail to same node.

</details>

**My notes:**

### Lesson 526

**Challenge: Add to the End**

**Explanation.** Appending to a singly linked list is O(n) without a tail pointer, O(1) with one. Empty-list behavior must initialize both head and tail.

**Practice / apply.** Implement append and test first insertion and repeated appends.

#### Worked example

```js
class List{head=null;tail=null;append(value){const n={value,next:null};if(this.tail)this.tail.next=n;else this.head=n;this.tail=n;}}const list=new List();list.append('A');list.append('B');console.log(list.head.next.value);
```

**Expected result / takeaway:** B; maintaining tail gives O(1) append and handles the first node.

#### 3. Maps, stacks, queues and linked lists

```js
export function twoSum(a,target) {
  const seen=new Map();
  for(let i=0;i<a.length;i++) {
    const complement=target-a[i];
    if(seen.has(complement)) return [seen.get(complement),i];
    seen.set(a[i],i);
  }
  return null;
}
export function validBrackets(s) {
  const close=new Map([[')','('],[']','['],['}','{']]);
  const open=new Set(close.values()), stack=[];
  for(const c of s) {
    if(open.has(c)) stack.push(c);
    else if(close.has(c)) { if(stack.pop()!==close.get(c)) return false; }
    else return false; // contract: only bracket characters
  }
  return stack.length===0;
}
export function firstUnique(a) {
  const count=new Map();
  for(const x of a) count.set(x,(count.get(x)??0)+1);
  for(const x of a) if(count.get(x)===1) return x;
  return undefined;
}
export class Queue {
  #items=[]; #head=0;
  enqueue(x) { this.#items.push(x); }
  dequeue() {
    if(this.#head===this.#items.length) return undefined;
    const x=this.#items[this.#head];
    this.#items[this.#head++]=undefined;
    if(this.#head>=64 && this.#head*2>=this.#items.length) {
      this.#items=this.#items.slice(this.#head); this.#head=0;
    }
    return x;
  }
  get size() { return this.#items.length-this.#head; }
}
export class LinkedList {
  head=null; tail=null; size=0;
  append(value) {
    const node={value,next:null};
    if(this.tail) this.tail.next=node; else this.head=node;
    this.tail=node; this.size++;
  }
  toArray() {
    const result=[];
    for(let n=this.head;n;n=n.next) result.push(n.value);
    return result;
  }
}
```

A complement map solves unsorted two-sum in expected O(n) time with O(n) extra memory. A stack matches nested delimiters. The queue uses a head index and occasional compaction for amortized constant-time dequeue, clearing references to released items. The linked list's tail makes appends O(1). Empty state needs both head and tail initialized correctly.

#### Deeper understanding

Maintain tail.next=null and consistent size.

#### Practice problem and solution

**Problem:** Append 7 to empty list, then 8.

<details>
<summary>Show solution</summary>

head.value=7, tail.value=8, head.next===tail.

</details>

**My notes:**

### Lesson 527

**Trees**

**Explanation.** Trees represent hierarchical relationships with root, children and edges; traversal costs O(n) for n nodes.

**Practice / apply.** Draw a binary tree and distinguish height, depth and leaf.

#### Worked example

```text
Tree: root 4, left child 2, right child 6; 2 has children 1 and 3. Height=2 edges, leaf=1/3/6.
```

**Expected result / takeaway:** Depth counts edges from root; height counts longest downward path.

#### Deeper understanding

Tree height convention must specify edges vs nodes.

#### Practice problem and solution

**Problem:** Root with two leaf children: height in edges?

<details>
<summary>Show solution</summary>

1; each leaf depth 1.

</details>

**My notes:**

### Lesson 528

**Binary Search Trees**

**Explanation.** A BST maintains an ordering invariant; search is O(h), O(log n) when balanced, O(n) when skewed. Define duplicate policy.

**Practice / apply.** Insert ascending keys and compare height with a balanced tree.

#### Worked example

```js
const root={value:4,left:{value:2,left:null,right:null},right:{value:6,left:null,right:null}};console.log(root.left.value<root.value&&root.right.value>root.value);
```

**Expected result / takeaway:** true; the BST ordering invariant must also hold throughout subtrees, not just immediate children.

#### Deeper understanding

BST global subtree invariant matters, not only immediate children.

#### Practice problem and solution

**Problem:** Why is ascending insertion into plain BST problematic?

<details>
<summary>Show solution</summary>

Produces chain, height O(n) and slow lookups.

</details>

**My notes:**

### Lesson 529

**Challenge: BST Search**

**Explanation.** BST search follows left or right based on comparison until a match or null.

**Practice / apply.** Implement iterative search; test root, leaf and absent key.

#### Worked example

```js
function has(root,t){while(root){if(root.value===t)return true;root=t<root.value?root.left:root.right;}return false;}console.log(has({value:4,left:null,right:null},4));
```

**Expected result / takeaway:** true; iterative lookup O(h), where h is tree height; worst case unbalanced O(n).

#### Deeper understanding

Iterative BST search follows one branch based on comparison.

#### Practice problem and solution

**Problem:** Search 3 in root 4 with left 2 and 2.right=3.

<details>
<summary>Show solution</summary>

Path 4→2→3; found.

</details>

**My notes:**

### Lesson 530

**Depth-First Search and Breadth-First Search**

**Explanation.** DFS explores depth-first using recursion/stack; BFS explores level-by-level with a queue. BFS finds shortest paths in unweighted graphs.

**Practice / apply.** Traverse the same tree both ways and compare memory needs.

#### Worked example

```js
const root={value:4,left:{value:2},right:{value:6}};const dfs=n=>n?[n.value,...dfs(n.left),...dfs(n.right)]:[];console.log(dfs(root));
```

**Expected result / takeaway:** [4,2,6]; preorder DFS visits root then subtrees. BFS visits levels using a queue.

#### Deeper understanding

BFS uses queue and explores layers; DFS explores branches.

#### Practice problem and solution

**Problem:** Which finds shortest path in unweighted graph?

<details>
<summary>Show solution</summary>

BFS; use visited set.

</details>

**My notes:**

### Lesson 531

**Graphs**

**Explanation.** Graphs model vertices and edges, directed or undirected, weighted or unweighted. Adjacency lists use O(V+E) space.

**Practice / apply.** Convert a friendship edge list to an adjacency Map.

#### Worked example

```js
const graph=new Map([['A',new Set(['B'])],['B',new Set(['A','C'])],['C',new Set(['B'])]]);console.log(graph.get('B').size);
```

**Expected result / takeaway:** 2 neighbors. Adjacency lists store O(V+E) state for a graph.

#### Deeper understanding

Graph edges may be directed, weighted and duplicated; choose representation.

#### Practice problem and solution

**Problem:** Space of adjacency matrix vs list?

<details>
<summary>Show solution</summary>

O(V²) vs O(V+E); list is suitable for sparse graphs.

</details>

**My notes:**

### Lesson 532

**Challenge: The Friendliest Dinosaur**

**Explanation.** A friendliness metric may use degree or another specified measure; define tie-breaking and whether edges are directed.

**Practice / apply.** Count neighbors for each vertex, including isolated ones; verify duplicate-edge policy.

#### Worked example

```js
const g=new Map([['A',['B']],['B',['A','C']],['C',['B']]]);let best=null,max=-1;for(const [v,ns] of g)if(ns.length>max){best=v;max=ns.length;}console.log(best);
```

**Expected result / takeaway:** B has highest degree; ties go to first-seen vertex under this contract.

#### Deeper understanding

Degree metric needs duplicate/tie policy.

#### Practice problem and solution

**Problem:** A-B,A-C,B-C,C-D: highest-degree vertex?

<details>
<summary>Show solution</summary>

C has 3 unique neighbors.

</details>

**My notes:**

### Lesson 533

**Challenge: Are They Connected?**

**Explanation.** Connectivity asks whether a path exists. DFS/BFS with a visited set avoids cycles and runs O(V+E) over a graph.

**Practice / apply.** Test disconnected components, self-reachability and a cycle.

#### Worked example

```js
function connected(g,a,b){if(!g.has(a)||!g.has(b))return false;const q=[a],seen=new Set(q);for(let i=0;i<q.length;i++){const v=q[i];if(v===b)return true;for(const n of g.get(v))if(!seen.has(n)){seen.add(n);q.push(n);}}return false;}console.log(connected(new Map([['A',['B']],['B',['A']],['C',[]]]),'A','C'));
```

**Expected result / takeaway:** false; visited prevents cycles; BFS runs O(V+E).

#### 4. Trees and graphs

```js
export class BST {
  root=null;
  insert(value) {
    const node={value,left:null,right:null};
    if(!this.root) { this.root=node; return; }
    let cur=this.root;
    while(true) {
      if(value===cur.value) return; // ignore duplicates
      const direction=value<cur.value?'left':'right';
      if(!cur[direction]) { cur[direction]=node; return; }
      cur=cur[direction];
    }
  }
  has(value) {
    for(let cur=this.root;cur;) {
      if(value===cur.value) return true;
      cur=value<cur.value?cur.left:cur.right;
    }
    return false;
  }
}
export function dfs(root) {
  if(!root) return [];
  const out=[], stack=[root];
  while(stack.length) {
    const node=stack.pop(); out.push(node.value);
    if(node.right) stack.push(node.right);
    if(node.left) stack.push(node.left);
  }
  return out;
}
export function bfs(root) {
  if(!root) return [];
  const queue=new Queue(),out=[];
  queue.enqueue(root);
  while(queue.size) {
    const node=queue.dequeue(); out.push(node.value);
    if(node.left) queue.enqueue(node.left);
    if(node.right) queue.enqueue(node.right);
  }
  return out;
}
export function undirectedGraph(vertices,edges) {
  const graph=new Map(vertices.map(v=>[v,new Set()]));
  for(const [a,b] of edges) {
    if(!graph.has(a)||!graph.has(b)) throw Error('Unknown vertex');
    graph.get(a).add(b); graph.get(b).add(a);
  }
  return graph;
}
export function friendliest(graph) {
  let best=null,max=-1;
  for(const [v,neighbors] of graph)
    if(neighbors.size>max) { best=v; max=neighbors.size; }
  return best; // tie: first insertion order
}
export function connected(graph,start,goal) {
  if(!graph.has(start)||!graph.has(goal)) return false;
  const seen=new Set([start]),queue=new Queue();
  queue.enqueue(start);
  while(queue.size) {
    const v=queue.dequeue();
    if(v===goal) return true;
    for(const next of graph.get(v)) if(!seen.has(next)) {
      seen.add(next); queue.enqueue(next);
    }
  }
  return false;
}
```

BST search takes O(h), which is O(log n) for balanced height and O(n) in the worst skewed case. DFS uses a stack; BFS uses a queue. Tree traversal visits each node once; graph traversal needs a visited set and O(V+E) work for adjacency-list representation. Mark vertices when enqueuing to avoid duplicate work. The friendship graph defines unique neighbors through Sets and returns the first maximum-degree vertex in ties.

#### Deeper understanding

Visited marking at enqueue prevents duplicate queue entries.

#### Practice problem and solution

**Problem:** How detect connection in cyclic graph?

<details>
<summary>Show solution</summary>

BFS/DFS with visited; stop when target reached; return false when frontier empty.

</details>

**My notes:**

### Lesson 534

**Congratulations!**

**Explanation.** Review complexity, arrays, strings, maps, stacks, queues, trees and graphs.

**Practice / apply.** Solve a mixed problem without notes and justify your structure choice.

#### Worked example

```text
Lookup unsorted → scan/map; sorted → binary search; nested delimiters → stack; shortest unweighted path → BFS.
```

**Expected result / takeaway:** Select the structure from the required invariant and operation.

#### Deeper understanding

Review by choosing structure from invariant.

#### Practice problem and solution

**Problem:** Need repeated min extraction and insertions.

<details>
<summary>Show solution</summary>

Min-heap, O(log n) insertion/removal and O(1) peek.

</details>

**My notes:**

## Interview Scenarios

### Lesson 535

**Welcome to Interview Scenarios**

**Explanation.** Interview scenarios emphasize recognizing reusable patterns and explaining correctness.

**Practice / apply.** For each problem, write a brute-force solution, improve it, and test boundaries.

#### Worked example

```text
Interview: identify contiguous subarray → consider sliding window/prefix sums; sorted pair → two pointers; nearest greater → monotonic stack.
```

**Expected result / takeaway:** Start with simple correct reference implementation before optimizing.

#### Deeper understanding

Patterns help only if constraints match.

#### Practice problem and solution

**Problem:** Contiguous sum query vs arbitrary subset?

<details>
<summary>Show solution</summary>

Prefix sum/window for contiguous; subset is different problem.

</details>

**My notes:**

### Lesson 536

**Prefix Sum Arrays**

**Explanation.** Prefix sums preprocess cumulative totals so range sums can be answered in O(1) after O(n) setup.

**Practice / apply.** Build prefix[0]=0; sum over [l,r) = prefix[r]-prefix[l].

#### Worked example

```js
function prefix(a){const p=[0];for(const x of a)p.push(p.at(-1)+x);return p;}console.log(prefix([1,3,-2,4]));
```

**Expected result / takeaway:** [0,1,4,2,6]; range [l,r) sum is p[r]-p[l].

#### Deeper understanding

Prefix sum uses leading zero to simplify boundary cases.

#### Practice problem and solution

**Problem:** Build prefix for [2,-1,4].

<details>
<summary>Show solution</summary>

[0,2,1,5].

</details>

**My notes:**

### Lesson 537

**Challenge: Prefix Sum Array**

**Explanation.** Practice prefix sums with zero-length ranges, negative values and full-array ranges.

**Practice / apply.** Compare computed ranges against a direct loop.

#### Worked example

```js
const p=[0,1,4,2,6];console.log(p[3]-p[1],p[2]-p[2]);
```

**Expected result / takeaway:** 1 and 0; half-open [1,3) contains 3,-2, empty range sums to zero.

#### Deeper understanding

Half-open range [l,r) excludes r.

#### Practice problem and solution

**Problem:** Using [0,2,1,5], sum [1,3)?

<details>
<summary>Show solution</summary>

5-2=3.

</details>

**My notes:**

### Lesson 538

**Sliding Window**

**Explanation.** A sliding window maintains information about a contiguous region while moving boundaries. Fixed-size sums update by adding incoming and removing outgoing values.

**Practice / apply.** Compute maximum sum of k consecutive values in O(n).

#### Worked example

```js
function maxWindow(a,k){if(!Number.isInteger(k)||k<1||k>a.length)throw Error('Invalid k');let sum=a.slice(0,k).reduce((s,x)=>s+x,0),best=sum;for(let i=k;i<a.length;i++){sum+=a[i]-a[i-k];best=Math.max(best,sum);}return best;}console.log(maxWindow([1,4,2,10],2));
```

**Expected result / takeaway:** 12; add incoming and remove outgoing. O(n) time; initial slice uses O(k), or sum with loop for O(1).

#### Deeper understanding

Fixed window update subtracts outgoing and adds incoming.

#### Practice problem and solution

**Problem:** Max sum length 2 of [2,1,5,2].

<details>
<summary>Show solution</summary>

7, for [5,2].

</details>

**My notes:**

### Lesson 539

**Challenge: Sliding Window**

**Explanation.** Apply a fixed-size window with explicit k bounds and a valid initial window.

**Practice / apply.** Test k=1, k=n, invalid k and negative values.

#### Worked example

```js
const a=[-5,-2,-3],k=2;let sum=a[0]+a[1],best=sum;for(let i=k;i<a.length;i++){sum+=a[i]-a[i-k];best=Math.max(best,sum);}console.log(best);
```

**Expected result / takeaway:** -5; initializing best=0 would incorrectly favor a nonexistent zero-sum window.

#### Deeper understanding

Window best must initialize from actual first window.

#### Practice problem and solution

**Problem:** Max length-2 sum of [-4,-3,-9]?

<details>
<summary>Show solution</summary>

-7, not zero.

</details>

**My notes:**

### Lesson 540

**Detour: Sliding Window**

**Explanation.** Variable-size windows shrink/expand based on an invariant; some sum-based shrinking rules require nonnegative values.

**Practice / apply.** Explain why negative numbers can invalidate a monotonic sum window.

#### Worked example

```js
function longestAtMost(a,b){let l=0,s=0,best=0;for(let r=0;r<a.length;r++){s+=a[r];while(s>b)s-=a[l++];best=Math.max(best,r-l+1);}return best;}console.log(longestAtMost([1,2,1,1],3));
```

**Expected result / takeaway:** 2; the longest valid window is [1,2], [2,1] or [1,1]. This shrinking rule assumes nonnegative values and budget.

#### Deeper understanding

Variable sum window requires monotonicity, e.g. nonnegative inputs.

#### Practice problem and solution

**Problem:** Why can negative numbers invalidate greedy shrinking?

<details>
<summary>Show solution</summary>

Removing/adding negative values can reverse expected sum direction.

</details>

**My notes:**

### Lesson 541

**Two Pointers**

**Explanation.** Two pointers maintain two indices that move according to an invariant, often on sorted arrays or sequences.

**Practice / apply.** Compare inward pointers for palindrome checking with same-direction read/write pointers.

#### Worked example

```js
const a=[1,2,3,4];let l=0,r=a.length-1;while(l<r){console.log(a[l],a[r]);l++;r--;}
```

**Expected result / takeaway:** Pairs 1,4 then 2,3; both boundaries move according to the invariant.

#### Deeper understanding

Two pointers move based on an invariant; not always both move every iteration.

#### Practice problem and solution

**Problem:** Sorted pair sum too large: move which pointer?

<details>
<summary>Show solution</summary>

Right pointer left, decreasing candidate sum.

</details>

**My notes:**

### Lesson 542

**Two Pointers: Remove Duplicates**

**Explanation.** Remove duplicates from a sorted array using read and write indices; return the logical unique length.

**Practice / apply.** Test [1,1,2,2,3], empty input and all-equal input.

#### Worked example

```js
function unique(a){let w=0;for(const x of a)if(w===0||x!==a[w-1])a[w++]=x;return w;}const a=[1,1,2,2,3];console.log(a.slice(0,unique(a)));
```

**Expected result / takeaway:** [1,2,3]; sorted duplicates are adjacent, read/write compaction O(n), O(1) extra.

#### Deeper understanding

Sorted duplicate compaction writes unique values in place.

#### Practice problem and solution

**Problem:** Compact [1,1,1,2].

<details>
<summary>Show solution</summary>

Logical length 2; prefix [1,2].

</details>

**My notes:**

### Lesson 543

**Two Pointers: Palindromes**

**Explanation.** Palindrome testing compares symmetric characters while moving inward; normalization rules determine equivalence.

**Practice / apply.** Test an odd-length, even-length and mismatching string.

#### Worked example

```js
function pal(s){let l=0,r=s.length-1;while(l<r)if(s[l++]!==s[r--])return false;return true;}console.log(pal('racecar'),pal('abc'));
```

**Expected result / takeaway:** true,false for exact character equality; normalize explicitly if required.

#### Deeper understanding

Compare symmetric pairs and stop at mismatch.

#### Practice problem and solution

**Problem:** Is 'abca' exact palindrome?

<details>
<summary>Show solution</summary>

No; b differs from c.

</details>

**My notes:**

### Lesson 544

**Two Pointers: Sum**

**Explanation.** For sorted two-sum, compare pair sum to target; move left upward if too small, right downward if too large.

**Practice / apply.** Explain why sorted order makes discarding one boundary safe.

#### Worked example

```js
function sortedTwoSum(a,t){let l=0,r=a.length-1;while(l<r){let s=a[l]+a[r];if(s===t)return [l,r];if(s<t)l++;else r--;}return null;}console.log(sortedTwoSum([1,2,2,5],4));
```

**Expected result / takeaway:** [1,2]; sortedness justifies discarding one boundary at a time.

#### Deeper understanding

Sortedness justifies discarding one candidate boundary.

#### Practice problem and solution

**Problem:** Pair sum target 6 in [1,2,4,8].

<details>
<summary>Show solution</summary>

Indices 1,2 (2+4).

</details>

**My notes:**

### Lesson 545

**Challenge: Two Pointer Sum**

**Explanation.** Practice two-sum with duplicate values and missing solutions; return indices or values according to the contract.

**Practice / apply.** Test [1,2,2,5] with target 4 and target 99.

#### Worked example

```js
const a=[1,2,2,5];let l=0,r=3;while(l<r&&a[l]+a[r]!==4){if(a[l]+a[r]<4)l++;else r--;}console.log(l<r?[l,r]:null);
```

**Expected result / takeaway:** [1,2]; duplicates are valid as long as indices differ.

#### Deeper understanding

Return distinct indices, define no-solution contract.

#### Practice problem and solution

**Problem:** Target 5 in [1,2,3,4] may have multiple pairs; what to return?

<details>
<summary>Show solution</summary>

Any valid pair if contract permits, otherwise specify tie rule.

</details>

**My notes:**

### Lesson 546

**Two Pointers: Remove Duplicates, Part 2**

**Explanation.** A read/write compaction algorithm can generalize duplicate removal with allowed multiplicity or a filtering predicate.

**Practice / apply.** Keep at most two copies of each sorted value and test runs of length three.

#### Worked example

```js
function compact(a,k=2){let w=0;for(const x of a)if(w<k||x!==a[w-k])a[w++]=x;return w;}const a=[1,1,1,2,2,3];console.log(a.slice(0,compact(a)));
```

**Expected result / takeaway:** [1,1,2,2,3]; at most two copies, assuming sorted input and positive k.

#### Deeper understanding

At-most-k compaction compares against k-th prior retained value.

#### Practice problem and solution

**Problem:** Retain at most 2 in [1,1,1,2,2,2].

<details>
<summary>Show solution</summary>

Prefix [1,1,2,2], length 4.

</details>

**My notes:**

### Lesson 547

**Challenge: Remove Duplicates**

**Explanation.** Practice in-place compaction; distinguish returned logical length from physical array length.

**Practice / apply.** Compare result prefix with a reference implementation.

#### Worked example

```js
const a=[2,2,2];let w=0;for(const x of a)if(!w||x!==a[w-1])a[w++]=x;console.log(w,a.slice(0,w));
```

**Expected result / takeaway:** 1,[2]. Returned length is logical; array capacity/remaining suffix may be unchanged.

#### Deeper understanding

Logical output length differs from original array size.

#### Practice problem and solution

**Problem:** What should caller inspect after compact returns w?

<details>
<summary>Show solution</summary>

a.slice(0,w), not the entire original array.

</details>

**My notes:**

### Lesson 548

**Challenge: Image Rotation**

**Explanation.** Rotate a square matrix 90° clockwise by transposing and reversing rows; rectangular matrices require different shape handling.

**Practice / apply.** Test 1×1, 2×2 and 3×3 matrices.

#### Worked example

```js
function rotate(a){const n=a.length;if(a.some(r=>r.length!==n))throw Error('square required');for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)[a[i][j],a[j][i]]=[a[j][i],a[i][j]];for(const row of a)row.reverse();return a;}console.log(rotate([[1,2],[3,4]]));
```

**Expected result / takeaway:** [[3,1],[4,2]]; transpose then reverse rows, O(n²) time/O(1) auxiliary space.

#### Deeper understanding

Square rotation uses transpose then row reversal.

#### Practice problem and solution

**Problem:** Rotate [[1,2],[3,4]] clockwise.

<details>
<summary>Show solution</summary>

[[3,1],[4,2]].

</details>

**My notes:**

### Lesson 549

**Binary Search Patterns, Part 1**

**Explanation.** Binary search can find an exact value or boundary in a monotonic predicate. Define inclusive or half-open interval invariants.

**Practice / apply.** Implement lower_bound: first index with value >= target.

#### Worked example

```js
function lower(a,t){let l=0,r=a.length;while(l<r){const m=l+Math.floor((r-l)/2);if(a[m]<t)l=m+1;else r=m;}return l;}console.log(lower([1,2,2,5],2));
```

**Expected result / takeaway:** 1; first index with value >= target, or array length if none.

#### Deeper understanding

Lower bound returns first index at least target, including insertion location.

#### Practice problem and solution

**Problem:** lowerBound([1,2,2,5],3)?

<details>
<summary>Show solution</summary>

3.

</details>

**My notes:**

### Lesson 550

**Binary Search Patterns, Part 2**

**Explanation.** Upper bound finds first value > target; lower/upper difference gives duplicate count. Binary search on answer requires a monotonic feasibility predicate.

**Practice / apply.** Test repeated values and absent targets.

#### Worked example

```js
function upper(a,t){let l=0,r=a.length;while(l<r){const m=l+Math.floor((r-l)/2);if(a[m]<=t)l=m+1;else r=m;}return l;}console.log(upper([1,2,2,5],2));
```

**Expected result / takeaway:** 3; first index > target; subtract lower bound to count equal values.

#### Deeper understanding

Upper bound returns first index strictly greater than target.

#### Practice problem and solution

**Problem:** upperBound([1,2,2,5],2)?

<details>
<summary>Show solution</summary>

3; count equal = upper-lower =2.

</details>

**My notes:**

### Lesson 551

**Challenge: Binary Search**

**Explanation.** Practice binary search without mixing interval conventions.

**Practice / apply.** Verify termination on two-element arrays, empty input and values beyond boundaries.

#### Worked example

```js
const a=[1,2,2,5],t=4;let l=0,r=a.length;while(l<r){let m=l+Math.floor((r-l)/2);if(a[m]<t)l=m+1;else r=m;}console.log(a[l]===t?l:-1);
```

**Expected result / takeaway:** -1; lower bound gives insertion index but exact search still checks equality.

#### 5. Interview patterns: prefix sums, sliding windows and two pointers

```js
export function prefixSums(a) {
  const p=[0];
  for(const x of a) p.push(p.at(-1)+x);
  return p;
}
export function rangeSum(p,l,r) {
  if(!Number.isInteger(l)||!Number.isInteger(r)||l<0||l>r||r>=p.length)
    throw Error('Invalid half-open range');
  return p[r]-p[l];
}
export function maxWindowSum(a,k) {
  if(!Number.isInteger(k)||k<1||k>a.length) throw Error('Invalid window');
  let sum=0;
  for(let i=0;i<k;i++) sum+=a[i];
  let best=sum;
  for(let i=k;i<a.length;i++) { sum+=a[i]-a[i-k]; best=Math.max(best,sum); }
  return best;
}
export function longestAtMost(a,budget) {
  // Nonnegative finite inputs are required for this shrinking invariant.
  if(!Number.isFinite(budget)||budget<0||a.some(x=>!Number.isFinite(x)||x<0))
    throw Error('Invalid input');
  let left=0,sum=0,best=0;
  for(let right=0;right<a.length;right++) {
    sum+=a[right];
    while(sum>budget) sum-=a[left++];
    best=Math.max(best,right-left+1);
  }
  return best;
}
export function compactSorted(a,maxCopies=1) {
  if(!Number.isInteger(maxCopies)||maxCopies<1) throw Error('Invalid maxCopies');
  let w=0;
  for(const x of a) if(w<maxCopies||x!==a[w-maxCopies]) a[w++]=x;
  return w; // only a.slice(0,w) is meaningful
}
export function sortedTwoSum(a,target) {
  let l=0,r=a.length-1;
  while(l<r) {
    const sum=a[l]+a[r];
    if(sum===target) return [l,r];
    if(sum<target) l++; else r--;
  }
  return null;
}
export function rotateSquare(a) {
  const n=a.length;
  if(a.some(row=>row.length!==n)) throw Error('Expected square matrix');
  for(let i=0;i<n;i++) for(let j=i+1;j<n;j++)
    [a[i][j],a[j][i]]=[a[j][i],a[i][j]];
  for(const row of a) row.reverse();
  return a;
}
```

Prefix arrays answer half-open range sums in O(1) after O(n) preprocessing. A fixed sliding window works even with negative numbers; the variable sum-window invariant here requires nonnegative numbers. Sorted two-sum can safely discard the left boundary when the sum is too small and the right when it is too large. Read/write compaction modifies the original array and returns logical length. Matrix rotation transposes then reverses each row, O(n²) time and O(1) auxiliary space for a square matrix.

Binary search on an answer is valid only when a feasibility predicate is monotonic. For example, find the smallest maximum load that fits a workload into at most k sequential groups of nonnegative jobs. The greedy feasibility check starts a new group when adding the next job exceeds the candidate capacity.

```js
export function minCapacity(jobs,k) {
  if(!jobs.length||!Number.isInteger(k)||k<1||
     jobs.some(n=>!Number.isSafeInteger(n)||n<0)) throw Error('Invalid input');
  let l=0,r=0;
  for(const n of jobs) { l=Math.max(l,n); r+=n; }
  if(!Number.isSafeInteger(r)) throw Error('Sum exceeds safe integer range');
  function fits(cap) {
    let groups=1,sum=0;
    for(const n of jobs) {
      if(sum+n>cap) { groups++;sum=0; }
      sum+=n;
    }
    return groups<=k;
  }
  while(l<r) {
    const m=l+Math.floor((r-l)/2);
    if(fits(m)) r=m; else l=m+1;
  }
  return l;
}
```

#### Deeper understanding

Search intervals must shrink and terminate even at empty bounds.

#### Practice problem and solution

**Problem:** Exact binary search on []?

<details>
<summary>Show solution</summary>

Return -1 immediately; no invalid indexing.

</details>

**My notes:**

### Lesson 552

**Monotonic Stacks, Part 1**

**Explanation.** A monotonic stack maintains elements in nondecreasing or nonincreasing order; popped items resolve relationships such as next greater element.

**Practice / apply.** Trace stack indices for [2,1,4,3].

#### Worked example

```js
const a=[2,1,4,3],stack=[],out=Array(a.length).fill(null);for(let i=0;i<a.length;i++){while(stack.length&&a[stack.at(-1)]<a[i])out[stack.pop()]=a[i];stack.push(i);}console.log(out);
```

**Expected result / takeaway:** [4,4,null,null]; unresolved indices remain on decreasing stack.

#### Deeper understanding

Monotonic stack stores unresolved candidates.

#### Practice problem and solution

**Problem:** Next greater values for [2,1,3]?

<details>
<summary>Show solution</summary>

[3,3,null].

</details>

**My notes:**

### Lesson 553

**Monotonic Stacks, Part 2**

**Explanation.** Choose strict vs non-strict comparisons based on duplicate policy. Store indices when positions or spans matter.

**Practice / apply.** Compare next strictly greater with next greater-or-equal.

#### Worked example

```js
const a=[2,2,3],stack=[],out=Array(3).fill(null);for(let i=0;i<a.length;i++){while(stack.length&&a[stack.at(-1)]<a[i])out[stack.pop()]=a[i];stack.push(i);}console.log(out);
```

**Expected result / takeaway:** [3,3,null]; strict comparison does not resolve an equal value as greater.

#### Deeper understanding

Strict comparison handles equal values differently from non-strict.

#### Practice problem and solution

**Problem:** Next strictly greater for [2,2,3]?

<details>
<summary>Show solution</summary>

[3,3,null]; equal 2 doesn't resolve prior 2.

</details>

**My notes:**

### Lesson 554

**Monotonic Stacks, Part 3**

**Explanation.** Each item is pushed and popped at most once, giving amortized O(n) total work despite nested while loops.

**Practice / apply.** Count stack operations for increasing and decreasing arrays.

#### Worked example

```text
For n indices, total pushes ≤ n and total pops ≤ n, even if one iteration pops many.
```

**Expected result / takeaway:** Amortized O(n) total stack operations; auxiliary stack may reach n.

#### Deeper understanding

Each index pushed/popped at most once gives amortized linear time.

#### Practice problem and solution

**Problem:** Can nested while still be O(n)?

<details>
<summary>Show solution</summary>

Yes when total inner operations bounded by n across outer iterations.

</details>

**My notes:**

### Lesson 555

**Challenge: Monotonic Stack 1**

**Explanation.** Solve a next-greater or stock-span variant using a monotonic stack; confirm exact problem contract.

**Practice / apply.** Compare against an O(n²) reference for small random arrays.

#### Worked example

```js
function nextGreater(a){const out=Array(a.length).fill(null),s=[];for(let i=0;i<a.length;i++){while(s.length&&a[s.at(-1)]<a[i])out[s.pop()]=a[i];s.push(i);}return out;}console.log(nextGreater([4,1,3]));
```

**Expected result / takeaway:** [null,3,null]; compare with scanning every suffix as a reference.

#### Deeper understanding

Verify monotonic algorithm against brute force on small fixtures.

#### Practice problem and solution

**Problem:** Next greater for decreasing [3,2,1]?

<details>
<summary>Show solution</summary>

[null,null,null].

</details>

**My notes:**

### Lesson 556

**Binary Heap, Part 1**

**Explanation.** A binary heap is a complete binary tree with heap order, commonly stored in an array. Min-heap root is smallest; max-heap root largest.

**Practice / apply.** For index i, children are 2i+1 and 2i+2; parent floor((i-1)/2).

#### Worked example

```js
const heap=[1,3,2,7,6];const i=1;console.log(heap[i],heap[2*i+1],heap[2*i+2]);
```

**Expected result / takeaway:** 3,7,6; parent ≤ children in a min-heap. Array order is not globally sorted.

#### Deeper understanding

Heap parent-child invariant does not mean array globally sorted.

#### Practice problem and solution

**Problem:** For index 3, parent index?

<details>
<summary>Show solution</summary>

floor((3-1)/2)=1.

</details>

**My notes:**

### Lesson 557

**Binary Heap, Part 2**

**Explanation.** Insertion appends then sifts up; removing root replaces it with last element then sifts down. Both O(log n).

**Practice / apply.** Trace heap insertions and validate heap property.

#### Worked example

```js
const a=[1,3,2];a.push(0);for(let i=a.length-1;i>0;){let p=Math.floor((i-1)/2);if(a[p]<=a[i])break;[a[p],a[i]]=[a[i],a[p]];i=p;}console.log(a);
```

**Expected result / takeaway:** [0,1,2,3]; append then sift up restores heap order in O(log n).

#### Deeper understanding

Sift up restores heap after append; sift down after root replacement.

#### Practice problem and solution

**Problem:** Insert 0 into min-heap [1,3,2].

<details>
<summary>Show solution</summary>

[0,1,2,3] after sift up (one valid representation).

</details>

**My notes:**

### Lesson 558

**Challenge: Monotonic Stack 2**

**Explanation.** Apply monotonic stacks to a second pattern by defining what a pop proves and handling remaining elements at the end.

**Practice / apply.** Test duplicate values and sentinel or explicit cleanup logic.

#### Worked example

```js
function stockSpan(a){const s=[],out=[];for(let i=0;i<a.length;i++){while(s.length&&a[s.at(-1)]<=a[i])s.pop();out.push(s.length?i-s.at(-1):i+1);s.push(i);}return out;}console.log(stockSpan([100,80,60,70,60,75,85]));
```

**Expected result / takeaway:** [1,1,1,2,1,4,6]; pop prices less than or equal to today, O(n).

#### Deeper understanding

Stock span includes consecutive prior prices <= current.

#### Practice problem and solution

**Problem:** Spans for [10,10,5,12]?

<details>
<summary>Show solution</summary>

[1,2,1,4].

</details>

**My notes:**

### Lesson 559

**Binary Heap, Part 3**

**Explanation.** Bottom-up heapify is O(n), unlike n individual O(log n) inserts. Heaps efficiently implement priority queues and top-k selection.

**Practice / apply.** Maintain a min-heap of size k for the k largest items.

#### Worked example

```text
To keep k largest: maintain min-heap of at most k items; insert until full, then replace root only when x is larger.
```

**Expected result / takeaway:** O(n log k) for k≥2, O(k) extra. Bottom-up heapify is O(n).

#### Deeper understanding

Bottom-up heapify O(n) versus repeated insert O(n log n) worst-case.

#### Practice problem and solution

**Problem:** Keep top 2 of [3,1,5,2,4].

<details>
<summary>Show solution</summary>

[5,4]; min-heap capacity 2.

</details>

**My notes:**

### Lesson 560

**Challenge: Binary Heap**

**Explanation.** Practice heap operations with duplicates, empty heap and custom comparator; compare outputs to a sorted reference.

**Practice / apply.** Verify push, peek and pop return expected priority order.

#### Worked example

```js
const heap=new MinHeap([5,1,3,1]);console.log(heap.pop(),heap.pop());heap.push(0);console.log(heap.peek());
```

**Expected result / takeaway:** 1,1,0; verify duplicate handling and heap property after mutation. Full heap implementation and tests follow.

#### 6. Monotonic stacks and binary heaps

```js
export function nextGreater(a) {
  const result=Array(a.length).fill(null),stack=[];
  for(let i=0;i<a.length;i++) {
    while(stack.length && a[stack.at(-1)]<a[i])
      result[stack.pop()]=a[i];
    stack.push(i);
  }
  return result;
}
export function stockSpan(a) {
  const stack=[],out=[];
  for(let i=0;i<a.length;i++) {
    while(stack.length && a[stack.at(-1)]<=a[i]) stack.pop();
    out.push(stack.length?i-stack.at(-1):i+1);
    stack.push(i);
  }
  return out;
}
export class MinHeap {
  #a;
  constructor(values=[],compare=(a,b)=>a-b) {
    this.compare=compare; this.#a=[...values];
    for(let i=Math.floor(this.#a.length/2)-1;i>=0;i--) this.#down(i);
  }
  get size() { return this.#a.length; }
  peek() { return this.#a[0]; }
  push(value) {
    const a=this.#a; a.push(value);
    let i=a.length-1;
    while(i>0) {
      const p=Math.floor((i-1)/2);
      if(this.compare(a[p],a[i])<=0) break;
      [a[p],a[i]]=[a[i],a[p]]; i=p;
    }
  }
  #down(i) {
    const a=this.#a;
    while(true) {
      let min=i,l=2*i+1,r=l+1;
      if(l<a.length && this.compare(a[l],a[min])<0) min=l;
      if(r<a.length && this.compare(a[r],a[min])<0) min=r;
      if(min===i) break;
      [a[min],a[i]]=[a[i],a[min]]; i=min;
    }
  }
  pop() {
    const a=this.#a;
    if(!a.length) return undefined;
    const root=a[0],last=a.pop();
    if(a.length) { a[0]=last; this.#down(0); }
    return root;
  }
}
export function topK(a,k) {
  if(!Number.isInteger(k)||k<0||k>a.length) throw Error('Invalid k');
  if(k===0) return [];
  const heap=new MinHeap();
  for(const x of a) {
    if(heap.size<k) heap.push(x);
    else if(x>heap.peek()) { heap.pop(); heap.push(x); }
  }
  const result=[];
  while(heap.size) result.push(heap.pop());
  return result.reverse();
}
```

Monotonic stack algorithms are O(n) because each index is pushed and popped at most once. Strict comparison in nextGreater preserves equal elements until a strictly larger value appears. Non-strict comparison in stockSpan includes equal values. A heap is not globally sorted; it only maintains parent-child order. Bottom-up heapify is O(n); top-k with a heap of size k uses O(n log k) time (for k≥2) and O(k) space.

#### 7. Runnable test suite for algorithms

Append all exports in sections 2–6 to the same algorithms.mjs file. Create algorithms.test.mjs:

```js
import assert from 'node:assert/strict';
import * as a from './algorithms.mjs';
assert.deepEqual(a.ageRange([8,2,5]),{min:2,max:8});
assert.equal(a.ageRange([]),null);
assert.equal(a.palindrome('A man, a plan, a canal: Panama!'),true);
assert.equal(a.palindrome('hello'),false);
assert.deepEqual(a.bubbleSort([4,1,3,1]),[1,1,3,4]);
assert.deepEqual(a.mergeSort([4,1,3,1]),[1,1,3,4]);
assert.equal(a.linearSearch([],3),-1);
assert.equal(a.lowerBound([1,2,2,5],2),1);
assert.equal(a.upperBound([1,2,2,5],2),3);
assert.equal(a.binarySearch([1,2,5],4),-1);
assert.deepEqual(a.twoSum([3,3],6),[0,1]);
assert.equal(a.validBrackets('([])'),true);
assert.equal(a.validBrackets('([)]'),false);
assert.equal(a.firstUnique([2,2,3,4,4]),3);
const queue=new a.Queue(); queue.enqueue(1);queue.enqueue(2);
assert.equal(queue.dequeue(),1);assert.equal(queue.dequeue(),2);
assert.equal(queue.dequeue(),undefined);
const list=new a.LinkedList();list.append('a');list.append('b');
assert.deepEqual(list.toArray(),['a','b']);
const tree=new a.BST();[4,2,6,1,3].forEach(x=>tree.insert(x));
assert.equal(tree.has(3),true);assert.equal(tree.has(5),false);
assert.deepEqual(a.dfs(tree.root),[4,2,1,3,6]);
assert.deepEqual(a.bfs(tree.root),[4,2,6,1,3]);
const graph=a.undirectedGraph(['A','B','C','D'],[['A','B'],['B','C']]);
assert.equal(a.friendliest(graph),'B');assert.equal(a.connected(graph,'A','C'),true);
assert.equal(a.connected(graph,'A','D'),false);
assert.equal(a.rangeSum(a.prefixSums([1,3,-2,4]),1,3),1);
assert.equal(a.maxWindowSum([-5,-2,-3],2),-5);
assert.equal(a.longestAtMost([1,2,1,1],3),2);
const xs=[1,1,1,2,2,3];const n=a.compactSorted(xs,2);
assert.deepEqual(xs.slice(0,n),[1,1,2,2,3]);
assert.deepEqual(a.sortedTwoSum([1,2,2,5],4),[1,2]);
assert.deepEqual(a.rotateSquare([[1,2],[3,4]]),[[3,1],[4,2]]);
assert.equal(a.minCapacity([7,2,5,10,8],2),18);
assert.deepEqual(a.nextGreater([2,1,4,3]),[4,4,null,null]);
assert.deepEqual(a.stockSpan([100,80,60,70,60,75,85]),[1,1,1,2,1,4,6]);
const heap=new a.MinHeap([5,1,3,1]);
assert.equal(heap.pop(),1);assert.equal(heap.pop(),1);heap.push(0);
assert.equal(heap.pop(),0);assert.deepEqual(a.topK([3,1,5,2,4],2),[5,4]);
console.log('Algorithm tests passed');
```

Run node algorithms.test.mjs. Add property tests comparing optimized algorithms to simple reference implementations for small random arrays. In an interview, narrate the invariant and complexity rather than merely recalling code.

#### Deeper understanding

Heap tests must include duplicates, one element and empty.

#### Practice problem and solution

**Problem:** Pop twice from heap containing [1].

<details>
<summary>Show solution</summary>

1 then undefined (for this implementation).

</details>

**My notes:**

## DSA Practice

### Lesson 561

**Intro to JavaScript Interview Challenges**

**Explanation.** JavaScript coding challenges exercise transformations, predicates, grouping and complexity. Separate understanding from solution viewing.

**Practice / apply.** Write tests first and solve independently before comparing.

#### Worked example

```text
Independent practice: read each contract, derive edge cases, implement pure function, compare solution and run assertions.
```

**Expected result / takeaway:** The 27 exercise variants are original and self-contained; exact private course problem statements were unavailable.

#### 8. JavaScript practice: original problems and worked solutions

The exact private Scrimba problem statements were not included in the supplied outline. The following self-contained variants cover every named challenge theme using explicit input/output contracts. They are independently authored; compare the actual course exercise when you want its exact requirements. Assume well-formed input as described for these small pure-function exercises.

| # | Exercise | Contract and example |
| --- | --- | --- |
| 1 | Panic | Uppercase words and separate them with !; "hello world" → "HELLO!WORLD!" |
| 2 | Whisper | Lowercase, trim, remove terminal ! and prefix "shh... "; "HELLO!" → "shh... hello" |
| 3 | Alternating caps | Even Unicode code-point indexes uppercase, odd lowercase; "abcd" → "AbCd" |
| 4 | Title case | Normalize whitespace, capitalize first character and lowercase rest; "hello WORLD" → "Hello World" |
| 5 | FizzBuzz | Multiples of 3 → Fizz, 5 → Buzz, both → FizzBuzz, else number string |
| 6 | Emojify | Replace known space-delimited tokens via a provided map |
| 7 | Anagram | Case-insensitive ASCII alphanumeric equality of character counts |
| 8 | Decode | Map each character with a provided dictionary; leave unknown unchanged |
| 9 | Palindromes | ASCII alphanumeric palindrome, ignoring punctuation and case |
| 10 | Grandpa's password | Fictional puzzle only: reverse the supplied string, not a security mechanism |
| 11 | Frequency | Count lowercase ASCII letters, ignore other characters |
| 12 | Recipe book | Find recipe names containing every required ingredient |
| 13 | Prizes | Assign gold/silver/bronze for score >=90/75/60 |
| 14 | Student count | Sum group lengths, count all records |
| 15 | Pizza night | ceil(guests × slices per guest / slices per pizza) |
| 16 | Free podcasts | Select titles with priceCents exactly 0 |
| 17 | Candy sale | Apply integer percentage discount to each item, round each line |
| 18 | Shopping cart | Sum priceCents × quantity |
| 19 | Savory items | Sum quantities where category is savory |
| 20 | Gift shopping | Select affordable item names, per-item budget inclusive |
| 21 | Genre tags | Flatten and deduplicate exact string tags, preserve first occurrence |
| 22 | Airline | Format name and seat labels in input order |
| 23 | Popularity | Highest vote count, tie goes to first-seen name |
| 24 | Scrimbies | Group award records by category, preserving order |
| 25 | Weekend | Intersection of available day names, order of first list |
| 26 | Anagram groups | Group words with same canonical signature, return only groups of size ≥2 |
| 27 | Flower bed | Generate rows of repeated emoji, newline between rows |

#### Deeper understanding

Interview challenge contracts are independently authored and must be tested precisely.

#### Practice problem and solution

**Problem:** How compare an optimized solution with a reference?

<details>
<summary>Show solution</summary>

Generate bounded inputs and assert equivalent results under same tie/normalization policy.

</details>

**My notes:**

### Lesson 562

**Challenge - Panic Function**

**Explanation.** For a panic-style text transform, identify exact case and delimiter rules from the challenge prompt.

**Practice / apply.** Test empty, single-word, repeated-space and punctuation inputs before implementation.

#### Worked example

```js
// Contract: Uppercase each whitespace-delimited word and append !; empty input becomes empty output.
// Example invocation: panic('hello world')
// Expected: 'HELLO!WORLD!'
```

**Expected result / takeaway:** Uppercase each whitespace-delimited word and append !; empty input becomes empty output. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Whitespace-only input must not create a phantom word.

#### Practice problem and solution

**Problem:** panic('   ')?

<details>
<summary>Show solution</summary>

Empty string; trim and filter empty tokens.

</details>

**My notes:**

### Lesson 563

**Solution - Panic Function**

**Explanation.** Use explicit string transformations and join/split or replacement only as required by the contract; avoid unintentional whitespace changes.

**Practice / apply.** Compare your output character-by-character with the expected fixtures.

#### Worked example

```js
const panic=s=>s.trim().split(/\s+/).filter(Boolean).map(w=>w.toUpperCase()+'!').join('');
console.log(panic('hello world'));
```

**Expected result / takeaway:** Expected 'HELLO!WORLD!'. O(n) time and output space.

#### Deeper understanding

Transform each word once; repeated concatenation can allocate intermediate strings.

#### Practice problem and solution

**Problem:** panic('one  two')?

<details>
<summary>Show solution</summary>

ONE!TWO!; the contract normalizes whitespace.

</details>

**My notes:**

### Lesson 564

**Challenge - Shh... Whispering Function**

**Explanation.** For a whisper-style function, identify the desired casing/prefix/punctuation policy rather than assuming it.

**Practice / apply.** Write expected results for uppercase, lowercase and already-punctuated inputs.

#### Worked example

```js
// Contract: Trim, lowercase, remove trailing exclamation marks, prefix shh... and a space.
// Example invocation: whisper(' HELLO! ')
// Expected: 'shh... hello'
```

**Expected result / takeaway:** Trim, lowercase, remove trailing exclamation marks, prefix shh... and a space. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Specify whether to remove only trailing punctuation or all punctuation.

#### Practice problem and solution

**Problem:** whisper(' HI!!! ')?

<details>
<summary>Show solution</summary>

shh... hi

</details>

**My notes:**

### Lesson 565

**Solution - Shh... Whisper Function**

**Explanation.** Normalize the input once and handle the special cases in a clear order.

**Practice / apply.** Compare conditional branches with unconditional appending; test empty input.

#### Worked example

```js
const whisper=s=>'shh... '+s.trim().toLowerCase().replace(/!+$/,'');
console.log(whisper(' HELLO! '));
```

**Expected result / takeaway:** Expected 'shh... hello'. O(n); remove trailing marks only, not internal punctuation.

#### Deeper understanding

Prefix and normalization order affect output; trim first.

#### Practice problem and solution

**Problem:** whisper('A! B!')?

<details>
<summary>Show solution</summary>

shh... a! b; internal ! preserved.

</details>

**My notes:**

### Lesson 566

**Challenge - Alternating Caps**

**Explanation.** Alternating caps typically applies case changes by position; clarify whether whitespace counts.

**Practice / apply.** Test mixed case, punctuation and spaces.

#### Worked example

```js
// Contract: Uppercase even Unicode code-point indices and lowercase odd ones; spaces count as positions.
// Example invocation: alternatingCaps('abcd')
// Expected: 'AbCd'
```

**Expected result / takeaway:** Uppercase even Unicode code-point indices and lowercase odd ones; spaces count as positions. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Index parity includes spaces under this exercise contract.

#### Practice problem and solution

**Problem:** alternatingCaps('a b')?

<details>
<summary>Show solution</summary>

A B; space consumes odd position.

</details>

**My notes:**

### Lesson 567

**Solution - Alternating Caps**

**Explanation.** Map characters to the desired case based on index or a separate letter counter. JS string iteration and indexing differ for Unicode.

**Practice / apply.** Compare array mapping and a loop against the stated indexing rule.

#### Worked example

```js
const alternatingCaps=s=>[...s].map((c,i)=>i%2?c.toLowerCase():c.toUpperCase()).join('');
console.log(alternatingCaps('abcd'));
```

**Expected result / takeaway:** Expected 'AbCd'. O(n) code-point traversal; Unicode case expansion can change length.

#### Deeper understanding

Unicode case conversion may expand a code point.

#### Practice problem and solution

**Problem:** alternatingCaps('abCD')?

<details>
<summary>Show solution</summary>

AbCd; index parity, not prior case, controls transform.

</details>

**My notes:**

### Lesson 568

**Challenge - toTitleCase()**

**Explanation.** Title case requires identifying word boundaries and casing rules. Names, acronyms and punctuation may need special handling.

**Practice / apply.** Test multiple spaces, hyphens and mixed-case words according to the prompt.

#### Worked example

```js
// Contract: Normalize whitespace; uppercase first character of each word and lowercase the rest.
// Example invocation: titleCase(' hello WORLD ')
// Expected: 'Hello World'
```

**Expected result / takeaway:** Normalize whitespace; uppercase first character of each word and lowercase the rest. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Empty tokens must be filtered before indexing first character.

#### Practice problem and solution

**Problem:** titleCase('   ')?

<details>
<summary>Show solution</summary>

Empty string.

</details>

**My notes:**

### Lesson 569

**Solution - toTitleCase()**

**Explanation.** A common implementation splits into words, transforms initial/remaining characters and joins; preserve delimiters if required.

**Practice / apply.** Avoid indexing an empty token without a guard.

#### Worked example

```js
const titleCase=s=>s.trim().toLowerCase().split(/\s+/).filter(Boolean).map(w=>w[0].toUpperCase()+w.slice(1)).join(' ');
console.log(titleCase(' hello WORLD '));
```

**Expected result / takeaway:** Expected 'Hello World'. O(n); filter empty tokens before indexing.

#### Deeper understanding

Title casing in this lab is a simple word rule, not locale-aware typography.

#### Practice problem and solution

**Problem:** titleCase('a   BIRD')?

<details>
<summary>Show solution</summary>

A Bird; repeated spaces normalized.

</details>

**My notes:**

### Lesson 570

**Challenge - Definitely Not FizzBuzz**

**Explanation.** FizzBuzz variants map divisibility conditions to outputs. Evaluate combined conditions before individual ones if the contract requires a combined label.

**Practice / apply.** Test multiples of both divisors and ordinary values.

#### Worked example

```js
// Contract: Return Fizz for multiples of 3, Buzz for 5, FizzBuzz for both, otherwise decimal string.
// Example invocation: fizzBuzz(15)
// Expected: 'FizzBuzz'
```

**Expected result / takeaway:** Return Fizz for multiples of 3, Buzz for 5, FizzBuzz for both, otherwise decimal string. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Combined divisibility case must not be swallowed by earlier branch.

#### Practice problem and solution

**Problem:** fizzBuzz(30)?

<details>
<summary>Show solution</summary>

FizzBuzz.

</details>

**My notes:**

### Lesson 571

**Solution - Definitely Not FizzBuzz**

**Explanation.** Use modulo to test divisibility and make precedence explicit; avoid overlapping branches that swallow the combined case.

**Practice / apply.** Compare if/else ordering with accumulating labels.

#### Worked example

```js
const fizzBuzz=n=>(n%3===0?'Fizz':'')+(n%5===0?'Buzz':'')||String(n);
console.log(fizzBuzz(15));
```

**Expected result / takeaway:** Expected 'FizzBuzz'. O(1) for fixed-width numeric inputs, plus output length.

#### Deeper understanding

Modulo tests divisibility, while output contract always returns string.

#### Practice problem and solution

**Problem:** fizzBuzz(7) and fizzBuzz(10)?

<details>
<summary>Show solution</summary>

'7' and 'Buzz'.

</details>

**My notes:**

### Lesson 572

**Challenge - Emojify!**

**Explanation.** Emoji transformations map known tokens or properties to emoji output; define behavior for unknown inputs.

**Practice / apply.** Test known mapping, unknown mapping and empty input.

#### Worked example

```js
// Contract: Replace exact whitespace-delimited known words using a provided Map; preserve unknown words.
// Example invocation: emojify('cat dog',new Map([['cat','🐱']]))
// Expected: '🐱 dog'
```

**Expected result / takeaway:** Replace exact whitespace-delimited known words using a provided Map; preserve unknown words. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Match tokens exactly; unknown mapping falls back to original.

#### Practice problem and solution

**Problem:** Map cat→🐱; emojify('cat cats')?

<details>
<summary>Show solution</summary>

🐱 cats.

</details>

**My notes:**

### Lesson 573

**Solution - Emojify!**

**Explanation.** A lookup object or Map keeps mappings separate from transformation logic. Preserve original input when fallback policy calls for it.

**Practice / apply.** Compare exact token lookup with accidental substring replacement.

#### Worked example

```js
const emojify=(s,m)=>s.trim().split(/\s+/).filter(Boolean).map(w=>m.get(w)??w).join(' ');
console.log(emojify('cat dog',new Map([['cat','🐱']])));
```

**Expected result / takeaway:** Expected '🐱 dog'. O(n) input/output length assuming expected constant-time map lookup.

#### Deeper understanding

Use Map.get with nullish fallback, not substring replace.

#### Practice problem and solution

**Problem:** Map dog→🐶; emojify('dog dog')?

<details>
<summary>Show solution</summary>

🐶 🐶.

</details>

**My notes:**

### Lesson 574

**Challenge: Is it an Anagram?**

**Explanation.** Anagrams have equal character multiplicities under specified normalization. Sorting or frequency counting can establish equivalence.

**Practice / apply.** Test repeated characters, unequal lengths and case rules.

#### Worked example

```js
// Contract: Compare ASCII alphanumeric character multisets ignoring case and punctuation.
// Example invocation: anagram('Dormitory','Dirty room')
// Expected: true
```

**Expected result / takeaway:** Compare ASCII alphanumeric character multisets ignoring case and punctuation. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Anagrams require equal multiplicities, not just same distinct characters.

#### Practice problem and solution

**Problem:** anagram('aab','abb')?

<details>
<summary>Show solution</summary>

false.

</details>

**My notes:**

### Lesson 575

**Solution - Is It an Anagram?**

**Explanation.** Sorting normalized strings costs O(n log n); frequency maps can achieve expected O(n).

**Practice / apply.** Compare both implementations and explain handling of Unicode.

#### Worked example

```js
const signature=s=>[...s.toLowerCase().replace(/[^a-z0-9]/g,'')].sort().join('');
const anagram=(a,b)=>signature(a)===signature(b);
console.log(anagram('Dormitory','Dirty room'));
```

**Expected result / takeaway:** Expected true. O(k log k) for similar length k; counts can reduce to O(k) for a bounded alphabet.

#### Deeper understanding

Canonical sorting is simple but O(k log k).

#### Practice problem and solution

**Problem:** anagram('A! b','ba')?

<details>
<summary>Show solution</summary>

true under defined normalization.

</details>

**My notes:**

### Lesson 576

**Challenge - Decode an Alien Message**

**Explanation.** A decoding challenge applies an explicit mapping or inverse transformation. Identify whether mapping is one-to-one and what unknown symbols mean.

**Practice / apply.** Build tiny encoded/decoded fixtures from the prompt.

#### Worked example

```js
// Contract: Apply a character mapping to a message, leaving unknown symbols unchanged.
// Example invocation: decode('abc',new Map([['a','x']]))
// Expected: 'xbc'
```

**Expected result / takeaway:** Apply a character mapping to a message, leaving unknown symbols unchanged. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

A decoding map may not be invertible if several inputs map to same output.

#### Practice problem and solution

**Problem:** Map a→x; decode('aba')?

<details>
<summary>Show solution</summary>

xbx; unknown b preserved.

</details>

**My notes:**

### Lesson 577

**Solution - Decode an Alien Message**

**Explanation.** Use the supplied mapping/rules rather than hardcoding outputs. Handle unmapped tokens deterministically.

**Practice / apply.** Round-trip encode/decode where possible and test unknown symbols.

#### Worked example

```js
const decode=(s,m)=>[...s].map(c=>m.get(c)??c).join('');
console.log(decode('abc',new Map([['a','x']])));
```

**Expected result / takeaway:** Expected 'xbc'. O(n) expected; lookup once per character.

#### Deeper understanding

Lookup per character preserves unknown characters.

#### Practice problem and solution

**Problem:** Map a→x,b→y; decode('abc')?

<details>
<summary>Show solution</summary>

xyc.

</details>

**My notes:**

### Lesson 578

**Challenge - Palindromes**

**Explanation.** Palindromes require a defined normalization policy and symmetric equality.

**Practice / apply.** Test empty, one-character, odd/even length and punctuation.

#### Worked example

```js
// Contract: Ignore non-ASCII-alphanumeric characters and case, then compare symmetric sequence.
// Example invocation: isPalindrome('Never odd or even')
// Expected: true
```

**Expected result / takeaway:** Ignore non-ASCII-alphanumeric characters and case, then compare symmetric sequence. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Decide normalized alphabet before implementing palindrome.

#### Practice problem and solution

**Problem:** isPalindrome('!')?

<details>
<summary>Show solution</summary>

true under empty-normalized-string policy.

</details>

**My notes:**

### Lesson 579

**Solution - Palindromes**

**Explanation.** Two pointers compare from both ends and exit early; reversing a copied string is simpler but uses extra storage.

**Practice / apply.** Explain the chosen complexity and normalization assumptions.

#### Worked example

```js
function isPalindrome(s){s=s.toLowerCase().replace(/[^a-z0-9]/g,'');return s===[...s].reverse().join('');}
console.log(isPalindrome('Never odd or even'));
```

**Expected result / takeaway:** Expected true. O(n) time and extra space; two pointers avoid reverse copy after normalization.

#### Deeper understanding

Reverse copy is easy to inspect; two pointers reduce extra copies.

#### Practice problem and solution

**Problem:** isPalindrome('No lemon, no melon')?

<details>
<summary>Show solution</summary>

true.

</details>

**My notes:**

### Lesson 580

**Challenge - Save Grandpa's Password**

**Explanation.** Treat the password-themed challenge as string/array transformation on fictional data, not real credentials.

**Practice / apply.** Identify the required output and test edge cases with dummy values only.

#### Worked example

```js
// Contract: Fictional password-themed string exercise: reverse characters. Never use reversal as password storage.
// Example invocation: reversePuzzle('abc')
// Expected: 'cba'
```

**Expected result / takeaway:** Fictional password-themed string exercise: reverse characters. Never use reversal as password storage. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

This fictional puzzle is not password storage or encryption.

#### Practice problem and solution

**Problem:** reversePuzzle('')?

<details>
<summary>Show solution</summary>

Empty string.

</details>

**My notes:**

### Lesson 581

**Solution - Save Grandpa's Password**

**Explanation.** Implement the exact transformation with clear pure functions and no real password data in logs or fixtures.

**Practice / apply.** Compare your solution with sample outputs; do not reuse as password security advice.

#### Worked example

```js
const reversePuzzle=s=>[...s].reverse().join('');
console.log(reversePuzzle('abc'));
```

**Expected result / takeaway:** Expected 'cba'. O(n); this is a string transformation, not a security mechanism.

#### Deeper understanding

Code-point reversal preserves surrogate pairs but not necessarily grapheme clusters.

#### Practice problem and solution

**Problem:** reversePuzzle('a🌷')?

<details>
<summary>Show solution</summary>

🌷a.

</details>

**My notes:**

### Lesson 582

**Challenge - Frequency of Letters in Your Name**

**Explanation.** Frequency counting maps each character to occurrence count; decide whether spaces and case are included.

**Practice / apply.** Count a short repeated-letter string and inspect the map.

#### Worked example

```js
// Contract: Count lowercase ASCII letters, ignoring punctuation and spaces.
// Example invocation: frequencies('Anna!')
// Expected: Map { 'a' => 2, 'n' => 2 }
```

**Expected result / takeaway:** Count lowercase ASCII letters, ignoring punctuation and spaces. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Frequency output order follows first encounter when using Map.

#### Practice problem and solution

**Problem:** frequencies('Bob')?

<details>
<summary>Show solution</summary>

b→2,o→1.

</details>

**My notes:**

### Lesson 583

**Solution - Frequency of Letters in Your Name**

**Explanation.** Increment counts with (map.get(c) ?? 0)+1; preserve order or sort output as the prompt requires.

**Practice / apply.** Test empty input and repeated letters.

#### Worked example

```js
function frequencies(s){const m=new Map();for(const c of s.toLowerCase().replace(/[^a-z]/g,''))m.set(c,(m.get(c)??0)+1);return m;}
console.log(frequencies('Anna!'));
```

**Expected result / takeaway:** Expected Map { 'a' => 2, 'n' => 2 }. O(n) expected; at most 26 count keys.

#### Deeper understanding

Normalization and counts are separate stages.

#### Practice problem and solution

**Problem:** frequencies('A a! B')?

<details>
<summary>Show solution</summary>

a→2,b→1.

</details>

**My notes:**

### Lesson 584

**Challenge: Chef Mario's Recipe Book**

**Explanation.** A recipe-book task likely manipulates structured records; inspect the exact fields and requested operation before coding.

**Practice / apply.** Define a small fixture with multiple recipes and missing/empty ingredients.

#### Worked example

```js
// Contract: Return recipe names that contain every required ingredient.
// Example invocation: matchingRecipes([{name:'Soup',ingredients:['salt','water']}],['salt'])
// Expected: ['Soup']
```

**Expected result / takeaway:** Return recipe names that contain every required ingredient. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Every required ingredient must be present; empty requirement is vacuously true.

#### Practice problem and solution

**Problem:** Recipes Soup(salt), Salad(lettuce); required []?

<details>
<summary>Show solution</summary>

Both names.

</details>

**My notes:**

### Lesson 585

**Solution Pt 2: Chef Mario's Recipe Book**

**Explanation.** Use object/array transformations that preserve required fields without unintended mutation.

**Practice / apply.** Compare input before and after; test unknown keys and empty collections.

#### Worked example

```js
const matchingRecipes=(recipes,required)=>recipes.filter(r=>required.every(x=>r.ingredients.includes(x))).map(r=>r.name);
console.log(matchingRecipes([{name:'Soup',ingredients:['salt','water']}],['salt']));
```

**Expected result / takeaway:** Expected ['Soup']. O(R·K·I) worst case for R recipes, K requirements, I ingredients per recipe; Sets improve repeated membership.

#### Deeper understanding

Set membership can improve repeated ingredient checks.

#### Practice problem and solution

**Problem:** Required salt+water, soup has salt only: match?

<details>
<summary>Show solution</summary>

No; every required ingredient must be present.

</details>

**My notes:**

### Lesson 586

**Challenge - Pumpkin's Prizes**

**Explanation.** Prize calculations require translating rules into arithmetic or selection conditions.

**Practice / apply.** Test boundary scores, ties and invalid inputs according to the challenge.

#### Worked example

```js
// Contract: Award gold for ≥90, silver ≥75, bronze ≥60, none below 60.
// Example invocation: prize(75)
// Expected: 'silver'
```

**Expected result / takeaway:** Award gold for ≥90, silver ≥75, bronze ≥60, none below 60. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Thresholds are inclusive and evaluated from highest to lowest.

#### Practice problem and solution

**Problem:** prize(90), prize(60), prize(59)?

<details>
<summary>Show solution</summary>

gold, bronze, none.

</details>

**My notes:**

### Lesson 587

**Solution - Pumpkin's Prizes**

**Explanation.** Use clear predicates and aggregation, with explicit initial accumulator values.

**Practice / apply.** Compare a loop with reduce; test empty collections.

#### Worked example

```js
const prize=s=>s>=90?'gold':s>=75?'silver':s>=60?'bronze':'none';
console.log(prize(75));
```

**Expected result / takeaway:** Expected 'silver'. O(1); check thresholds high to low.

#### Deeper understanding

Order matters when predicates overlap.

#### Practice problem and solution

**Problem:** prize(75), prize(89)?

<details>
<summary>Show solution</summary>

silver, silver.

</details>

**My notes:**

### Lesson 588

**Challenge - Count the Scrimba Students**

**Explanation.** Counting students involves deciding whether to count records, unique IDs or nested group totals.

**Practice / apply.** Test empty groups and duplicate names/IDs based on the prompt.

#### Worked example

```js
// Contract: Count every student record across groups, not distinct identities.
// Example invocation: countStudents([[1,2],[],[3]])
// Expected: 3
```

**Expected result / takeaway:** Count every student record across groups, not distinct identities. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Counting records differs from counting distinct IDs.

#### Practice problem and solution

**Problem:** countStudents([[1,1],[2]])?

<details>
<summary>Show solution</summary>

3; duplicates count as records.

</details>

**My notes:**

### Lesson 589

**Solution - Count the Scrimba Students**

**Explanation.** Use reduce for nested totals or Set for distinct identities; choose the operation matching the actual requirement.

**Practice / apply.** Verify counts by hand on a tiny fixture.

#### Worked example

```js
const countStudents=groups=>groups.reduce((n,g)=>n+g.length,0);
console.log(countStudents([[1,2],[],[3]]));
```

**Expected result / takeaway:** Expected 3. O(number of groups); empty groups contribute zero.

#### Deeper understanding

Group lengths can be summed without flattening.

#### Practice problem and solution

**Problem:** countStudents([[],[]])?

<details>
<summary>Show solution</summary>

0.

</details>

**My notes:**

### Lesson 590

**Challenge - Pizza Night?**

**Explanation.** Pizza-night tasks often involve quantities, prices or grouping; model the exact inputs and rounding rules.

**Practice / apply.** Test zero guests, exact divisibility and leftover amounts if relevant.

#### Worked example

```js
// Contract: Compute whole pizzas needed for guests × slices per guest divided by slices per pizza; nonnegative integer counts, positive divisor.
// Example invocation: pizzasNeeded(5,3,8)
// Expected: 2
```

**Expected result / takeaway:** Compute whole pizzas needed for guests × slices per guest divided by slices per pizza; nonnegative integer counts, positive divisor. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Round up to a whole number of pizzas; reject nonpositive slices per pizza.

#### Practice problem and solution

**Problem:** pizzasNeeded(4,2,8)?

<details>
<summary>Show solution</summary>

1.

</details>

**My notes:**

### Lesson 591

**Solution - Pizza Night?**

**Explanation.** Apply arithmetic or aggregation with explicit units and rounding.

**Practice / apply.** Verify boundary inputs and avoid floating-point money where totals matter.

#### Worked example

```js
function pizzasNeeded(g,p,s){if(![g,p,s].every(Number.isSafeInteger)||g<0||p<0||s<=0||!Number.isSafeInteger(g*p))throw Error('Invalid counts');return Math.ceil(g*p/s);}
console.log(pizzasNeeded(5,3,8));
```

**Expected result / takeaway:** Expected 2. O(1); round up and reject invalid/overflowing inputs.

#### Deeper understanding

Avoid silent overflow; check integer counts and product.

#### Practice problem and solution

**Problem:** pizzasNeeded(5,2,8)?

<details>
<summary>Show solution</summary>

2; 10 slices need 2 pizzas.

</details>

**My notes:**

### Lesson 592

**Challenge - Find Free Podcasts**

**Explanation.** Filter podcasts by the stated free criterion; distinguish booleans, price zero and missing values.

**Practice / apply.** Create free, paid and unknown-price fixture records.

#### Worked example

```js
// Contract: Select titles whose priceCents is exactly numeric zero; missing price does not mean free.
// Example invocation: freePodcasts([{title:'Free',priceCents:0},{title:'Paid',priceCents:1}])
// Expected: ['Free']
```

**Expected result / takeaway:** Select titles whose priceCents is exactly numeric zero; missing price does not mean free. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Missing price is not equivalent to zero.

#### Practice problem and solution

**Problem:** Records priceCents undefined and 0: which free?

<details>
<summary>Show solution</summary>

Only exactly zero.

</details>

**My notes:**

### Lesson 593

**Solution - Find Free Podcasts**

**Explanation.** Use filter with a precise predicate, then map the requested output fields.

**Practice / apply.** Verify missing values are not accidentally treated as free.

#### Worked example

```js
const freePodcasts=xs=>xs.filter(p=>p.priceCents===0).map(p=>p.title);
console.log(freePodcasts([{title:'Free',priceCents:0},{title:'Paid',priceCents:1}]));
```

**Expected result / takeaway:** Expected ['Free']. O(n) time and O(n) output in worst case.

#### Deeper understanding

Strict numeric comparison avoids coercing '0' or null.

#### Practice problem and solution

**Problem:** priceCents='0': free?

<details>
<summary>Show solution</summary>

No under numeric contract.

</details>

**My notes:**

### Lesson 594

**Challenge - Candy Sale**

**Explanation.** Sale calculations require applying discount and quantity rules consistently.

**Practice / apply.** Test no discount, maximum discount and quantity boundaries.

#### Worked example

```js
// Contract: Apply integer discount percentage to each line total, round each line to minor units, sum.
// Example invocation: candyTotal([{priceCents:100,quantity:2}],25)
// Expected: 150
```

**Expected result / takeaway:** Apply integer discount percentage to each line total, round each line to minor units, sum. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Discount rounding policy is part of monetary contract.

#### Practice problem and solution

**Problem:** 2 items at 101 cents, 50% discount applied to line total?

<details>
<summary>Show solution</summary>

101 cents.

</details>

**My notes:**

### Lesson 595

**Solution - Candy Sale**

**Explanation.** Use integer minor units or explicit rounding for currency; avoid mutating original item prices.

**Practice / apply.** Compare line-level rounding with total-level rounding if specified.

#### Worked example

```js
function candyTotal(xs,d){if(!Number.isInteger(d)||d<0||d>100)throw Error('Invalid discount');return xs.reduce((s,x)=>s+Math.round(x.priceCents*x.quantity*(100-d)/100),0);}
console.log(candyTotal([{priceCents:100,quantity:2}],25));
```

**Expected result / takeaway:** Expected 150. O(n); assume nonnegative safe-integer line totals and intermediates; production currency rounding must be explicit.

#### Deeper understanding

Line-level rounding can differ from total-level rounding.

#### Practice problem and solution

**Problem:** One item 99 cents at 10% off?

<details>
<summary>Show solution</summary>

89 cents after Math.round(89.1).

</details>

**My notes:**

### Lesson 596

**Challenge - Shopping Cart**

**Explanation.** Shopping-cart challenges aggregate item quantities and costs under a defined contract.

**Practice / apply.** Test empty cart, multiple quantities and repeated products.

#### Worked example

```js
// Contract: Sum item price in minor currency units × quantity, with empty cart total 0.
// Example invocation: cartTotal([{priceCents:100,quantity:3}])
// Expected: 300
```

**Expected result / takeaway:** Sum item price in minor currency units × quantity, with empty cart total 0. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Cart total multiplies unit price by quantity; empty cart identity is zero.

#### Practice problem and solution

**Problem:** 199 cents × 3 and 50 cents × 2?

<details>
<summary>Show solution</summary>

697 cents.

</details>

**My notes:**

### Lesson 597

**Solution - Shopping Cart**

**Explanation.** Use reduce with an initial zero or structured accumulator; validate numeric inputs.

**Practice / apply.** Compare computed total with hand-calculated fixture.

#### Worked example

```js
const cartTotal=xs=>xs.reduce((s,x)=>s+x.priceCents*x.quantity,0);
console.log(cartTotal([{priceCents:100,quantity:3}]));
```

**Expected result / takeaway:** Expected 300. O(n), O(1) auxiliary; inputs and sum must remain safe integers.

#### Deeper understanding

Check safe integer range in production monetary arithmetic.

#### Practice problem and solution

**Problem:** cartTotal([])?

<details>
<summary>Show solution</summary>

0.

</details>

**My notes:**

### Lesson 598

**Challenge - Total Savory Items**

**Explanation.** Filter savory items using the supplied category field or predicate; clarify whether total means count or amount.

**Practice / apply.** Test multiple categories and an empty selection.

#### Worked example

```js
// Contract: Sum quantities of savory items only; category equality is exact.
// Example invocation: savoryCount([{category:'savory',quantity:2},{category:'sweet',quantity:4}])
// Expected: 2
```

**Expected result / takeaway:** Sum quantities of savory items only; category equality is exact. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Category matching is exact in this exercise.

#### Practice problem and solution

**Problem:** savory 2, sweet 7, savory 3: total?

<details>
<summary>Show solution</summary>

5.

</details>

**My notes:**

### Lesson 599

**Solution - Total Savory Items**

**Explanation.** Combine filter and reduce or one pass to calculate the required aggregate.

**Practice / apply.** Compare outputs and handle zero matching items.

#### Worked example

```js
const savoryCount=xs=>xs.reduce((s,x)=>s+(x.category==='savory'?x.quantity:0),0);
console.log(savoryCount([{category:'savory',quantity:2},{category:'sweet',quantity:4}]));
```

**Expected result / takeaway:** Expected 2. O(n), O(1) extra.

#### Deeper understanding

Sum quantity, not number of matching rows.

#### Practice problem and solution

**Problem:** No savory items: result?

<details>
<summary>Show solution</summary>

0.

</details>

**My notes:**

### Lesson 600

**Challenge - Holiday Gift Shopping**

**Explanation.** Gift-shopping exercises may filter by budget or calculate totals; clarify whether constraints apply per item or basket.

**Practice / apply.** Write fixtures at exactly the budget boundary.

#### Worked example

```js
// Contract: Return item names priced at or below a per-item budget inclusive.
// Example invocation: affordableGifts([{name:'Pen',priceCents:100}],100)
// Expected: ['Pen']
```

**Expected result / takeaway:** Return item names priced at or below a per-item budget inclusive. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Budget applies to each item independently, not sum of basket.

#### Practice problem and solution

**Problem:** Prices 50,100,101; budget 100?

<details>
<summary>Show solution</summary>

First two items qualify.

</details>

**My notes:**

### Lesson 601

**Solution - Holiday Gift Shopping**

**Explanation.** Separate selection predicates from aggregation and use clear names for quantities and costs.

**Practice / apply.** Test over-budget and exact-budget behavior.

#### Worked example

```js
const affordableGifts=(xs,budget)=>xs.filter(x=>x.priceCents<=budget).map(x=>x.name);
console.log(affordableGifts([{name:'Pen',priceCents:100}],100));
```

**Expected result / takeaway:** Expected ['Pen']. O(n); this is filtering, not knapsack/basket optimization.

#### Deeper understanding

Use inclusive comparison per specified contract.

#### Practice problem and solution

**Problem:** Price exactly budget qualifies?

<details>
<summary>Show solution</summary>

Yes.

</details>

**My notes:**

### Lesson 602

**Challenge - Collect Unique Genre Tags**

**Explanation.** Unique genre tags require flattening nested tag arrays and deduplicating under a defined equality policy.

**Practice / apply.** Test repeated tags, empty arrays and case variations.

#### Worked example

```js
// Contract: Flatten genre tags and deduplicate exact strings, preserving first encounter order.
// Example invocation: genreTags([{tags:['a','b']},{tags:['b','c']}])
// Expected: ['a','b','c']
```

**Expected result / takeaway:** Flatten genre tags and deduplicate exact strings, preserving first encounter order. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Set preserves insertion order; deduplication does not normalize strings.

#### Practice problem and solution

**Problem:** Tags ['a','b'] and ['b','A']?

<details>
<summary>Show solution</summary>

['a','b','A'].

</details>

**My notes:**

### Lesson 603

**Solution Pt 2: Collect Unique Genre Tags**

**Explanation.** Use flatMap and Set where exact string equality matches requirements; normalize only if specified.

**Practice / apply.** Convert Set to array and check output order.

#### Worked example

```js
const genreTags=xs=>[...new Set(xs.flatMap(x=>x.tags))];
console.log(genreTags([{tags:['a','b']},{tags:['b','c']}]));
```

**Expected result / takeaway:** Expected ['a','b','c']. O(total tags) expected; O(unique tags) plus flattened array storage.

#### Deeper understanding

Flattened input may require extra allocation; streaming nested loops avoid it.

#### Practice problem and solution

**Problem:** Empty tag arrays mixed with ['jazz','jazz']?

<details>
<summary>Show solution</summary>

['jazz'].

</details>

**My notes:**

### Lesson 604

**Challenge - Welcome Aboard Scrimba Airlines**

**Explanation.** Airline-themed transformation tasks operate on structured passenger or booking records; read field and ordering requirements carefully.

**Practice / apply.** Create test records with optional fields and repeated names.

#### Worked example

```js
// Contract: Return name and seat labels in original passenger order.
// Example invocation: boardingLabels([{name:'A',seat:'2B'}])
// Expected: ['A — 2B']
```

**Expected result / takeaway:** Return name and seat labels in original passenger order. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Output labels preserve source order and field formatting.

#### Practice problem and solution

**Problem:** Passengers A/2B and B/1A: label order?

<details>
<summary>Show solution</summary>

A — 2B, then B — 1A.

</details>

**My notes:**

### Lesson 605

**Solution - Welcome Aboard Scrimba Airlines**

**Explanation.** Map input objects to the required representation; avoid mutating passenger data or exposing unnecessary fields.

**Practice / apply.** Test stable ordering and missing values.

#### Worked example

```js
const boardingLabels=xs=>xs.map(x=>x.name+' — '+x.seat);
console.log(boardingLabels([{name:'A',seat:'2B'}]));
```

**Expected result / takeaway:** Expected ['A — 2B']. O(n) plus output string lengths; original array is unchanged.

#### Deeper understanding

Map returns a new array; it doesn't mutate source records.

#### Practice problem and solution

**Problem:** boardingLabels([])?

<details>
<summary>Show solution</summary>

[].

</details>

**My notes:**

### Lesson 606

**Challenge - Popularity Contest**

**Explanation.** Popularity contests require a metric such as counts or votes and a tie-breaking rule.

**Practice / apply.** Build fixtures with a clear winner, tie and no votes.

#### Worked example

```js
// Contract: Find the most frequent vote; ties use first-seen name; empty returns null.
// Example invocation: winner(['A','B','B','A'])
// Expected: 'A'
```

**Expected result / takeaway:** Find the most frequent vote; ties use first-seen name; empty returns null. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Tie rule is first encountered vote, not alphabetical name.

#### Practice problem and solution

**Problem:** Votes B,A,A,B: winner?

<details>
<summary>Show solution</summary>

B.

</details>

**My notes:**

### Lesson 607

**Solution - Popularity Contest**

**Explanation.** Count votes with Map or reduce and select maximum under explicit tie policy.

**Practice / apply.** Compare sorting with single-pass max selection.

#### Worked example

```js
function winner(votes){const m=new Map();for(const v of votes)m.set(v,(m.get(v)??0)+1);let best=null,max=0;for(const [name,n] of m)if(n>max){best=name;max=n;}return best;}
console.log(winner(['A','B','B','A']));
```

**Expected result / takeaway:** Expected 'A'. O(n) expected, O(unique names) memory.

#### Deeper understanding

Build counts first, then choose maximum in encounter order.

#### Practice problem and solution

**Problem:** winner([])?

<details>
<summary>Show solution</summary>

null.

</details>

**My notes:**

### Lesson 608

**Challenge - Night at the Scrimbies**

**Explanation.** An awards/event-themed challenge may combine filtering, grouping and formatting; separate those stages according to the prompt.

**Practice / apply.** Test empty nominations and duplicate entries as appropriate.

#### Worked example

```js
// Contract: Group award names by category, preserving input order within groups.
// Example invocation: groupAwards([{category:'Design',name:'A'}])
// Expected: Map { 'Design' => ['A'] }
```

**Expected result / takeaway:** Group award names by category, preserving input order within groups. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Grouping preserves insertion order of groups and names.

#### Practice problem and solution

**Problem:** Design/A, Code/B, Design/C?

<details>
<summary>Show solution</summary>

Design→[A,C], Code→[B].

</details>

**My notes:**

### Lesson 609

**Solution - Night at the Scrimbies**

**Explanation.** Use a pure pipeline with named intermediate results rather than dense nested expressions.

**Practice / apply.** Confirm output shape and original input preservation.

#### Worked example

```js
function groupAwards(xs){const m=new Map();for(const x of xs){if(!m.has(x.category))m.set(x.category,[]);m.get(x.category).push(x.name);}return m;}
console.log(groupAwards([{category:'Design',name:'A'}]));
```

**Expected result / takeaway:** Expected Map { 'Design' => ['A'] }. O(n) expected, O(n) grouped output space.

#### Deeper understanding

Use Map rather than dynamic object keys for arbitrary category names.

#### Practice problem and solution

**Problem:** groupAwards([])?

<details>
<summary>Show solution</summary>

Empty Map.

</details>

**My notes:**

### Lesson 610

**Challenge - Save the Weekend**

**Explanation.** Weekend planning tasks often involve dates or availability; clarify exact constraints, timezone and ordering where relevant.

**Practice / apply.** Test boundary days and overlapping availability if part of the prompt.

#### Worked example

```js
// Contract: Return common day labels, deduplicated and in first-list order.
// Example invocation: commonDays(['Sat','Sun'],['Sun'])
// Expected: ['Sun']
```

**Expected result / takeaway:** Return common day labels, deduplicated and in first-list order. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Use exact day-label equality and first-list order.

#### Practice problem and solution

**Problem:** ['Sun','Sat','Sun'] intersect ['Sat','Sun']?

<details>
<summary>Show solution</summary>

['Sun','Sat'].

</details>

**My notes:**

### Lesson 611

**Solution - Save the Weekend**

**Explanation.** Apply explicit predicates and ordering rather than depending on locale-specific date parsing or implicit coercion.

**Practice / apply.** Compare with sample outputs and test the simplest edge case.

#### Worked example

```js
const commonDays=(a,b)=>{const other=new Set(b);return [...new Set(a)].filter(x=>other.has(x));};
console.log(commonDays(['Sat','Sun'],['Sun']));
```

**Expected result / takeaway:** Expected ['Sun']. O(n+m) expected; no locale/date parsing for this explicit day-label contract.

#### Deeper understanding

Set lookup deduplicates while preserving source order.

#### Practice problem and solution

**Problem:** Disjoint availability lists?

<details>
<summary>Show solution</summary>

[].

</details>

**My notes:**

### Lesson 612

**Challenge - Find Anagrams in an Array**

**Explanation.** Grouping or finding anagrams in an array can use canonical sorted-character keys or frequency signatures.

**Practice / apply.** Test repeated words and multiple groups; define case/Unicode policy.

#### Worked example

```js
// Contract: Group words by case-insensitive ASCII alphanumeric signature; retain only groups of size at least two.
// Example invocation: anagramGroups(['eat','tea','tan','ate','nat','bat'])
// Expected: [['eat','tea','ate'],['tan','nat']]
```

**Expected result / takeaway:** Group words by case-insensitive ASCII alphanumeric signature; retain only groups of size at least two. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Canonical signature groups words with same normalized character counts.

#### Practice problem and solution

**Problem:** ['ab','ba','abc']?

<details>
<summary>Show solution</summary>

[['ab','ba']].

</details>

**My notes:**

### Lesson 613

**Solution - Find Anagrams in an Array**

**Explanation.** Build a Map from canonical signature to word group; return only the groups or pairs requested by the contract.

**Practice / apply.** Compare O(n k log k) sorting signatures with bounded-alphabet counting.

#### Worked example

```js
const signature=s=>[...s.toLowerCase().replace(/[^a-z0-9]/g,'')].sort().join('');
function anagramGroups(xs){const m=new Map();for(const w of xs){const k=signature(w);if(!m.has(k))m.set(k,[]);m.get(k).push(w);}return [...m.values()].filter(g=>g.length>=2);}
console.log(anagramGroups(['eat','tea','tan','ate','nat','bat']));
```

**Expected result / takeaway:** Expected [['eat','tea','ate'],['tan','nat']]. O(nk log k) for n words length k; group order is first signature occurrence.

#### Deeper understanding

Only groups size ≥2 retained; preserve signature encounter order.

#### Practice problem and solution

**Problem:** ['a','b','c']?

<details>
<summary>Show solution</summary>

[]; no anagram pairs.

</details>

**My notes:**

### Lesson 614

**Challenge - Emoji Flower Bed**

**Explanation.** An emoji flower-bed task may generate a repeated sequence or grid; identify dimensions and exact output structure.

**Practice / apply.** Test zero/one dimensions and required row separators.

#### Worked example

```js
// Contract: Generate a rows×cols emoji grid with newline separators; nonnegative bounded integer dimensions.
// Example invocation: flowerBed(2,2,'🌷')
// Expected: '🌷🌷\n🌷🌷'
```

**Expected result / takeaway:** Generate a rows×cols emoji grid with newline separators; nonnegative bounded integer dimensions. Test empty/minimal input, boundary values and repeated elements where applicable; the next lesson supplies the implementation.

#### Deeper understanding

Bound output allocation including row separators; zero dimensions need explicit policy.

#### Practice problem and solution

**Problem:** flowerBed(1,3,'x')?

<details>
<summary>Show solution</summary>

xxx.

</details>

**My notes:**

### Lesson 615

**Solution - Emoji Flower Bed**

**Explanation.** Use explicit loops or Array.from with independent rows; avoid shared array references created by fill with an object.

**Practice / apply.** Compare output dimensions and emoji handling against fixtures.

#### Worked example

```js
function flowerBed(r,c,emoji='🌷'){if(!Number.isInteger(r)||!Number.isInteger(c)||r<0||c<0||r>10000||c>10000||r*c>10000)throw Error('Invalid dimensions');return Array.from({length:r},()=>emoji.repeat(c)).join('\n');}
console.log(flowerBed(2,2,'🌷'));
```

**Expected result / takeaway:** Expected '🌷🌷\n🌷🌷'. O(output length), including row separators and emoji length; bound output allocation.

#### Integrated practice source and assertions

```js
// practice.mjs
const words = s => s.trim().split(/\s+/).filter(Boolean);
export const panic = s => words(s).map(w=>w.toUpperCase()+'!').join('');
export const whisper = s => 'shh... '+s.trim().toLowerCase().replace(/!+$/,'');
export const alternatingCaps = s => [...s].map((c,i)=>i%2?c.toLowerCase():c.toUpperCase()).join('');
export const titleCase = s => words(s.toLowerCase()).map(w=>w[0].toUpperCase()+w.slice(1)).join(' ');
export function fizzBuzz(n) {
  return (n%3===0?'Fizz':'')+(n%5===0?'Buzz':'') || String(n);
}
export const emojify = (s,dict) => words(s).map(w=>dict.get(w)??w).join(' ');
const normalized = s => s.toLowerCase().replace(/[^a-z0-9]/g,'');
const signature = s => [...normalized(s)].sort().join('');
export const anagram = (a,b) => signature(a)===signature(b);
export const decode = (s,dict) => [...s].map(c=>dict.get(c)??c).join('');
export const isPalindrome = s => {
  const n=normalized(s);
  return n===[...n].reverse().join('');
};
export const reversePuzzle = s => [...s].reverse().join('');
export function frequencies(s) {
  const counts=new Map();
  for(const c of s.toLowerCase().replace(/[^a-z]/g,'')) counts.set(c,(counts.get(c)??0)+1);
  return counts;
}
export const matchingRecipes = (recipes,required) => recipes
  .filter(r=>required.every(x=>r.ingredients.includes(x))).map(r=>r.name);
export const prize = score => score>=90?'gold':score>=75?'silver':score>=60?'bronze':'none';
export const countStudents = groups => groups.reduce((n,g)=>n+g.length,0);
export function pizzasNeeded(guests,perGuest,perPizza) {
  if(![guests,perGuest,perPizza].every(Number.isSafeInteger)||
    guests<0||perGuest<0||perPizza<=0) throw Error('Invalid counts');
  return Math.ceil(guests*perGuest/perPizza);
}
export const freePodcasts = podcasts => podcasts.filter(p=>p.priceCents===0).map(p=>p.title);
export const candyTotal = (items,discountPercent) => {
  if(!Number.isInteger(discountPercent)||discountPercent<0||discountPercent>100)
    throw Error('Invalid discount');
  return items.reduce((sum,i)=>sum+Math.round(i.priceCents*i.quantity*(100-discountPercent)/100),0);
};
export const cartTotal = cart => cart.reduce((sum,i)=>sum+i.priceCents*i.quantity,0);
export const savoryCount = items => items.reduce((sum,i)=>sum+(i.category==='savory'?i.quantity:0),0);
export const affordableGifts = (items,budget) => items.filter(i=>i.priceCents<=budget).map(i=>i.name);
export const genreTags = items => [...new Set(items.flatMap(i=>i.tags))];
export const boardingLabels = passengers => passengers.map(p=>p.name+' — '+p.seat);
export function winner(votes) {
  const counts=new Map();
  for(const v of votes) counts.set(v,(counts.get(v)??0)+1);
  let best=null,max=0;
  for(const [name,count] of counts) if(count>max) { best=name;max=count; }
  return best;
}
export function groupAwards(records) {
  const groups=new Map();
  for(const r of records) {
    if(!groups.has(r.category)) groups.set(r.category,[]);
    groups.get(r.category).push(r.name);
  }
  return groups;
}
export const commonDays = (a,b) => {
  const other=new Set(b);
  return [...new Set(a)].filter(day=>other.has(day));
};
export function anagramGroups(items) {
  const groups=new Map();
  for(const word of items) {
    const key=signature(word);
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(word);
  }
  return [...groups.values()].filter(group=>group.length>=2);
}
export function flowerBed(rows,cols,emoji='🌷') {
  if(!Number.isInteger(rows)||!Number.isInteger(cols)||rows<0||cols<0||rows*cols>10000||rows>10000||cols>10000)
    throw Error('Invalid dimensions');
  return Array.from({length:rows},()=>emoji.repeat(cols)).join('\n');
}
```

```js
// practice.test.mjs
import assert from 'node:assert/strict';
import * as p from './practice.mjs';
assert.equal(p.panic('hello world'),'HELLO!WORLD!');
assert.equal(p.panic(''),'');
assert.equal(p.whisper('HELLO!'),'shh... hello');
assert.equal(p.alternatingCaps('abcd'),'AbCd');
assert.equal(p.titleCase(' hello WORLD '),'Hello World');
assert.equal(p.fizzBuzz(15),'FizzBuzz');assert.equal(p.fizzBuzz(7),'7');
assert.equal(p.emojify('cat dog',new Map([['cat','🐱']])),'🐱 dog');
assert.equal(p.anagram('Dormitory','Dirty room'),true);
assert.equal(p.anagram('aab','abb'),false);
assert.equal(p.decode('abc',new Map([['a','x']])),'xbc');
assert.equal(p.isPalindrome('Never odd or even'),true);
assert.equal(p.reversePuzzle('abc'),'cba');
assert.deepEqual([...p.frequencies('Anna!')],[['a',2],['n',2]]);
assert.deepEqual(p.matchingRecipes([{name:'Soup',ingredients:['salt','water']}],['salt']),['Soup']);
assert.equal(p.prize(75),'silver');
assert.equal(p.countStudents([[1,2],[],[3]]),3);
assert.equal(p.pizzasNeeded(5,3,8),2);
assert.deepEqual(p.freePodcasts([{title:'Free',priceCents:0},{title:'Paid',priceCents:1}]),['Free']);
assert.equal(p.candyTotal([{priceCents:100,quantity:2}],25),150);
assert.equal(p.cartTotal([{priceCents:100,quantity:3}]),300);
assert.equal(p.savoryCount([{category:'savory',quantity:2},{category:'sweet',quantity:4}]),2);
assert.deepEqual(p.affordableGifts([{name:'Pen',priceCents:100}],100),['Pen']);
assert.deepEqual(p.genreTags([{tags:['a','b']},{tags:['b','c']}]),['a','b','c']);
assert.deepEqual(p.boardingLabels([{name:'A',seat:'2B'}]),['A — 2B']);
assert.equal(p.winner(['A','B','B','A']),'A');
assert.deepEqual([...p.groupAwards([{category:'Design',name:'A'}])],[['Design',['A']]]);
assert.deepEqual(p.commonDays(['Sat','Sun'],['Sun']),['Sun']);
assert.deepEqual(p.anagramGroups(['eat','tea','tan','ate','nat','bat']),[['eat','tea','ate'],['tan','nat']]);
assert.equal(p.flowerBed(2,2,'🌷'),'🌷🌷\n🌷🌷');
console.log('Practice tests passed');
```

Most of these transformations are linear in the amount of input plus output. Sorting canonical signatures makes anagram comparison O(k log k) for length k; grouping n strings of similar length costs O(nk log k). Recipe matching with includes is proportional to recipes × required ingredients × ingredients per recipe; a Set can improve repeated membership checks. For money examples, inputs and products must stay in safe integer ranges; production currency rules require explicit rounding policies. The password-themed task is a fictional string puzzle only, never a credential storage strategy.

#### Deeper understanding

Each row is generated independently; output size dominates cost.

#### Practice problem and solution

**Problem:** flowerBed(2,1,'x')?

<details>
<summary>Show solution</summary>

x followed by newline then x.

</details>

**My notes:**

### Lesson 616

**What to Learn Next**

**Explanation.** Choose the next learning area based on gaps revealed by projects and recall rather than collecting more course completions.

**Practice / apply.** Build one production-style API with tests, auth, observability and deployment.

#### Worked example

```text
Next project: inventory reservation API with validated contracts, SQL constraints, auth, idempotency, tests, deployment and recovery.
```

**Expected result / takeaway:** Pick learning gaps from the project and failed recall questions, not just the next course.

#### 9. Career mastery and next steps

Practice explaining trade-offs and demonstrating a working project instead of listing technologies. A good portfolio contains a concise architecture diagram, API contract, data model, tests, deployment/recovery notes and evidence of failure handling. Review the capstone in the repository and build it in a separate workspace. Revisit missed exercises by reconstructing their invariants without notes.

**Mastery check and answers:** Why does binary search require sorted or monotonic data? Discarding half is correct only when the comparison proves the discarded region cannot contain the answer. Why does a nested while in a monotonic stack remain linear? Each item is popped at most once. Why does graph BFS need visited? Cycles otherwise cause repeated traversal. Why does a heap not replace sorting in every case? It efficiently retrieves extrema but does not provide globally sorted iteration without repeated removals. Why test empty inputs and duplicates? They expose invalid initial conditions, off-by-one errors and incorrect equality policies.

References: [MDN JavaScript](https://developer.mozilla.org/en-US/docs/Web/JavaScript), [Open Data Structures](https://opendatastructures.org/).

#### Deeper understanding

Choose next topic from evidence of skill gaps, not course collecting.

#### Practice problem and solution

**Problem:** What project demonstrates backend mastery?

<details>
<summary>Show solution</summary>

An inventory reservation API with schema constraints, idempotency, tests, auth and deployed recovery plan.

</details>

**My notes:**

### Lesson 617

**How to Utilize Your Certificate**

**Explanation.** A certificate communicates completion, while projects, code and explanations demonstrate skill.

**Practice / apply.** Add a concise credential link and evidence of practical work to your portfolio.

#### Worked example

```text
Portfolio entry: project name, problem, architecture diagram, implementation repository, test evidence, deployment/rollback and known limitations.
```

**Expected result / takeaway:** A certificate shows completion; a working project and explanations demonstrate engineering judgment.

#### Deeper understanding

Portfolio evidence should describe decisions and measurable outcomes.

#### Practice problem and solution

**Problem:** What makes certificate useful alongside projects?

<details>
<summary>Show solution</summary>

Link it with source code, architecture, test evidence and limitations; don't imply production experience unsupported by the project.

</details>

**My notes:**

