using System.Globalization;
using DocuMind.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace DocuMind.Api.Services;
public record SearchHit(Guid DocumentId, string Document, int? Page, int ChunkIndex, string Text, double Score);

public sealed class DocumentSearch(AppDb db, AiClient ai)
{
    public async Task<List<SearchHit>> FindAsync(Guid owner, string text, Guid? documentId, int take, CancellationToken ct)
    {
        var query = await ai.EmbedAsync(text, ct);
        if (query.Embedding.Length != 384 || query.Embedding.Any(x => !float.IsFinite(x)))
            throw new AiException("Invalid search vector");
        if (query.Embedding.All(x => x == 0)) return [];
        var vector = "[" + string.Join(",", query.Embedding.Select(v => v.ToString("R", CultureInfo.InvariantCulture))) + "]";
        // Exact cosine retrieval in PostgreSQL, with owner and embedding-space filters applied before ranking.
        var rows = await db.Database.SqlQuery<SearchHit>($"""
          SELECT c."DocumentId", d."Name" AS "Document", c."Page", c."Index" AS "ChunkIndex",
                 c."Text", 1 - (c."Vector" <=> CAST({vector} AS vector)) AS "Score"
          FROM "Chunks" c JOIN "Documents" d ON d."Id" = c."DocumentId"
          WHERE NOT d."Trashed" AND d."OwnerId" = {owner} AND d."EmbeddingVersion" = {query.EmbeddingVersion}
            AND ({documentId ?? Guid.Empty} = CAST('00000000-0000-0000-0000-000000000000' AS uuid) OR d."Id" = {documentId ?? Guid.Empty})
          ORDER BY c."Vector" <=> CAST({vector} AS vector)
          LIMIT {take}
          """).ToListAsync(ct);
        var threshold = query.EmbeddingVersion.StartsWith("openai:", StringComparison.Ordinal) ? 0.15 : 0.03;
        return rows.Where(r => double.IsFinite(r.Score) && r.Score >= threshold).ToList();
    }
}
