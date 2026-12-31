FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY backend/DocuMind.Api/ ./
# Keep public authentication routes and disable Swagger in the hosted image.
RUN sed -i -e '/^app.UseSwaggerUI();/d' -e 's|^app.UseSwagger();|app.MapGet("/live", () => Results.Ok());|' Program.cs && \
    grep -q '"/live"' Program.cs && grep -q '"/register"' Program.cs && grep -q '"/demo"' Program.cs && grep -q '"/login"' Program.cs
RUN dotnet publish DocuMind.Api.csproj -c Release -o /out

FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble
RUN apt-get update && apt-get install -y --no-install-recommends python3-venv ca-certificates poppler-utils tesseract-ocr tesseract-ocr-eng tesseract-ocr-hrv tesseract-ocr-deu && rm -rf /var/lib/apt/lists/*
COPY ai/requirements.txt /tmp/requirements.txt
RUN python3 -m venv /venv && /venv/bin/pip install --no-cache-dir -r /tmp/requirements.txt
WORKDIR /app
COPY --from=build /out/ ./
COPY ai/main.py ai/engine.py /app/ai/
COPY deploy/limits.py /app/ai/
RUN grep -q 'if not sources or not key:' ai/main.py && sed -i '/^    if not sources or not key:/i\    from limits import reserve' ai/main.py && \
    sed -i 's/if not sources or not key:/if not sources or not key or not reserve():/' ai/main.py && \
    /venv/bin/python -m py_compile ai/main.py
COPY deploy/start.py ./
ENV OCR_LANGS=eng+hrv+deu DOTNET_gcServer=0 PYTHONDONTWRITEBYTECODE=1
USER app
EXPOSE 10000
ENTRYPOINT ["/venv/bin/python","/app/start.py"]
