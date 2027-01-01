const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function typeOk(type, v) {
  switch (type) {
    case 'string': return typeof v === 'string';
    case 'number': return typeof v === 'number' && Number.isFinite(v);
    case 'integer': return Number.isInteger(v);
    case 'boolean': return typeof v === 'boolean';
    default: return false;
  }
}

export function validateToolCall(call, tools) {
  const tool = Object.hasOwn(tools, call.name) ? tools[call.name] : undefined;
  if (!tool) return { ok: false, errors: { tool: 'unknown_tool' } };
  let args = call.arguments;
  if (typeof args === 'string') {
    try {
      args = JSON.parse(args);
    } catch {
      return { ok: false, errors: { arguments: 'invalid_json' } };
    }
  }
  if (!isPlainObject(args)) return { ok: false, errors: { arguments: 'invalid_json' } };
  const errors = {};
  const params = tool.params ?? {};
  for (const name of Object.keys(args)) if (!Object.hasOwn(params, name)) errors[name] = 'unknown_argument';
  for (const [name, rule] of Object.entries(params)) {
    const v = args[name];
    if (v === undefined) {
      if (rule.required) errors[name] = 'required';
    } else if (!typeOk(rule.type, v)) errors[name] = 'type';
    else if (rule.enum && !rule.enum.includes(v)) errors[name] = 'enum';
    else if (rule.min !== undefined && v < rule.min) errors[name] = 'min';
    else if (rule.max !== undefined && v > rule.max) errors[name] = 'max';
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, args };
}

export async function runAgent({ model, tools, input, maxSteps = 5 }) {
  const messages = [{ role: 'user', content: input }];
  for (let step = 1; step <= maxSteps; step++) {
    const reply = await model(structuredClone(messages));
    if (reply?.type === 'final') return { status: 'done', output: reply.content, messages, steps: step };
    if (reply?.type !== 'tool_call') return { status: 'error', reason: 'bad_model_reply', messages, steps: step };
    messages.push({ role: 'assistant', toolCall: { name: reply.name, arguments: reply.arguments } });
    const checked = validateToolCall({ name: reply.name, arguments: reply.arguments }, tools);
    if (!checked.ok) {
      messages.push({ role: 'tool', name: reply.name, error: checked.errors });
      continue;
    }
    try {
      const result = await tools[reply.name].handler(checked.args);
      messages.push({ role: 'tool', name: reply.name, result });
    } catch {
      messages.push({ role: 'tool', name: reply.name, error: { handler: 'failed' } });
    }
  }
  return { status: 'max_steps', messages, steps: maxSteps };
}
