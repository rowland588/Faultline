/** Translate LUNA's saved turns at the provider boundary. Only approved LUNA functions are exposed. */
type Block = {
  type: string; text?: string; id?: string; name?: string; input?: unknown;
  tool_use_id?: string; content?: string; is_error?: boolean;
  citations?: { type: 'web_search_result_location'; url: string }[];
  source?: { type: string; media_type: string; data: string };
};
export type ModelRequest = {
  system: string | { text: string }[]; messages: { role: string; content: string | Block[] }[];
  max_tokens: number; tools?: { name: string; type?: string; max_uses?: number; description?: string; input_schema?: object }[];
  output_config?: { effort?: string; format?: { schema: object } };
};
/** xAI registers these itself when `web_search` is on the request. A client function of the same name is refused. */
const XAI_WEB_FUNCTIONS = new Set(['web_search', 'web_search_with_snippets', 'browse_page', 'open_page', 'open_page_with_find', 'search_images', 'view_image']);
/** The app's open_page, under another name, so web search can stay on. Mapped back when the call returns. */
export const GROK_OPEN_PAGE = 'open_app_page';

/** First tool of each name. A later copy is dropped. */
export function dedupeNamed<T extends { name?: string }>(tools: readonly T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const tool of tools) {
    const name = tool.name ?? '';
    if (name && seen.has(name)) continue;
    if (name) seen.add(name);
    out.push(tool);
  }
  return out;
}

export function grokRequest(request: ModelRequest, model: string) {
  const input: Record<string, unknown>[] = [];
  for (const message of request.messages) {
    if (typeof message.content === 'string') { input.push(message); continue; }
    for (const block of message.content) {
      switch (block.type) {
        case 'text': {
          const links = block.citations?.map(citation => citation.url) ?? [];
          input.push({ role: message.role, content: [block.text, ...links].filter(Boolean).join('\n') });
          break;
        }
        case 'image': {
          const image = block.source;
          if (!image || image.type !== 'base64' || !image.media_type.startsWith('image/')) throw new Error('Unsupported LUNA image');
          input.push({ role: message.role, content: [{ type: 'input_image', image_url: 'data:' + image.media_type + ';base64,' + image.data }] });
          break;
        }
        case 'tool_use': input.push({ type: 'function_call', call_id: block.id, name: block.name, arguments: JSON.stringify(block.input) }); break;
        case 'tool_result': input.push({ type: 'function_call_output', call_id: block.tool_use_id, output: block.is_error ? JSON.stringify({ ok: false, error: block.content }) : block.content }); break;
        // Private reasoning and completed provider-side tool discovery are not LUNA actions.
        case 'thinking': case 'redacted_thinking': case 'server_tool_use': case 'tool_search_tool_result': case 'fallback': break;
        default: throw new Error('Unsupported LUNA conversation block: ' + block.type);
      }
    }
  }
  const search = request.tools?.find(t => t.type === 'web_search_20250305' && t.name === 'web_search');
  const web = !!search;
  const functions = dedupeNamed((request.tools ?? []).filter(t => t.input_schema).map(t => ({
    type: 'function' as const,
    name: web && t.name === 'open_page' ? GROK_OPEN_PAGE : t.name,
    description: t.description,
    parameters: t.input_schema,
    strict: false,
  })).filter(t => !(web && XAI_WEB_FUNCTIONS.has(t.name))));
  const tools = [...functions, ...(search ? [{ type: 'web_search' as const }] : [])];
  const effort = request.output_config?.effort;
  const reasoning = effort === 'low' || effort === 'medium' || effort === 'high' || effort === 'xhigh' ? { effort } : undefined;
  return { model, ...(reasoning ? { reasoning } : {}), ...(search ? { max_turns: search.max_uses ?? 3 } : {}), store: false, instructions: typeof request.system === 'string' ? request.system : request.system.map(s => s.text).join('\n\n'),
    input, max_output_tokens: request.max_tokens, ...(tools?.length ? { tools } : {}),
    ...(request.output_config?.format ? { text: { format: { type: 'json_schema', name: 'luna_output', schema: request.output_config.format.schema, strict: true } } } : {}) };
}

type Output = { type: string; status?: string; call_id?: string; name?: string; arguments?: string; content?: { type: string; text?: string; annotations?: { type: string; url?: string }[] }[] };
export type GrokResponse = { status: string; model: string; output: Output[]; incomplete_details?: { reason?: string } | null;
  usage?: { input_tokens: number; output_tokens: number; input_tokens_details?: { cached_tokens?: number }; cost_in_usd_ticks?: number } };
export function grokMessage(response: GrokResponse) {
  const content: Block[] = [];
  let ended = 'end_turn';
  if (response.status !== 'completed' && response.status !== 'incomplete') throw new Error('Grok did not complete this request');
  for (const item of response.output) {
    if (item.type === 'message') {
      for (const part of item.content ?? []) {
        if (part.type === 'refusal') ended = 'refusal';
        if (part.type === 'output_text') {
          const citations = (part.annotations ?? []).flatMap(a => a.type === 'url_citation' && a.url && /^https?:\/\//i.test(a.url)
            ? [{ type: 'web_search_result_location' as const, url: a.url }] : []);
          content.push({ type: 'text', text: part.text, ...(citations.length ? { citations } : {}) });
        }
      }
    } else if (item.type === 'function_call' && response.status === 'completed') {
      if (item.status && item.status !== 'completed') throw new Error('Grok returned an unfinished function call');
      if (!item.name || !item.call_id) throw new Error('Incomplete Grok function call');
      const called = item.name === GROK_OPEN_PAGE ? 'open_page' : item.name;
      let input: unknown = {};
      try { input = item.arguments ? JSON.parse(item.arguments) : {}; }
      catch { input = {}; }
      content.push({ type: 'tool_use', id: item.call_id, name: called, input });
      if (ended !== 'refusal') ended = 'tool_use';
    }
  }
  if (response.status === 'incomplete') ended = response.incomplete_details?.reason === 'max_output_tokens' ? 'max_tokens' : 'refusal';
  const usage = response.usage;
  if (!usage) throw new Error('Grok returned no usage information');
  const cached = usage.input_tokens_details?.cached_tokens ?? 0;
  return { model: response.model, stop_reason: ended, content, usage: {
    input_tokens: usage.input_tokens - cached, cache_read_input_tokens: cached, output_tokens: usage.output_tokens,
    server_tool_use: { web_search_requests: response.output.filter(item => item.type === 'web_search_call' && item.status === 'completed').length },
    provider_cost_micros: usage.cost_in_usd_ticks == null ? undefined : Math.ceil(usage.cost_in_usd_ticks / 10000),
  } };
}
