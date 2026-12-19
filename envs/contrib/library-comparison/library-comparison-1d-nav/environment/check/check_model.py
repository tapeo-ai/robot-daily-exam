#!/usr/bin/env python3
"""Ask a model one small question in the API format you say its server speaks, and say plainly what is wrong if it
does not answer. Run by rde.sh before an exam (inside the world image); by hand:

    python code/tools/check_model.py <base_url> <model> <KEY_ENV_VAR> [--tools] [--api chat|responses|anthropic]

--api (default chat): the API to ask in. Claude Code needs `anthropic`, Codex needs `responses`, the NPC `chat`:
    chat        OpenAI chat completions     POST <base_url>/chat/completions
    responses   OpenAI Responses            POST <base_url>/responses
    anthropic   Anthropic Messages          POST <base_url>/v1/messages
--tools also checks that the model calls a function when asked to (the examinee needs that; the NPC does not).
The key is read from the environment variable named, never from the command line. Exit 0: fine; 1: what to fix.
"""
import json
import os
import sys
import urllib.error
import urllib.request

PATH = {"chat": "/chat/completions", "responses": "/responses", "anthropic": "/v1/messages"}
FIX = ("Claude Code needs an Anthropic Messages endpoint (ANTHROPIC_BASE_URL: the address before /v1/messages), Codex "
       "an OpenAI Responses endpoint (OPENAI_BASE_URL: https://host/v1), the NPC OpenAI chat completions "
       "(RDE_NPC_BASE_URL: the address before /chat/completions).")
PARAMS = {"type": "object", "properties": {"x": {"type": "integer"}}, "required": ["x"]}


def request(api, model, tools):
    # (room for a model that thinks before it answers: with a small limit its thinking can use all of it)
    ask = "Call the function `ping` with x = 1." if tools else "Say OK."
    if api == "chat":
        b = {"model": model, "stream": True, "max_tokens": 4000, "messages": [{"role": "user", "content": ask}]}
        if tools:
            b["tools"] = [{"type": "function", "function": {"name": "ping", "description": "ping", "parameters": PARAMS}}]
    elif api == "responses":
        b = {"model": model, "stream": True, "max_output_tokens": 4000, "input": ask}
        if tools:
            b["tools"] = [{"type": "function", "name": "ping", "description": "ping", "parameters": PARAMS}]
    else:
        b = {"model": model, "stream": True, "max_tokens": 4000, "messages": [{"role": "user", "content": ask}]}
        if tools:
            b["tools"] = [{"name": "ping", "description": "ping", "input_schema": PARAMS}]
    return b


def read(api, d, st):
    """One decoded object of the answer -> updates st (chunks, text, called); returns an error text or None."""
    if api == "chat":
        if "choices" not in d:
            return json.dumps(d)[:300] if d.get("error") or d.get("code") else None
        st["chunks"] += 1
        for c in d["choices"]:
            m = c.get("delta") or c.get("message") or {}
            st["text"] += m.get("content") or ""
            st["called"] |= bool(m.get("tool_calls"))
    elif api == "responses":
        t = d.get("type", "")
        if t == "error" or d.get("error"):
            return json.dumps(d)[:300]
        if t.startswith("response.") or d.get("object") == "response":
            st["chunks"] += 1
            st["text"] += d.get("delta", "") if t == "response.output_text.delta" else ""
            out = (d.get("response") or d).get("output") or []
            st["called"] |= t.startswith("response.function_call") or any(o.get("type") == "function_call" for o in out)
    else:
        t = d.get("type", "")
        if t == "error":
            return json.dumps(d)[:300]
        if t in ("message_start", "content_block_start", "content_block_delta", "message"):
            st["chunks"] += 1
            blocks = [d.get("content_block") or {}] + list(d.get("content") or [])
            st["called"] |= any(b.get("type") == "tool_use" for b in blocks)
            st["text"] += (d.get("delta") or {}).get("text") or ""
    return None


def main():
    argv = sys.argv[1:]
    api = "chat"
    if "--api" in argv:
        i = argv.index("--api")
        api = argv[i + 1] if i + 1 < len(argv) else ""
        del argv[i:i + 2]
    tools = "--tools" in argv
    args = [a for a in argv if a != "--tools"]
    if len(args) != 3 or api not in PATH:
        sys.exit(__doc__)
    base, model, key = args[0].rstrip("/"), args[1], os.environ.get(args[2], "")
    who = f"{model} at {base} ({api})"
    if base.endswith(("/chat/completions", "/messages", "/responses")):
        sys.exit(f"[check] {who}: the base URL must stop before the endpoint, not end in /{base.rsplit('/', 1)[1]}.\n{FIX}")
    head = {"content-type": "application/json", "authorization": "Bearer " + key}
    if api == "anthropic":
        head.update({"x-api-key": key, "anthropic-version": "2023-06-01"})
    req = urllib.request.Request(base + PATH[api], json.dumps(request(api, model, tools)).encode(), head)
    st = {"chunks": 0, "text": "", "called": False}
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            for line in r:
                line = line.decode("utf-8", "replace").strip()
                data = line[5:].strip() if line.startswith("data:") else line if line.startswith("{") else ""
                if not data or data == "[DONE]":
                    continue
                err = read(api, json.loads(data), st)
                if err:
                    sys.exit(f"[check] {who}: the server answered with an error: {err}")
    except urllib.error.HTTPError as e:
        msg = e.read().decode("utf-8", "replace")[:300]
        why = {401: "the key was refused", 403: "the key was refused", 404: f"no {PATH[api]} at this base URL, or no "
               "model of this name", 429: "rate limit or quota"}.get(e.code, "the request was refused")
        sys.exit(f"[check] {who}: HTTP {e.code} ({why}): {msg}\n{FIX if e.code in (400, 404, 405) else ''}".rstrip())
    except Exception as e:  # noqa: BLE001  (DNS, TLS, timeout, not JSON: all end the same way for the user)
        sys.exit(f"[check] {who}: no usable answer ({type(e).__name__}: {str(e)[:200]}).\n{FIX}")
    if not st["chunks"]:
        sys.exit(f"[check] {who}: answered, but not in the {api} format.\n{FIX}")
    if tools and not st["called"]:
        sys.exit(f"[check] {who}: answers, but did not call the function it was asked to call (it said: "
                 f"{st['text'][:120]!r}). The examinee's model must support function calling (tools).")
    print(f"[check] {who}: ok" + (" (calls functions)" if tools else ""))


if __name__ == "__main__":
    # A model may now and then answer the one small question without calling the function, and a busy server may
    # answer 429 or time out: such an answer is asked for again (4 tries) before the exam is stopped for it.
    import time
    for attempt in range(4):
        try:
            main()
            break
        except SystemExit as e:
            soft = isinstance(e.code, str) and any(w in e.code for w in ("did not call the function", "HTTP 429",
                                                                         "HTTP 5", "no usable answer"))
            if not soft or attempt == 3:
                raise
            print(f"{e.code.splitlines()[0]}  (try {attempt + 1} of 4, asking again)", flush=True)
            time.sleep(5 * (attempt + 1))
