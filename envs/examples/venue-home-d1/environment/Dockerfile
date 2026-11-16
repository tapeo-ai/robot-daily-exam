FROM python:3.11-slim
ARG APT_MIRROR="mirrors.aliyun.com"
ARG PIP_INDEX="https://mirrors.aliyun.com/pypi/simple"
ARG NPM_REGISTRY="https://registry.npmmirror.com"
RUN if [ -n "$APT_MIRROR" ]; then sed -i "s|deb.debian.org|$APT_MIRROR|g" /etc/apt/sources.list.d/debian.sources; fi \
    && apt-get update && apt-get install -y --no-install-recommends curl ca-certificates procps git \
       $( [ -n "$NPM_REGISTRY" ] && echo nodejs npm ) && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir ${PIP_INDEX:+-i $PIP_INDEX} numpy scipy opencv-python-headless
# the base harness, preinstalled (Harbor skips its own install when `claude` is there); others come with -a
RUN if [ -n "$NPM_REGISTRY" ]; then npm install -g @anthropic-ai/claude-code --registry=$NPM_REGISTRY; \
    else curl -fsSL https://downloads.claude.ai/claude-code-releases/bootstrap.sh | bash; fi \
    && PATH=/root/.local/bin:$PATH claude --version
ENV PATH=/root/.local/bin:$PATH
COPY factory/ /opt/factory/
ENV EMBODIED_ENV_URL=http://world:8875 PYTHONUNBUFFERED=1
WORKDIR /home/robot
