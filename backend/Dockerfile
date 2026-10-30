# PhotoSathi backend image (development).
#
# Python 3.12 slim keeps the image small. Dev tools (black, ruff) are
# installed too so formatting and linting run in the same environment as
# the tests. A separate production image comes with deployment.

FROM python:3.12-slim

# No .pyc files in the mounted source; unbuffered logs show up immediately.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Install dependencies first so Docker caches this layer between code edits.
COPY requirements.txt requirements-dev.txt ./
# A current pip first: older ones have published security fixes (D-052).
RUN pip install --upgrade pip && pip install -r requirements-dev.txt

COPY . .

EXPOSE 8000
# Uvicorn serves HTTP and WebSockets and reloads on code edits (D-052).
CMD ["uvicorn", "config.asgi:application", "--host", "0.0.0.0", "--port", "8000", "--reload"]
