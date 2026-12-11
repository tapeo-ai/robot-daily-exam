"""Before Claude Code / Codex starts work: one small call to the model in the API that harness speaks (Anthropic
Messages / OpenAI Responses). Wrong address, key, model name or format: say so and stop (exit 1), so the exam fails
at once instead of running a day with a harness that cannot reach its model. Once per container."""
import json, os, subprocess, sys
from pathlib import Path

h, argv = sys.argv[1], sys.argv[2:]
ok = Path("/tmp/.rde_model_ok")
work = ("--print" in argv or "-p" in argv) if h == "claude" else "exec" in argv
if not work or ok.exists():
    sys.exit(0)
arg = lambda n: next((argv[i + 1] for i, a in enumerate(argv[:-1]) if a == n), "")
if h == "claude":
    if not os.environ.get("ANTHROPIC_API_KEY"):      # a subscription token: nothing to check here
        sys.exit(0)
    base = os.environ.get("ANTHROPIC_BASE_URL") or "https://api.anthropic.com"
    model, var, api = os.environ.get("ANTHROPIC_MODEL") or arg("--model"), "ANTHROPIC_API_KEY", "anthropic"
else:
    home = Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex")
    if not os.environ.get("OPENAI_API_KEY"):
        try:
            os.environ["OPENAI_API_KEY"] = json.loads((home / "auth.json").read_text()).get("OPENAI_API_KEY") or ""
        except (OSError, ValueError):
            pass
    base = os.environ.get("OPENAI_BASE_URL") or "https://api.openai.com/v1"
    model, var, api = arg("--model") or arg("-m"), "OPENAI_API_KEY", "responses"
if not model:
    sys.exit(0)
r = subprocess.run([sys.executable, "/opt/rde/check/check_model.py", base, model, var, "--tools", "--api", api],
                   capture_output=True, text=True)
print((r.stdout + r.stderr).strip(), flush=True)
if r.returncode:
    out = (r.stdout + r.stderr).strip() + "\nRDE: the examinee's model cannot be used as given; the exam stops here."
    print(out.splitlines()[-1], flush=True)
    Path("/tmp/.rde_model_bad").write_text(out + "\n")
    sys.exit(1)
ok.write_text("ok")
