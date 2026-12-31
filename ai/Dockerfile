FROM python:3.12-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils tesseract-ocr tesseract-ocr-eng tesseract-ocr-hrv tesseract-ocr-deu && rm -rf /var/lib/apt/lists/*
ENV OCR_LANGS=eng+hrv+deu
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY main.py engine.py ./
RUN useradd --create-home appuser
USER appuser
EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
