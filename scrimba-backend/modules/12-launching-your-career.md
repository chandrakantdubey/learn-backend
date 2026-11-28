# 12 — Launching Your Career

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

117 entries. Independent companion notes based on lesson titles and standard engineering knowledge, not video transcripts. Examples are illustrative; record course-specific differences in your own notes.

### Lesson 501

**Intro** · 1:07

**Concept and mental model.** Backend interviews assess problem solving, communication, correctness and trade-offs as well as syntax.

**Practice / active recall.** Practice explaining assumptions, edge cases, complexity and tests before coding.

**My notes:** <!-- Add your own observations here. -->

## Data Structures and Algorithms

### Lesson 502

**Welcome** · 2:56

**Concept and mental model.** Data structures organize state; algorithms transform it. Select structures by operations, constraints and complexity rather than familiarity.

**Practice / active recall.** Compare lookup, insertion and traversal for array, map and tree.

**My notes:** <!-- Add your own observations here. -->

### Lesson 503

**Mission: Save the Dinosaurs** · 2:52

**Concept and mental model.** Treat the dinosaur theme as a practice domain; translate narrative into inputs, outputs and invariants.

**Practice / active recall.** Define a toy population dataset and one measurable query.

**My notes:** <!-- Add your own observations here. -->

### Lesson 504

**Big O Notation** · 7:16

**Concept and mental model.** Big O describes asymptotic growth as input size increases; ignore constant factors for the bound, but benchmark actual performance separately.

**Practice / active recall.** Compare a linear loop O(n) and nested independent loops O(n²).

**My notes:** <!-- Add your own observations here. -->

### Lesson 505

**Challenge: Time Complexity Analysis** · 4:09

**Concept and mental model.** Analyze loops by iteration counts, including dependent loops and early termination. Distinguish worst, average and best cases.

**Practice / active recall.** Analyze a loop that halves n and one that visits every pair.

**My notes:** <!-- Add your own observations here. -->

### Lesson 506

**Space Complexity** · 4:08

**Concept and mental model.** Space complexity measures auxiliary memory as input grows, including recursion stack. Input storage is often excluded when reporting auxiliary space.

**Practice / active recall.** Compare in-place reversal with allocating a copied array.

**My notes:** <!-- Add your own observations here. -->

### Lesson 507

**Big O Simplification Rules** · 5:06

**Concept and mental model.** Drop constant factors and lower-order terms for asymptotic bounds; use separate variables for independent input sizes.

**Practice / active recall.** Simplify 3n²+10n+7 and O(n+m) without assuming n=m.

**My notes:** <!-- Add your own observations here. -->

### Lesson 508

**Arrays** · 3:00

**Concept and mental model.** Arrays support indexed access O(1); insertion/removal in the middle often shifts elements O(n). Dynamic arrays append amortized O(1).

**Practice / active recall.** Compare push, pop, shift and random index lookup.

**My notes:** <!-- Add your own observations here. -->

### Lesson 509

**Challenge: Dinosaur Age Range** · 8:09

**Concept and mental model.** A range over ages may be computed in one pass if it means min/max; clarify the problem's exact meaning before selecting an algorithm.

**Practice / active recall.** Track min and max in a loop; test empty input and equal ages.

**My notes:** <!-- Add your own observations here. -->

### Lesson 510

**Strings** · 2:56

**Concept and mental model.** Strings are immutable in JS and indexing uses UTF-16 code units; Unicode grapheme handling may need additional logic.

**Practice / active recall.** Compare length, spread iteration and normalization for non-ASCII text.

**My notes:** <!-- Add your own observations here. -->

### Lesson 511

**Challenge: Palindromes** · 8:11

**Concept and mental model.** A palindrome reads identically in both directions under a defined normalization policy. Two pointers avoid allocating a reversed copy after normalization.

**Practice / active recall.** Test empty string, punctuation, mixed case and Unicode assumptions.

**My notes:** <!-- Add your own observations here. -->

### Lesson 512

**Intro to Sorting and Searching Algorithms** · 2:00

**Concept and mental model.** Sorting orders values; searching locates targets. Sorted data enables binary search but sorting itself has a cost.

**Practice / active recall.** Compare repeated linear scans with sort-once plus repeated binary search.

**My notes:** <!-- Add your own observations here. -->

### Lesson 513

**Bubble Sort** · 6:20

**Concept and mental model.** Bubble sort repeatedly swaps adjacent out-of-order elements; average/worst O(n²), best O(n) with early stop, stable if equal items are not swapped.

**Practice / active recall.** Trace [4,2,3,1] and count swaps.

**My notes:** <!-- Add your own observations here. -->

### Lesson 514

**Detour: Recursion** · 3:02

**Concept and mental model.** Recursion solves a problem by reducing it to smaller instances with a terminating base case. Stack depth contributes to space.

**Practice / active recall.** Implement factorial for bounded nonnegative input and identify the base case.

**My notes:** <!-- Add your own observations here. -->

### Lesson 515

**Merge Sort** · 10:05

**Concept and mental model.** Merge sort recursively splits and merges sorted halves in O(n log n) time; array implementations usually use O(n) auxiliary space.

**Practice / active recall.** Merge [1,4] and [2,3]; explain stable tie handling.

**My notes:** <!-- Add your own observations here. -->

### Lesson 516

**Challenge: Linear Search** · 2:02

**Concept and mental model.** Linear search checks elements sequentially; O(n) worst-case and O(1) auxiliary space. No ordering requirement.

**Practice / active recall.** Return the first matching index or -1; test empty and absent targets.

**My notes:** <!-- Add your own observations here. -->

### Lesson 517

**Binary Search** · 5:42

**Concept and mental model.** Binary search repeatedly discards half a sorted search space; O(log n) time and O(1) iterative extra space.

**Practice / active recall.** Maintain low/high bounds; compute mid and test first, last and missing target.

**My notes:** <!-- Add your own observations here. -->

### Lesson 518

**Maps** · 4:53

**Concept and mental model.** Map stores key/value associations, useful for frequency counts and indexing. Hash-based implementations typically provide expected constant-time lookup.

**Practice / active recall.** Count frequencies with Map and distinguish missing key from stored undefined.

**My notes:** <!-- Add your own observations here. -->

### Lesson 519

**Challenge: Tag Sum Lottery** · 6:05

**Concept and mental model.** A two-sum style task can track previously seen values and check complements; clarify duplicate/index rules.

**Practice / active recall.** For target t, check map.has(t-x) before adding x; test repeated values.

**My notes:** <!-- Add your own observations here. -->

### Lesson 520

**Stacks** · 4:52

**Concept and mental model.** A stack is LIFO; push/pop at one end. It models nested structure, undo and DFS.

**Practice / active recall.** Use an array stack and trace pushes/pops.

**My notes:** <!-- Add your own observations here. -->

### Lesson 521

**Challenge: Expression Validation** · 6:16

**Concept and mental model.** Bracket validation uses a stack of opening symbols and checks matching closes. Reject premature closing and leftover openings.

**Practice / active recall.** Test '([])', '([)]', ')' and empty input.

**My notes:** <!-- Add your own observations here. -->

### Lesson 522

**Queues** · 2:27

**Concept and mental model.** A queue is FIFO; efficient implementations use a deque, ring buffer or head index rather than repeated array shift for large inputs.

**Practice / active recall.** Implement enqueue/dequeue with head index and handle empty state.

**My notes:** <!-- Add your own observations here. -->

### Lesson 523

**Challenge: First Unique Dinosaur Age** · 4:34

**Concept and mental model.** Frequency counting plus a second ordered scan finds the first unique value in O(n) expected time.

**Practice / active recall.** Build counts in a Map and return the first count-1 age; test no unique value.

**My notes:** <!-- Add your own observations here. -->

### Lesson 524

**Learning Tip: Visualize** · 0:54

**Concept and mental model.** Visualize intermediate state and invariants using small examples; diagrams help catch off-by-one and ordering errors.

**Practice / active recall.** Draw the array/stack/queue state after every operation in a five-element example.

**My notes:** <!-- Add your own observations here. -->

### Lesson 525

**Linked Lists** · 2:42

**Concept and mental model.** Linked lists store nodes connected by references; insertion is O(1) given the relevant node, search by index O(n).

**Practice / active recall.** Draw head → node → node → null and trace insertion.

**My notes:** <!-- Add your own observations here. -->

### Lesson 526

**Challenge: Add to the End** · 5:50

**Concept and mental model.** Appending to a singly linked list is O(n) without a tail pointer, O(1) with one. Empty-list behavior must initialize both head and tail.

**Practice / active recall.** Implement append and test first insertion and repeated appends.

**My notes:** <!-- Add your own observations here. -->

### Lesson 527

**Trees** · 3:10

**Concept and mental model.** Trees represent hierarchical relationships with root, children and edges; traversal costs O(n) for n nodes.

**Practice / active recall.** Draw a binary tree and distinguish height, depth and leaf.

**My notes:** <!-- Add your own observations here. -->

### Lesson 528

**Binary Search Trees** · 2:24

**Concept and mental model.** A BST maintains an ordering invariant; search is O(h), O(log n) when balanced, O(n) when skewed. Define duplicate policy.

**Practice / active recall.** Insert ascending keys and compare height with a balanced tree.

**My notes:** <!-- Add your own observations here. -->

### Lesson 529

**Challenge: BST Search** · 3:35

**Concept and mental model.** BST search follows left or right based on comparison until a match or null.

**Practice / active recall.** Implement iterative search; test root, leaf and absent key.

**My notes:** <!-- Add your own observations here. -->

### Lesson 530

**Depth-First Search and Breadth-First Search** · 6:16

**Concept and mental model.** DFS explores depth-first using recursion/stack; BFS explores level-by-level with a queue. BFS finds shortest paths in unweighted graphs.

**Practice / active recall.** Traverse the same tree both ways and compare memory needs.

**My notes:** <!-- Add your own observations here. -->

### Lesson 531

**Graphs** · 4:43

**Concept and mental model.** Graphs model vertices and edges, directed or undirected, weighted or unweighted. Adjacency lists use O(V+E) space.

**Practice / active recall.** Convert a friendship edge list to an adjacency Map.

**My notes:** <!-- Add your own observations here. -->

### Lesson 532

**Challenge: The Friendliest Dinosaur** · 4:24

**Concept and mental model.** A friendliness metric may use degree or another specified measure; define tie-breaking and whether edges are directed.

**Practice / active recall.** Count neighbors for each vertex, including isolated ones; verify duplicate-edge policy.

**My notes:** <!-- Add your own observations here. -->

### Lesson 533

**Challenge: Are They Connected?** · 4:55

**Concept and mental model.** Connectivity asks whether a path exists. DFS/BFS with a visited set avoids cycles and runs O(V+E) over a graph.

**Practice / active recall.** Test disconnected components, self-reachability and a cycle.

**My notes:** <!-- Add your own observations here. -->

### Lesson 534

**Congratulations!** · 1:50

**Concept and mental model.** Review complexity, arrays, strings, maps, stacks, queues, trees and graphs.

**Practice / active recall.** Solve a mixed problem without notes and justify your structure choice.

**My notes:** <!-- Add your own observations here. -->

## Interview Scenarios

### Lesson 535

**Welcome to Interview Scenarios** · 2:19

**Concept and mental model.** Interview scenarios emphasize recognizing reusable patterns and explaining correctness.

**Practice / active recall.** For each problem, write a brute-force solution, improve it, and test boundaries.

**My notes:** <!-- Add your own observations here. -->

### Lesson 536

**Prefix Sum Arrays** · 6:23

**Concept and mental model.** Prefix sums preprocess cumulative totals so range sums can be answered in O(1) after O(n) setup.

**Practice / active recall.** Build prefix[0]=0; sum over [l,r) = prefix[r]-prefix[l].

**My notes:** <!-- Add your own observations here. -->

### Lesson 537

**Challenge: Prefix Sum Array** · 7:05

**Concept and mental model.** Practice prefix sums with zero-length ranges, negative values and full-array ranges.

**Practice / active recall.** Compare computed ranges against a direct loop.

**My notes:** <!-- Add your own observations here. -->

### Lesson 538

**Sliding Window** · 5:17

**Concept and mental model.** A sliding window maintains information about a contiguous region while moving boundaries. Fixed-size sums update by adding incoming and removing outgoing values.

**Practice / active recall.** Compute maximum sum of k consecutive values in O(n).

**My notes:** <!-- Add your own observations here. -->

### Lesson 539

**Challenge: Sliding Window** · 3:09

**Concept and mental model.** Apply a fixed-size window with explicit k bounds and a valid initial window.

**Practice / active recall.** Test k=1, k=n, invalid k and negative values.

**My notes:** <!-- Add your own observations here. -->

### Lesson 540

**Detour: Sliding Window** · 6:24

**Concept and mental model.** Variable-size windows shrink/expand based on an invariant; some sum-based shrinking rules require nonnegative values.

**Practice / active recall.** Explain why negative numbers can invalidate a monotonic sum window.

**My notes:** <!-- Add your own observations here. -->

### Lesson 541

**Two Pointers** · 5:36

**Concept and mental model.** Two pointers maintain two indices that move according to an invariant, often on sorted arrays or sequences.

**Practice / active recall.** Compare inward pointers for palindrome checking with same-direction read/write pointers.

**My notes:** <!-- Add your own observations here. -->

### Lesson 542

**Two Pointers: Remove Duplicates** · 6:28

**Concept and mental model.** Remove duplicates from a sorted array using read and write indices; return the logical unique length.

**Practice / active recall.** Test [1,1,2,2,3], empty input and all-equal input.

**My notes:** <!-- Add your own observations here. -->

### Lesson 543

**Two Pointers: Palindromes** · 3:29

**Concept and mental model.** Palindrome testing compares symmetric characters while moving inward; normalization rules determine equivalence.

**Practice / active recall.** Test an odd-length, even-length and mismatching string.

**My notes:** <!-- Add your own observations here. -->

### Lesson 544

**Two Pointers: Sum** · 7:10

**Concept and mental model.** For sorted two-sum, compare pair sum to target; move left upward if too small, right downward if too large.

**Practice / active recall.** Explain why sorted order makes discarding one boundary safe.

**My notes:** <!-- Add your own observations here. -->

### Lesson 545

**Challenge: Two Pointer Sum** · 3:29

**Concept and mental model.** Practice two-sum with duplicate values and missing solutions; return indices or values according to the contract.

**Practice / active recall.** Test [1,2,2,5] with target 4 and target 99.

**My notes:** <!-- Add your own observations here. -->

### Lesson 546

**Two Pointers: Remove Duplicates, Part 2** · 5:47

**Concept and mental model.** A read/write compaction algorithm can generalize duplicate removal with allowed multiplicity or a filtering predicate.

**Practice / active recall.** Keep at most two copies of each sorted value and test runs of length three.

**My notes:** <!-- Add your own observations here. -->

### Lesson 547

**Challenge: Remove Duplicates** · 4:03

**Concept and mental model.** Practice in-place compaction; distinguish returned logical length from physical array length.

**Practice / active recall.** Compare result prefix with a reference implementation.

**My notes:** <!-- Add your own observations here. -->

### Lesson 548

**Challenge: Image Rotation** · 7:07

**Concept and mental model.** Rotate a square matrix 90° clockwise by transposing and reversing rows; rectangular matrices require different shape handling.

**Practice / active recall.** Test 1×1, 2×2 and 3×3 matrices.

**My notes:** <!-- Add your own observations here. -->

### Lesson 549

**Binary Search Patterns, Part 1** · 5:30

**Concept and mental model.** Binary search can find an exact value or boundary in a monotonic predicate. Define inclusive or half-open interval invariants.

**Practice / active recall.** Implement lower_bound: first index with value >= target.

**My notes:** <!-- Add your own observations here. -->

### Lesson 550

**Binary Search Patterns, Part 2** · 2:43

**Concept and mental model.** Upper bound finds first value > target; lower/upper difference gives duplicate count. Binary search on answer requires a monotonic feasibility predicate.

**Practice / active recall.** Test repeated values and absent targets.

**My notes:** <!-- Add your own observations here. -->

### Lesson 551

**Challenge: Binary Search** · 5:23

**Concept and mental model.** Practice binary search without mixing interval conventions.

**Practice / active recall.** Verify termination on two-element arrays, empty input and values beyond boundaries.

**My notes:** <!-- Add your own observations here. -->

### Lesson 552

**Monotonic Stacks, Part 1** · 3:33

**Concept and mental model.** A monotonic stack maintains elements in nondecreasing or nonincreasing order; popped items resolve relationships such as next greater element.

**Practice / active recall.** Trace stack indices for [2,1,4,3].

**My notes:** <!-- Add your own observations here. -->

### Lesson 553

**Monotonic Stacks, Part 2** · 7:14

**Concept and mental model.** Choose strict vs non-strict comparisons based on duplicate policy. Store indices when positions or spans matter.

**Practice / active recall.** Compare next strictly greater with next greater-or-equal.

**My notes:** <!-- Add your own observations here. -->

### Lesson 554

**Monotonic Stacks, Part 3** · 4:04

**Concept and mental model.** Each item is pushed and popped at most once, giving amortized O(n) total work despite nested while loops.

**Practice / active recall.** Count stack operations for increasing and decreasing arrays.

**My notes:** <!-- Add your own observations here. -->

### Lesson 555

**Challenge: Monotonic Stack 1** · 4:28

**Concept and mental model.** Solve a next-greater or stock-span variant using a monotonic stack; confirm exact problem contract.

**Practice / active recall.** Compare against an O(n²) reference for small random arrays.

**My notes:** <!-- Add your own observations here. -->

### Lesson 556

**Binary Heap, Part 1** · 4:31

**Concept and mental model.** A binary heap is a complete binary tree with heap order, commonly stored in an array. Min-heap root is smallest; max-heap root largest.

**Practice / active recall.** For index i, children are 2i+1 and 2i+2; parent floor((i-1)/2).

**My notes:** <!-- Add your own observations here. -->

### Lesson 557

**Binary Heap, Part 2** · 6:11

**Concept and mental model.** Insertion appends then sifts up; removing root replaces it with last element then sifts down. Both O(log n).

**Practice / active recall.** Trace heap insertions and validate heap property.

**My notes:** <!-- Add your own observations here. -->

### Lesson 558

**Challenge: Monotonic Stack 2** · 6:09

**Concept and mental model.** Apply monotonic stacks to a second pattern by defining what a pop proves and handling remaining elements at the end.

**Practice / active recall.** Test duplicate values and sentinel or explicit cleanup logic.

**My notes:** <!-- Add your own observations here. -->

### Lesson 559

**Binary Heap, Part 3** · 2:50

**Concept and mental model.** Bottom-up heapify is O(n), unlike n individual O(log n) inserts. Heaps efficiently implement priority queues and top-k selection.

**Practice / active recall.** Maintain a min-heap of size k for the k largest items.

**My notes:** <!-- Add your own observations here. -->

### Lesson 560

**Challenge: Binary Heap** · 4:22

**Concept and mental model.** Practice heap operations with duplicates, empty heap and custom comparator; compare outputs to a sorted reference.

**Practice / active recall.** Verify push, peek and pop return expected priority order.

**My notes:** <!-- Add your own observations here. -->

## DSA Practice

### Lesson 561

**Intro to JavaScript Interview Challenges** · 5:37

**Concept and mental model.** JavaScript coding challenges exercise transformations, predicates, grouping and complexity. Separate understanding from solution viewing.

**Practice / active recall.** Write tests first and solve independently before comparing.

**My notes:** <!-- Add your own observations here. -->

### Lesson 562

**Challenge - Panic Function** · 0:35

**Concept and mental model.** For a panic-style text transform, identify exact case and delimiter rules from the challenge prompt.

**Practice / active recall.** Test empty, single-word, repeated-space and punctuation inputs before implementation.

**My notes:** <!-- Add your own observations here. -->

### Lesson 563

**Solution - Panic Function** · 1:19

**Concept and mental model.** Use explicit string transformations and join/split or replacement only as required by the contract; avoid unintentional whitespace changes.

**Practice / active recall.** Compare your output character-by-character with the expected fixtures.

**My notes:** <!-- Add your own observations here. -->

### Lesson 564

**Challenge - Shh... Whispering Function** · 0:40

**Concept and mental model.** For a whisper-style function, identify the desired casing/prefix/punctuation policy rather than assuming it.

**Practice / active recall.** Write expected results for uppercase, lowercase and already-punctuated inputs.

**My notes:** <!-- Add your own observations here. -->

### Lesson 565

**Solution - Shh... Whisper Function** · 2:13

**Concept and mental model.** Normalize the input once and handle the special cases in a clear order.

**Practice / active recall.** Compare conditional branches with unconditional appending; test empty input.

**My notes:** <!-- Add your own observations here. -->

### Lesson 566

**Challenge - Alternating Caps** · 0:53

**Concept and mental model.** Alternating caps typically applies case changes by position; clarify whether whitespace counts.

**Practice / active recall.** Test mixed case, punctuation and spaces.

**My notes:** <!-- Add your own observations here. -->

### Lesson 567

**Solution - Alternating Caps** · 2:06

**Concept and mental model.** Map characters to the desired case based on index or a separate letter counter. JS string iteration and indexing differ for Unicode.

**Practice / active recall.** Compare array mapping and a loop against the stated indexing rule.

**My notes:** <!-- Add your own observations here. -->

### Lesson 568

**Challenge - toTitleCase()** · 0:53

**Concept and mental model.** Title case requires identifying word boundaries and casing rules. Names, acronyms and punctuation may need special handling.

**Practice / active recall.** Test multiple spaces, hyphens and mixed-case words according to the prompt.

**My notes:** <!-- Add your own observations here. -->

### Lesson 569

**Solution - toTitleCase()** · 2:09

**Concept and mental model.** A common implementation splits into words, transforms initial/remaining characters and joins; preserve delimiters if required.

**Practice / active recall.** Avoid indexing an empty token without a guard.

**My notes:** <!-- Add your own observations here. -->

### Lesson 570

**Challenge - Definitely Not FizzBuzz** · 1:26

**Concept and mental model.** FizzBuzz variants map divisibility conditions to outputs. Evaluate combined conditions before individual ones if the contract requires a combined label.

**Practice / active recall.** Test multiples of both divisors and ordinary values.

**My notes:** <!-- Add your own observations here. -->

### Lesson 571

**Solution - Definitely Not FizzBuzz** · 4:28

**Concept and mental model.** Use modulo to test divisibility and make precedence explicit; avoid overlapping branches that swallow the combined case.

**Practice / active recall.** Compare if/else ordering with accumulating labels.

**My notes:** <!-- Add your own observations here. -->

### Lesson 572

**Challenge - Emojify!** · 2:37

**Concept and mental model.** Emoji transformations map known tokens or properties to emoji output; define behavior for unknown inputs.

**Practice / active recall.** Test known mapping, unknown mapping and empty input.

**My notes:** <!-- Add your own observations here. -->

### Lesson 573

**Solution - Emojify!** · 5:28

**Concept and mental model.** A lookup object or Map keeps mappings separate from transformation logic. Preserve original input when fallback policy calls for it.

**Practice / active recall.** Compare exact token lookup with accidental substring replacement.

**My notes:** <!-- Add your own observations here. -->

### Lesson 574

**Challenge: Is it an Anagram?** · 1:19

**Concept and mental model.** Anagrams have equal character multiplicities under specified normalization. Sorting or frequency counting can establish equivalence.

**Practice / active recall.** Test repeated characters, unequal lengths and case rules.

**My notes:** <!-- Add your own observations here. -->

### Lesson 575

**Solution - Is It an Anagram?** · 3:14

**Concept and mental model.** Sorting normalized strings costs O(n log n); frequency maps can achieve expected O(n).

**Practice / active recall.** Compare both implementations and explain handling of Unicode.

**My notes:** <!-- Add your own observations here. -->

### Lesson 576

**Challenge - Decode an Alien Message** · 1:15

**Concept and mental model.** A decoding challenge applies an explicit mapping or inverse transformation. Identify whether mapping is one-to-one and what unknown symbols mean.

**Practice / active recall.** Build tiny encoded/decoded fixtures from the prompt.

**My notes:** <!-- Add your own observations here. -->

### Lesson 577

**Solution - Decode an Alien Message** · 3:34

**Concept and mental model.** Use the supplied mapping/rules rather than hardcoding outputs. Handle unmapped tokens deterministically.

**Practice / active recall.** Round-trip encode/decode where possible and test unknown symbols.

**My notes:** <!-- Add your own observations here. -->

### Lesson 578

**Challenge - Palindromes** · 1:15

**Concept and mental model.** Palindromes require a defined normalization policy and symmetric equality.

**Practice / active recall.** Test empty, one-character, odd/even length and punctuation.

**My notes:** <!-- Add your own observations here. -->

### Lesson 579

**Solution - Palindromes** · 2:48

**Concept and mental model.** Two pointers compare from both ends and exit early; reversing a copied string is simpler but uses extra storage.

**Practice / active recall.** Explain the chosen complexity and normalization assumptions.

**My notes:** <!-- Add your own observations here. -->

### Lesson 580

**Challenge - Save Grandpa's Password** · 0:51

**Concept and mental model.** Treat the password-themed challenge as string/array transformation on fictional data, not real credentials.

**Practice / active recall.** Identify the required output and test edge cases with dummy values only.

**My notes:** <!-- Add your own observations here. -->

### Lesson 581

**Solution - Save Grandpa's Password** · 3:22

**Concept and mental model.** Implement the exact transformation with clear pure functions and no real password data in logs or fixtures.

**Practice / active recall.** Compare your solution with sample outputs; do not reuse as password security advice.

**My notes:** <!-- Add your own observations here. -->

### Lesson 582

**Challenge - Frequency of Letters in Your Name** · 0:50

**Concept and mental model.** Frequency counting maps each character to occurrence count; decide whether spaces and case are included.

**Practice / active recall.** Count a short repeated-letter string and inspect the map.

**My notes:** <!-- Add your own observations here. -->

### Lesson 583

**Solution - Frequency of Letters in Your Name** · 3:11

**Concept and mental model.** Increment counts with (map.get(c) ?? 0)+1; preserve order or sort output as the prompt requires.

**Practice / active recall.** Test empty input and repeated letters.

**My notes:** <!-- Add your own observations here. -->

### Lesson 584

**Challenge: Chef Mario's Recipe Book** · 0:43

**Concept and mental model.** A recipe-book task likely manipulates structured records; inspect the exact fields and requested operation before coding.

**Practice / active recall.** Define a small fixture with multiple recipes and missing/empty ingredients.

**My notes:** <!-- Add your own observations here. -->

### Lesson 585

**Solution Pt 2: Chef Mario's Recipe Book** · 3:39

**Concept and mental model.** Use object/array transformations that preserve required fields without unintended mutation.

**Practice / active recall.** Compare input before and after; test unknown keys and empty collections.

**My notes:** <!-- Add your own observations here. -->

### Lesson 586

**Challenge - Pumpkin's Prizes** · 0:56

**Concept and mental model.** Prize calculations require translating rules into arithmetic or selection conditions.

**Practice / active recall.** Test boundary scores, ties and invalid inputs according to the challenge.

**My notes:** <!-- Add your own observations here. -->

### Lesson 587

**Solution - Pumpkin's Prizes** · 2:59

**Concept and mental model.** Use clear predicates and aggregation, with explicit initial accumulator values.

**Practice / active recall.** Compare a loop with reduce; test empty collections.

**My notes:** <!-- Add your own observations here. -->

### Lesson 588

**Challenge - Count the Scrimba Students** · 0:54

**Concept and mental model.** Counting students involves deciding whether to count records, unique IDs or nested group totals.

**Practice / active recall.** Test empty groups and duplicate names/IDs based on the prompt.

**My notes:** <!-- Add your own observations here. -->

### Lesson 589

**Solution - Count the Scrimba Students** · 1:48

**Concept and mental model.** Use reduce for nested totals or Set for distinct identities; choose the operation matching the actual requirement.

**Practice / active recall.** Verify counts by hand on a tiny fixture.

**My notes:** <!-- Add your own observations here. -->

### Lesson 590

**Challenge - Pizza Night?** · 0:40

**Concept and mental model.** Pizza-night tasks often involve quantities, prices or grouping; model the exact inputs and rounding rules.

**Practice / active recall.** Test zero guests, exact divisibility and leftover amounts if relevant.

**My notes:** <!-- Add your own observations here. -->

### Lesson 591

**Solution - Pizza Night?** · 3:33

**Concept and mental model.** Apply arithmetic or aggregation with explicit units and rounding.

**Practice / active recall.** Verify boundary inputs and avoid floating-point money where totals matter.

**My notes:** <!-- Add your own observations here. -->

### Lesson 592

**Challenge - Find Free Podcasts** · 0:50

**Concept and mental model.** Filter podcasts by the stated free criterion; distinguish booleans, price zero and missing values.

**Practice / active recall.** Create free, paid and unknown-price fixture records.

**My notes:** <!-- Add your own observations here. -->

### Lesson 593

**Solution - Find Free Podcasts** · 2:00

**Concept and mental model.** Use filter with a precise predicate, then map the requested output fields.

**Practice / active recall.** Verify missing values are not accidentally treated as free.

**My notes:** <!-- Add your own observations here. -->

### Lesson 594

**Challenge - Candy Sale** · 0:36

**Concept and mental model.** Sale calculations require applying discount and quantity rules consistently.

**Practice / active recall.** Test no discount, maximum discount and quantity boundaries.

**My notes:** <!-- Add your own observations here. -->

### Lesson 595

**Solution - Candy Sale** · 1:52

**Concept and mental model.** Use integer minor units or explicit rounding for currency; avoid mutating original item prices.

**Practice / active recall.** Compare line-level rounding with total-level rounding if specified.

**My notes:** <!-- Add your own observations here. -->

### Lesson 596

**Challenge - Shopping Cart** · 0:59

**Concept and mental model.** Shopping-cart challenges aggregate item quantities and costs under a defined contract.

**Practice / active recall.** Test empty cart, multiple quantities and repeated products.

**My notes:** <!-- Add your own observations here. -->

### Lesson 597

**Solution - Shopping Cart** · 2:51

**Concept and mental model.** Use reduce with an initial zero or structured accumulator; validate numeric inputs.

**Practice / active recall.** Compare computed total with hand-calculated fixture.

**My notes:** <!-- Add your own observations here. -->

### Lesson 598

**Challenge - Total Savory Items** · 0:41

**Concept and mental model.** Filter savory items using the supplied category field or predicate; clarify whether total means count or amount.

**Practice / active recall.** Test multiple categories and an empty selection.

**My notes:** <!-- Add your own observations here. -->

### Lesson 599

**Solution - Total Savory Items** · 1:58

**Concept and mental model.** Combine filter and reduce or one pass to calculate the required aggregate.

**Practice / active recall.** Compare outputs and handle zero matching items.

**My notes:** <!-- Add your own observations here. -->

### Lesson 600

**Challenge - Holiday Gift Shopping** · 0:52

**Concept and mental model.** Gift-shopping exercises may filter by budget or calculate totals; clarify whether constraints apply per item or basket.

**Practice / active recall.** Write fixtures at exactly the budget boundary.

**My notes:** <!-- Add your own observations here. -->

### Lesson 601

**Solution - Holiday Gift Shopping** · 2:50

**Concept and mental model.** Separate selection predicates from aggregation and use clear names for quantities and costs.

**Practice / active recall.** Test over-budget and exact-budget behavior.

**My notes:** <!-- Add your own observations here. -->

### Lesson 602

**Challenge - Collect Unique Genre Tags** · 0:50

**Concept and mental model.** Unique genre tags require flattening nested tag arrays and deduplicating under a defined equality policy.

**Practice / active recall.** Test repeated tags, empty arrays and case variations.

**My notes:** <!-- Add your own observations here. -->

### Lesson 603

**Solution Pt 2: Collect Unique Genre Tags** · 3:23

**Concept and mental model.** Use flatMap and Set where exact string equality matches requirements; normalize only if specified.

**Practice / active recall.** Convert Set to array and check output order.

**My notes:** <!-- Add your own observations here. -->

### Lesson 604

**Challenge - Welcome Aboard Scrimba Airlines** · 0:58

**Concept and mental model.** Airline-themed transformation tasks operate on structured passenger or booking records; read field and ordering requirements carefully.

**Practice / active recall.** Create test records with optional fields and repeated names.

**My notes:** <!-- Add your own observations here. -->

### Lesson 605

**Solution - Welcome Aboard Scrimba Airlines** · 3:47

**Concept and mental model.** Map input objects to the required representation; avoid mutating passenger data or exposing unnecessary fields.

**Practice / active recall.** Test stable ordering and missing values.

**My notes:** <!-- Add your own observations here. -->

### Lesson 606

**Challenge - Popularity Contest** · 0:49

**Concept and mental model.** Popularity contests require a metric such as counts or votes and a tie-breaking rule.

**Practice / active recall.** Build fixtures with a clear winner, tie and no votes.

**My notes:** <!-- Add your own observations here. -->

### Lesson 607

**Solution - Popularity Contest** · 2:38

**Concept and mental model.** Count votes with Map or reduce and select maximum under explicit tie policy.

**Practice / active recall.** Compare sorting with single-pass max selection.

**My notes:** <!-- Add your own observations here. -->

### Lesson 608

**Challenge - Night at the Scrimbies** · 0:52

**Concept and mental model.** An awards/event-themed challenge may combine filtering, grouping and formatting; separate those stages according to the prompt.

**Practice / active recall.** Test empty nominations and duplicate entries as appropriate.

**My notes:** <!-- Add your own observations here. -->

### Lesson 609

**Solution - Night at the Scrimbies** · 4:37

**Concept and mental model.** Use a pure pipeline with named intermediate results rather than dense nested expressions.

**Practice / active recall.** Confirm output shape and original input preservation.

**My notes:** <!-- Add your own observations here. -->

### Lesson 610

**Challenge - Save the Weekend** · 1:36

**Concept and mental model.** Weekend planning tasks often involve dates or availability; clarify exact constraints, timezone and ordering where relevant.

**Practice / active recall.** Test boundary days and overlapping availability if part of the prompt.

**My notes:** <!-- Add your own observations here. -->

### Lesson 611

**Solution - Save the Weekend** · 3:08

**Concept and mental model.** Apply explicit predicates and ordering rather than depending on locale-specific date parsing or implicit coercion.

**Practice / active recall.** Compare with sample outputs and test the simplest edge case.

**My notes:** <!-- Add your own observations here. -->

### Lesson 612

**Challenge - Find Anagrams in an Array** · 2:15

**Concept and mental model.** Grouping or finding anagrams in an array can use canonical sorted-character keys or frequency signatures.

**Practice / active recall.** Test repeated words and multiple groups; define case/Unicode policy.

**My notes:** <!-- Add your own observations here. -->

### Lesson 613

**Solution - Find Anagrams in an Array** · 3:28

**Concept and mental model.** Build a Map from canonical signature to word group; return only the groups or pairs requested by the contract.

**Practice / active recall.** Compare O(n k log k) sorting signatures with bounded-alphabet counting.

**My notes:** <!-- Add your own observations here. -->

### Lesson 614

**Challenge - Emoji Flower Bed** · 0:43

**Concept and mental model.** An emoji flower-bed task may generate a repeated sequence or grid; identify dimensions and exact output structure.

**Practice / active recall.** Test zero/one dimensions and required row separators.

**My notes:** <!-- Add your own observations here. -->

### Lesson 615

**Solution - Emoji Flower Bed** · 1:53

**Concept and mental model.** Use explicit loops or Array.from with independent rows; avoid shared array references created by fill with an object.

**Practice / active recall.** Compare output dimensions and emoji handling against fixtures.

**My notes:** <!-- Add your own observations here. -->

### Lesson 616

**What to Learn Next** · 1:06

**Concept and mental model.** Choose the next learning area based on gaps revealed by projects and recall rather than collecting more course completions.

**Practice / active recall.** Build one production-style API with tests, auth, observability and deployment.

**My notes:** <!-- Add your own observations here. -->

### Lesson 617

**How to Utilize Your Certificate** · 0:56

**Concept and mental model.** A certificate communicates completion, while projects, code and explanations demonstrate skill.

**Practice / active recall.** Add a concise credential link and evidence of practical work to your portfolio.

**My notes:** <!-- Add your own observations here. -->

