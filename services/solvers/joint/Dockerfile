FROM debian:bookworm-slim@sha256:8fc23199a66929a35c183c2592c022cd5a99f07fd512fc0e1b9cee4b7329fe2c AS tools
RUN apt-get update && apt-get install -y --no-install-recommends \
    gmsh=4.8.4+ds2-3 calculix-ccx=2.20-1 python3 \
    && rm -rf /var/lib/apt/lists/*
ENV OMP_NUM_THREADS=1 CCX_NPROC_RESULTS=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /work
FROM tools AS solver
COPY *.py /app/
ENTRYPOINT ["python3", "/app/solve.py"]
