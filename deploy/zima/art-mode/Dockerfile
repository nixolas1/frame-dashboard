FROM python:3.12-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends chromium && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir samsungframetv==4.1.4 playwright==1.56.0
ENV HOME=/tmp
USER 1000:1000
ENTRYPOINT ["python","/worker/sync.py"]
