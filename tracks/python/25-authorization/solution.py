def decide(user, action, resource):
    if user is None:
        return "unauthenticated"
    if user["org"] != resource["org"]:
        return "not_found"
    role = user["role"]
    if role == "admin" and action in ("read", "create", "update", "delete"):
        return "allow"
    if role == "member":
        if action in ("read", "create"):
            return "allow"
        if action in ("update", "delete") and resource["owner"] == user["id"]:
            return "allow"
    if role == "viewer" and action == "read":
        return "allow"
    return "forbidden"
