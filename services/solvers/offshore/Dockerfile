FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openfoam \
    && rm -rf /var/lib/apt/lists/* && test -x /usr/bin/interFoam
ENV FOAM_ETC=/usr/share/openfoam/etc WM_PROJECT_DIR=/usr/share/openfoam
COPY *.mjs /opt/offshore/
WORKDIR /work
ENTRYPOINT ["node", "/opt/offshore/run.mjs"]
