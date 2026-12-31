using System.IdentityModel.Tokens.Jwt;
using System.Net.Mail;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using System.Threading.RateLimiting;
using DocuMind.Api.Data;
using DocuMind.Api.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);
const long maxFile = 10 * 1024 * 1024;
builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = maxFile + 1024 * 1024);
builder.Services.Configure<FormOptions>(o => o.MultipartBodyLengthLimit = maxFile + 1024 * 1024);
var jwtSecret = builder.Configuration["Jwt:Secret"];
if (string.IsNullOrEmpty(jwtSecret) || Encoding.UTF8.GetByteCount(jwtSecret) < 32)
    throw new InvalidOperationException("Jwt:Secret must contain at least 32 bytes.");
var signingKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret));
var issuer = builder.Configuration["Jwt:Issuer"] ?? "DocuMind";
var audience = builder.Configuration["Jwt:Audience"] ?? "DocuMind.Web";
builder.Services.AddDbContext<AppDb>(o => o.UseNpgsql(builder.Configuration.GetConnectionString("Default")
    ?? throw new InvalidOperationException("ConnectionStrings:Default is required")));
builder.Services.AddScoped<PasswordHasher<User>>();
builder.Services.AddScoped<DocumentSearch>();
builder.Services.AddHttpClient<AiClient>(c =>
{
    c.BaseAddress = new Uri((builder.Configuration["Ai:BaseUrl"] ?? "http://localhost:8000").TrimEnd('/') + "/");
    c.Timeout = TimeSpan.FromSeconds(180);
});
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
{
    o.MapInboundClaims = false;
    o.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuerSigningKey = true, IssuerSigningKey = signingKey,
        ValidateIssuer = true, ValidIssuer = issuer,
        ValidateAudience = true, ValidAudience = audience,
        ValidateLifetime = true, ClockSkew = TimeSpan.FromSeconds(30),
        NameClaimType = "name", RoleClaimType = "role"
    };
});
builder.Services.AddAuthorization(o => o.AddPolicy("Admin", p => p.RequireRole("Admin")));
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = 429;
    o.AddFixedWindowLimiter("auth", x => { x.PermitLimit = 30; x.Window = TimeSpan.FromMinutes(1); x.QueueLimit = 0; });
    o.AddPolicy("work", context => RateLimitPartition.GetFixedWindowLimiter(
        context.User.FindFirst("sub")?.Value ?? "anonymous", _ => new FixedWindowRateLimiterOptions
        { PermitLimit = 30, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
});
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(s =>
{
    s.SwaggerDoc("v1", new() { Title = "DocuMind API", Version = "v1" });
    s.AddSecurityDefinition("Bearer", new() { Type = Microsoft.OpenApi.Models.SecuritySchemeType.Http, Scheme = "bearer", BearerFormat = "JWT" });
    s.AddSecurityRequirement(new() {
        { new() { Reference = new() { Type = Microsoft.OpenApi.Models.ReferenceType.SecurityScheme, Id = "Bearer" } }, Array.Empty<string>() }
    });
});
var app = builder.Build();
var json = new JsonSerializerOptions(JsonSerializerDefaults.Web);
app.Use(async (ctx, next) =>
{
    try { await next(ctx); }
    catch (AiException e) when (!ctx.Response.HasStarted)
    { ctx.Response.StatusCode = e.Status; await ctx.Response.WriteAsJsonAsync(new { error = e.Message }); }
    catch (HttpRequestException) when (!ctx.Response.HasStarted)
    { ctx.Response.StatusCode = 502; await ctx.Response.WriteAsJsonAsync(new { error = "AI service is unavailable." }); }
    catch (TaskCanceledException) when (!ctx.RequestAborted.IsCancellationRequested && !ctx.Response.HasStarted)
    { ctx.Response.StatusCode = 504; await ctx.Response.WriteAsJsonAsync(new { error = "AI service timed out." }); }
    catch (Exception e) when (!ctx.Response.HasStarted && !ctx.RequestAborted.IsCancellationRequested)
    {
        app.Logger.LogError(e, "Request failed");
        ctx.Response.StatusCode = 500;
        await ctx.Response.WriteAsJsonAsync(new { error = "An unexpected error occurred." });
    }
});
app.UseSwagger();
app.UseSwaggerUI();
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDb>();
    for (var attempt = 0; ; attempt++)
    {
        try { await db.InitializeAsync(); break; }
        catch when (attempt < 9) { await Task.Delay(2000); }
    }
    var adminEmail = builder.Configuration["Admin:Email"]?.Trim().ToLowerInvariant();
    var adminPass = builder.Configuration["Admin:Password"];
    if (!string.IsNullOrWhiteSpace(adminEmail) && adminPass is { Length: >= 12 } && !await db.Users.AnyAsync(u => u.Email == adminEmail))
    {
        var user = new User { Name = "Administrator", Email = adminEmail, Role = "Admin" };
        user.PasswordHash = scope.ServiceProvider.GetRequiredService<PasswordHasher<User>>().HashPassword(user, adminPass);
        db.Users.Add(user); await db.SaveChangesAsync();
    }
}


object Profile(User user) => new { user.Id, user.Name, user.Email, user.Role };
object Token(User user)
{
    var claims = new[] { new Claim("sub", user.Id.ToString()), new Claim("name", user.Name), new Claim("role", user.Role) };
    var now = DateTime.UtcNow;
    var token = new JwtSecurityToken(issuer, audience, claims, now, now.AddHours(8), new SigningCredentials(signingKey, SecurityAlgorithms.HmacSha256));
    return new { token = new JwtSecurityTokenHandler().WriteToken(token), user = Profile(user) };
}
IResult Error(string message, int code = 400) => Results.Json(new { error = message }, statusCode: code);
object Doc(Document d) => new { d.Id, d.Name, d.ContentType, d.Size, d.PageCount, d.ChunkCount, d.EmbeddingVersion, d.CreatedAt };

var api = app.MapGroup("/api");
api.MapGet("/health", async (AppDb db, AiClient ai, CancellationToken ct) =>
{
    if (!await db.Database.CanConnectAsync(ct)) return Results.StatusCode(503);
    var state = await ai.HealthAsync(ct);
    return Results.Ok(state);
});
var auth = api.MapGroup("/auth").RequireRateLimiting("auth");
auth.MapPost("/register", async (RegisterRequest input, AppDb db, PasswordHasher<User> hasher, CancellationToken ct) =>
{
    var email = (input.Email ?? "").Trim().ToLowerInvariant();
    var name = (input.Name ?? "").Trim();
    var password = input.Password ?? "";
    if (name.Length is < 2 or > 100 || email.Length > 254 || !MailAddress.TryCreate(email, out var address) ||
        address.Address != email || password.Length is < 10 or > 128)
        return Error("Enter a valid email, a name (2–100 characters) and a password (10–128 characters).");
    if (await db.Users.AnyAsync(u => u.Email == email, ct)) return Error("Unable to register this email.", 409);
    var user = new User { Email = email, Name = name };
    user.PasswordHash = hasher.HashPassword(user, password);
    db.Users.Add(user);
    try { await db.SaveChangesAsync(ct); }
    catch (DbUpdateException e) when (e.InnerException is PostgresException { SqlState: "23505" })
    { return Error("Unable to register this email.", 409); }
    return Results.Ok(Token(user));
});
auth.MapPost("/login", async (LoginRequest input, AppDb db, PasswordHasher<User> hasher, CancellationToken ct) =>
{
    var email = (input.Email ?? "").Trim().ToLowerInvariant();
    if (email.Length > 254 || (input.Password?.Length ?? 0) > 128) return Error("Invalid credentials.", 401);
    var user = await db.Users.SingleOrDefaultAsync(u => u.Email == email, ct);
    if (user is null || hasher.VerifyHashedPassword(user, user.PasswordHash, input.Password ?? "") == PasswordVerificationResult.Failed)
        return Error("Invalid credentials.", 401);
    return Results.Ok(Token(user));
});
// Each demo receives an isolated account, not a shared public password.
auth.MapPost("/demo", async (AppDb db, PasswordHasher<User> hasher, CancellationToken ct) =>
{
    if (!builder.Configuration.GetValue("Demo:Enabled", true)) return Error("Demo is disabled.", 403);
    var user = new User { Name = "Demo User", Email = $"demo-{Guid.NewGuid():N}@example.invalid" };
    user.PasswordHash = hasher.HashPassword(user, Guid.NewGuid().ToString("N") + Guid.NewGuid().ToString("N"));
    db.Users.Add(user); await db.SaveChangesAsync(ct);
    return Results.Ok(Token(user));
});

var secured = api.MapGroup("").RequireAuthorization();
secured.MapGet("/me", async (ClaimsPrincipal principal, AppDb db, CancellationToken ct) =>
{
    var user = await db.Users.FindAsync(new object[] { AuthOwner.Get(principal) }, ct);
    return user is null ? Results.NotFound() : Results.Ok(Profile(user));
});
secured.MapGet("/documents", async (ClaimsPrincipal principal, AppDb db, CancellationToken ct) =>
    Results.Ok(await db.Documents.AsNoTracking().Where(d => d.OwnerId == AuthOwner.Get(principal))
        .OrderByDescending(d => d.CreatedAt)
        .Select(d => new { d.Id, d.Name, d.ContentType, d.Size, d.PageCount, d.ChunkCount, d.EmbeddingVersion, d.CreatedAt }).ToListAsync(ct)));
secured.MapPost("/documents", async (HttpRequest request, ClaimsPrincipal principal, AppDb db, AiClient ai, CancellationToken ct) =>
{
    if (!request.HasFormContentType) return Error("Send a multipart form with a file.");
    var form = await request.ReadFormAsync(ct);
    var file = form.Files.GetFile("file");
    if (file is null || file.Length == 0 || file.Length > maxFile) return Error("Select a file up to 10 MB.");
    var name = Path.GetFileName(file.FileName.Replace('\\', '/')).Trim();
    var extension = Path.GetExtension(name).ToLowerInvariant();
    var contentType = extension switch
    {
        ".pdf" => "application/pdf", ".docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".txt" => "text/plain", ".md" => "text/markdown", _ => null
    };
    if (string.IsNullOrWhiteSpace(name) || name.Length > 255 || contentType is null || name.Any(char.IsControl))
        return Error("Only PDF, DOCX, TXT and MD are supported.");
    var owner = AuthOwner.Get(principal);
    if (await db.Documents.CountAsync(d => d.OwnerId == owner, ct) >= 50)
        return Error("Workspace limit reached (50 documents). Delete a document first.", 409);
    using var stream = new MemoryStream(); await file.CopyToAsync(stream, ct); var raw = stream.ToArray();
    var ingested = await ai.IngestAsync(name, raw, ct);
    if (ingested.Chunks.Count is < 1 or > 600 || ingested.Chunks.Any(c => c.Embedding.Length != 384 || c.Embedding.Any(x => !float.IsFinite(x))))
        throw new AiException("Invalid document index");
    var doc = new Document { OwnerId = owner, Name = name, ContentType = contentType, Size = raw.Length,
        PageCount = ingested.PageCount, ChunkCount = ingested.Chunks.Count, EmbeddingVersion = ingested.EmbeddingVersion,
        File = new DocumentFile { Bytes = raw } };
    doc.Chunks = ingested.Chunks.Select(c => new Chunk { DocumentId = doc.Id, Index = c.Index, Page = c.Page, Text = c.Text, Embedding = c.Embedding }).ToList();
    db.Documents.Add(doc); await db.SaveChangesAsync(ct);
    return Results.Created($"/api/documents/{doc.Id}", Doc(doc));
}).RequireRateLimiting("work");
secured.MapGet("/documents/{id:guid}", async (Guid id, ClaimsPrincipal principal, AppDb db, CancellationToken ct) =>
{
    var doc = await db.Documents.AsNoTracking().Where(d => d.Id == id && d.OwnerId == AuthOwner.Get(principal)).FirstOrDefaultAsync(ct);
    return doc is null ? Results.NotFound() : Results.Ok(Doc(doc));
});
secured.MapGet("/documents/{id:guid}/download", async (Guid id, ClaimsPrincipal principal, AppDb db, CancellationToken ct) =>
{
    var doc = await db.Documents.AsNoTracking().Include(d => d.File).SingleOrDefaultAsync(d => d.Id == id && d.OwnerId == AuthOwner.Get(principal), ct);
    return doc?.File is null ? Results.NotFound() : Results.File(doc.File.Bytes, doc.ContentType, doc.Name);
});
secured.MapDelete("/documents/{id:guid}", async (Guid id, ClaimsPrincipal principal, AppDb db, CancellationToken ct) =>
{
    var owner = AuthOwner.Get(principal);
    await using var tx = await db.Database.BeginTransactionAsync(ct);
    var deleted = await db.Documents.Where(d => d.Id == id && d.OwnerId == owner).ExecuteDeleteAsync(ct);
    if (deleted == 0) return Results.NotFound();
    await db.Conversations.Where(c => c.OwnerId == owner && c.SourcesJson.Contains(id.ToString())).ExecuteDeleteAsync(ct);
    await tx.CommitAsync(ct);
    return Results.NoContent();
});
secured.MapGet("/search", async (string q, Guid? documentId, ClaimsPrincipal principal, DocumentSearch search, CancellationToken ct) =>
{
    if (string.IsNullOrWhiteSpace(q) || q.Length > 2000) return Error("Enter a search query (1–2000 characters).");
    return Results.Ok(await search.FindAsync(AuthOwner.Get(principal), q.Trim(), documentId, 8, ct));
}).RequireRateLimiting("work");
secured.MapPost("/chat", async (AskRequest input, ClaimsPrincipal principal, AppDb db, DocumentSearch search, AiClient ai, CancellationToken ct) =>
{
    var question = input.Question?.Trim() ?? "";
    if (question.Length is < 1 or > 2000) return Error("Enter a question (1–2000 characters).");
    var owner = AuthOwner.Get(principal);
    var hits = await search.FindAsync(owner, question, input.DocumentId, 5, ct);
    var result = await ai.AnswerAsync(question, hits.Select(h => new AiSource(h.Document, h.Page, h.Text)), ct);
    var conversation = new Conversation { OwnerId = owner, Question = question, Answer = result.Answer, Mode = result.Mode,
        SourcesJson = JsonSerializer.Serialize(hits, json) };
    db.Conversations.Add(conversation); await db.SaveChangesAsync(ct);
    return Results.Ok(new { conversation.Id, conversation.Question, conversation.Answer, conversation.Mode, conversation.CreatedAt, sources = hits });
}).RequireRateLimiting("work");
secured.MapGet("/history", async (ClaimsPrincipal principal, AppDb db, CancellationToken ct) =>
{
    var history = await db.Conversations.AsNoTracking().Where(c => c.OwnerId == AuthOwner.Get(principal)).OrderByDescending(c => c.CreatedAt).Take(50).ToListAsync(ct);
    return Results.Ok(history.Select(c => new { c.Id, c.Question, c.Answer, c.Mode, c.CreatedAt, sources = JsonSerializer.Deserialize<List<SearchHit>>(c.SourcesJson, json) }));
});
secured.MapDelete("/history", async (ClaimsPrincipal principal, AppDb db, CancellationToken ct) =>
{
    await db.Conversations.Where(c => c.OwnerId == AuthOwner.Get(principal)).ExecuteDeleteAsync(ct);
    return Results.NoContent();
});
secured.MapGet("/admin/overview", async (AppDb db, CancellationToken ct) =>
    Results.Ok(new { users = await db.Users.CountAsync(ct), documents = await db.Documents.CountAsync(ct),
        chunks = await db.Chunks.CountAsync(ct), questions = await db.Conversations.CountAsync(ct) })).RequireAuthorization("Admin");

app.Run();

record RegisterRequest(string? Name, string? Email, string? Password);
record LoginRequest(string? Email, string? Password);
record AskRequest(string? Question, Guid? DocumentId);

static class AuthOwner { public static Guid Get(ClaimsPrincipal principal) => Guid.Parse(principal.FindFirstValue("sub")!); }
