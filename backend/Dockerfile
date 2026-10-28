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
RUN pip install -r requirements-dev.txt

COPY . .

EXPOSE 8000
CMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]
