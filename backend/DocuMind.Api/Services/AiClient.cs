using System.Net.Http.Json;
using System.Text.Json;

namespace DocuMind.Api.Services;
public record IngestChunk(int Index, int? Page, string Text, float[] Embedding);
public record IngestResult(List<IngestChunk> Chunks, int? PageCount, string EmbeddingVersion, string? Language);
public record EmbedResult(float[] Embedding, string EmbeddingVersion);
public record AnswerResult(string Answer, string Mode);
public record AiSource(string Document, int? Page, string Text);
public record HealthResult(string Status, string Embedding, string Mode);

public sealed class AiException(string message, int status = 502) : Exception(message)
{
    public int Status { get; } = status;
}

public sealed class AiClient(HttpClient client)
{
    public async Task<IngestResult> IngestAsync(string name, byte[] raw, CancellationToken ct)
    {
        using var content = new MultipartFormDataContent();
        content.Add(new ByteArrayContent(raw), "file", name);
        using var response = await client.PostAsync("ingest", content, ct);
        return await Read<IngestResult>(response, ct);
    }

    public async Task<EmbedResult> EmbedAsync(string text, CancellationToken ct)
    {
        using var response = await client.PostAsJsonAsync("embed", new { text }, ct);
        return await Read<EmbedResult>(response, ct);
    }

    public async Task<AnswerResult> AnswerAsync(string question, IEnumerable<AiSource> sources, CancellationToken ct)
    {
        using var response = await client.PostAsJsonAsync("answer", new { question, sources }, ct);
        return await Read<AnswerResult>(response, ct);
    }

    public async IAsyncEnumerable<AnswerResult> StreamAsync(string question, AiSource[] sources,object options,
        [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken ct)
    {
        using var req=new HttpRequestMessage(HttpMethod.Post,"stream"){Content=JsonContent.Create(new {question,sources,options})};
        using var res=await client.SendAsync(req,HttpCompletionOption.ResponseHeadersRead,ct);
        res.EnsureSuccessStatusCode();
        using var reader=new StreamReader(await res.Content.ReadAsStreamAsync(ct));
        var serializer=new JsonSerializerOptions(JsonSerializerDefaults.Web);
        while(await reader.ReadLineAsync(ct) is string line)
            yield return JsonSerializer.Deserialize<AnswerResult>(line,serializer) ?? throw new AiException("Missing AI output");
    }

    public async Task<HealthResult> HealthAsync(CancellationToken ct)
    {
        using var response = await client.GetAsync("health", ct);
        return await Read<HealthResult>(response, ct);
    }

    private static async Task<T> Read<T>(HttpResponseMessage response, CancellationToken ct)
    {
        if (!response.IsSuccessStatusCode)
        {
            var message = "The AI service could not process this request.";
            var status = (int)response.StatusCode;
            try
            {
                using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync(ct));
                if (json.RootElement.TryGetProperty("detail", out var detail) && detail.ValueKind == JsonValueKind.String)
                    message = detail.GetString() ?? message;
            }
            catch (JsonException) { }
            throw new AiException(status is 400 or 422 ? message : "AI service is temporarily unavailable.", status is 400 or 422 ? 422 : 502);
        }
        return await response.Content.ReadFromJsonAsync<T>(cancellationToken: ct)
            ?? throw new AiException("Invalid AI service response");
    }
}
