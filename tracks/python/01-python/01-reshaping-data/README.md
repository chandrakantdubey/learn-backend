# Reshaping data

Backend code spends much of its time turning one shape of data into another: rows into a lookup table, events into counts, records into an API response with only the public fields. Python's dicts keep insertion order, and `collections.defaultdict`, `Counter` and the stable `sorted` make these one-liners, once you know which one fits.

## Concepts

- `dict` preserves insertion order (guaranteed since Python 3.7). Grouping keeps the first-seen order of keys and the original order inside each group.
- `sorted` is **stable**: items that compare equal keep their relative order. Sorting by several keys can therefore be done in one pass with a tuple key, or in several passes from the least to the most important key.
- Never mutate an input you were given. Return new containers.
- `pick` and `omit` are how you build an API response from an internal record without leaking fields such as `password_hash`.

## Your task

- `group_by(items, key)` returns a `dict` from `key(item)` to a list of items, in first-seen key order.
- `index_by(items, key)` returns a `dict` from key to item. On duplicate keys the **last** item wins.
- `count_by(items, key)` returns a `dict` from key to count, in first-seen key order.
- `pick(record, keys)` returns a new dict with only the listed keys that exist in `record`, in the order of `keys`.
- `omit(record, keys)` returns a new dict without the listed keys, in the record's order.
- `sort_by(items, *fields)` returns a new list of dicts sorted by the named fields. A field prefixed with `-` sorts descending. Sorting is stable. `sort_by(users, "-age", "name")` sorts by age descending, then name ascending.

## Run

```bash
npm run py -- check 01.01
```

Background: [Node.js version](../../../node/01-javascript/01-reshaping-data/README.md), [Python data structures](https://docs.python.org/3/tutorial/datastructures.html).
