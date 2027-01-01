class VersionConflict(Exception):
    pass


def merge_patch(target, patch):
    raise NotImplementedError("TODO: merge_patch")


def apply_patch(resource, patch, if_match):
    raise NotImplementedError("TODO: apply_patch")
