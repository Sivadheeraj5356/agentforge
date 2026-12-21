FROM oven/bun:1.3.14-slim AS bun
FROM python:3.12-slim
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
COPY services/evaluator/shellcode/ /opt/shellcode/
WORKDIR /opt/agentforge-eval
COPY fixtures/eval/broken-orders-api/environment/requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir -r /tmp/requirements.txt
