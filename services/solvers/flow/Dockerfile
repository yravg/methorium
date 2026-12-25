FROM node:22-bookworm-slim
# Skip the tutorial package and discard unrelated solver executables in the same layer.
RUN apt-get update && apt-get install -y --no-install-recommends openfoam \
    && dpkg -L openfoam | grep '^/usr/bin/' | grep -Ev '/(blockMesh|checkMesh|simpleFoam)$' | xargs -r rm -f \
    && rm -rf /var/lib/apt/lists/* && test -x /usr/bin/simpleFoam
ENV FOAM_ETC=/usr/share/openfoam/etc WM_PROJECT_DIR=/usr/share/openfoam
COPY *.mjs /opt/flow/
WORKDIR /work
ENTRYPOINT ["node", "/opt/flow/flow.mjs"]
