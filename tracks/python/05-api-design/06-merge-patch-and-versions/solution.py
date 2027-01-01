import copy


class VersionConflict(Exception):
    pass


def merge_patch(target, patch):
    if not isinstance(patch, dict):
        return copy.deepcopy(patch)
    result = copy.deepcopy(target) if isinstance(target, dict) else {}
    for key, value in patch.items():
        if value is None:
            result.pop(key, None)
        else:
            result[key] = merge_patch(result.get(key), value)
    return result


def apply_patch(resource, patch, if_match):
    if not isinstance(patch, dict):
        raise ValueError("patch must be an object")
    if if_match != resource["version"]:
        raise VersionConflict(f"expected version {resource['version']}, got {if_match}")
    return {"version": resource["version"] + 1, "data": merge_patch(resource["data"], patch)}
