from collections import Counter


def group_by(items, key):
    groups = {}
    for item in items:
        groups.setdefault(key(item), []).append(item)
    return groups


def index_by(items, key):
    return {key(item): item for item in items}


def count_by(items, key):
    return dict(Counter(key(item) for item in items))


def pick(record, keys):
    return {k: record[k] for k in keys if k in record}


def omit(record, keys):
    drop = set(keys)
    return {k: v for k, v in record.items() if k not in drop}


def sort_by(items, *fields):
    result = list(items)
    # Stable sort: apply the least important field first.
    for field in reversed(fields):
        descending = field.startswith("-")
        name = field[1:] if descending else field
        result.sort(key=lambda item: item[name], reverse=descending)
    return result
