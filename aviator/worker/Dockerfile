FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-numpy chromium ca-certificates git tini && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ENV CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium OPENBLAS_NUM_THREADS=2 OMP_NUM_THREADS=2
# Image must be built with --build-arg GIT_SHA=$(git rev-parse HEAD).
ARG GIT_SHA
ENV AVIATOR_GIT_SHA=$GIT_SHA
USER node
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["npm", "run", "worker"]
