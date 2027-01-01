import copy
import json
import math


def _type_ok(kind, value):
    if kind == "string":
        return isinstance(value, str)
    if kind == "boolean":
        return isinstance(value, bool)
    if isinstance(value, bool):
        return False
    if kind == "integer":
        return isinstance(value, int) or (isinstance(value, float) and value.is_integer())
    if kind == "number":
        return isinstance(value, (int, float)) and math.isfinite(value)
    return False


def validate_tool_call(call, tools):
    name = call.get("name")
    if not isinstance(name, str) or name not in tools:
        return {"ok": False, "errors": {"tool": "unknown_tool"}}
    args = call.get("arguments")
    if isinstance(args, str):
        try:
            args = json.loads(args)
        except ValueError:
            return {"ok": False, "errors": {"arguments": "invalid_json"}}
    if not isinstance(args, dict):
        return {"ok": False, "errors": {"arguments": "invalid_json"}}
    params = tools[name].get("params", {})
    errors = {}
    for key in args:
        if key not in params:
            errors[key] = "unknown_argument"
    for key, rule in params.items():
        if key not in args:
            if rule.get("required"):
                errors[key] = "required"
            continue
        value = args[key]
        if not _type_ok(rule.get("type"), value):
            errors[key] = "type"
        elif "enum" in rule and value not in rule["enum"]:
            errors[key] = "enum"
        elif "min" in rule and value < rule["min"]:
            errors[key] = "min"
        elif "max" in rule and value > rule["max"]:
            errors[key] = "max"
    return {"ok": False, "errors": errors} if errors else {"ok": True, "args": args}


def run_agent(model, tools, input, max_steps=5):
    messages = [{"role": "user", "content": input}]
    for step in range(1, max_steps + 1):
        reply = model(copy.deepcopy(messages))
        if isinstance(reply, dict) and reply.get("type") == "final":
            return {"status": "done", "output": reply["content"], "messages": messages, "steps": step}
        if not isinstance(reply, dict) or reply.get("type") != "tool_call":
            return {"status": "error", "reason": "bad_model_reply", "messages": messages, "steps": step}
        name, arguments = reply.get("name"), reply.get("arguments")
        messages.append({"role": "assistant", "tool_call": {"name": name, "arguments": arguments}})
        checked = validate_tool_call({"name": name, "arguments": arguments}, tools)
        if not checked["ok"]:
            messages.append({"role": "tool", "name": name, "error": checked["errors"]})
            continue
        try:
            result = tools[name]["handler"](checked["args"])
            messages.append({"role": "tool", "name": name, "result": result})
        except Exception:
            messages.append({"role": "tool", "name": name, "error": {"handler": "failed"}})
    return {"status": "max_steps", "messages": messages, "steps": max_steps}
