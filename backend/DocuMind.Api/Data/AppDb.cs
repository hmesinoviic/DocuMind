using Microsoft.EntityFrameworkCore;

namespace DocuMind.Api.Data;

public sealed class User
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Email { get; set; } = "";
    public string Name { get; set; } = "";
    public bool EmailConfirmed { get; set; }
    public string? GoogleSubject { get; set; }
    public string PasswordHash { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public string Role { get; set; } = "Member";
}

public sealed class Document
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid OwnerId { get; set; }
    public string Name { get; set; } = "";
    public string ContentType { get; set; } = "";
    public long Size { get; set; }
    public int? PageCount { get; set; }
    public string? Language { get; set; }
    public int ChunkCount { get; set; }
    public string EmbeddingVersion { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public List<Chunk> Chunks { get; set; } = [];
    public DocumentFile? File { get; set; }
}

public sealed class DocumentFile
{
    public Guid DocumentId { get; set; }
    public byte[] Bytes { get; set; } = [];
}

public sealed class Chunk
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid DocumentId { get; set; }
    public int Index { get; set; }
    public int? Page { get; set; }
    public string Text { get; set; } = "";
    public float[] Embedding { get; set; } = [];
}

public sealed class Conversation
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid OwnerId { get; set; }
    public string Question { get; set; } = "";
    public string Answer { get; set; } = "";
    public string Mode { get; set; } = "";
    public string SourcesJson { get; set; } = "[]";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public sealed class AppDb(DbContextOptions<AppDb> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Document> Documents => Set<Document>();
    public DbSet<DocumentFile> Files => Set<DocumentFile>();
    public DbSet<Chunk> Chunks => Set<Chunk>();
    public DbSet<Conversation> Conversations => Set<Conversation>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        builder.Entity<User>().HasIndex(u => u.Email).IsUnique();
        builder.Entity<User>().Property(u => u.Email).HasMaxLength(254);
        builder.Entity<Document>().HasIndex(d => new { d.OwnerId, d.CreatedAt });
        builder.Entity<Document>().HasOne<User>().WithMany().HasForeignKey(d => d.OwnerId).OnDelete(DeleteBehavior.Cascade);
        builder.Entity<Document>().HasMany(d => d.Chunks).WithOne().HasForeignKey(c => c.DocumentId).OnDelete(DeleteBehavior.Cascade);
        builder.Entity<DocumentFile>().HasKey(x => x.DocumentId);
        builder.Entity<Document>().HasOne(d => d.File).WithOne().HasForeignKey<DocumentFile>(f => f.DocumentId).OnDelete(DeleteBehavior.Cascade);
        builder.Entity<Chunk>().HasIndex(c => new { c.DocumentId, c.Index }).IsUnique();
        builder.Entity<Conversation>().HasOne<User>().WithMany().HasForeignKey(c => c.OwnerId).OnDelete(DeleteBehavior.Cascade);
        builder.Entity<Conversation>().HasIndex(c => new { c.OwnerId, c.CreatedAt });
    }

    // MVP bootstrap: use EF migrations instead of EnsureCreated when evolving existing databases.
    public async Task InitializeAsync()
    {
        await Database.EnsureCreatedAsync();
        await Database.ExecuteSqlRawAsync("CREATE EXTENSION IF NOT EXISTS vector");
        await Database.ExecuteSqlRawAsync("""
            ALTER TABLE "Users" ADD COLUMN IF NOT EXISTS "EmailConfirmed" boolean NOT NULL DEFAULT false;
            ALTER TABLE "Users" ADD COLUMN IF NOT EXISTS "GoogleSubject" text;
            CREATE UNIQUE INDEX IF NOT EXISTS "UX_Users_GoogleSubject" ON "Users" ("GoogleSubject");
            ALTER TABLE "Documents" ADD COLUMN IF NOT EXISTS "Language" text;
            ALTER TABLE "Chunks" ADD COLUMN IF NOT EXISTS "Vector" vector(384)
            GENERATED ALWAYS AS ("Embedding"::vector(384)) STORED
            """);
    }
}
