# The examinee's container: the prebuilt rde-agent image (Python, Claude Code, Codex) plus this exam's factory files.
ARG RDE_AGENT_IMAGE=ghcr.io/haochen2115/rde:1204-agent
FROM $RDE_AGENT_IMAGE
COPY factory/ /opt/factory/
# before the harness starts, one small call to the model in the harness's own API: a wrong address, key, model name
# or API format ends the exam there with a plain message (check/gate.py)
COPY check/ /opt/rde/check/
RUN chmod +x /opt/rde/check/bin/*
ENV PATH=/opt/rde/check/bin:$PATH
