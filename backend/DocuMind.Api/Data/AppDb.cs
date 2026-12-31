using Microsoft.EntityFrameworkCore;

namespace DocuMind.Api.Data;

public sealed class User
{
    public string Plan { get; set; } = "Free";
    public bool Suspended { get; set; } = false;
    public bool TwoStep { get; set; } = false;
    public string Avatar { get; set; } = "";
    public string Day { get; set; } = "";
    public int Used { get; set; } = 0;
    public DateTime? LastLogin { get; set; }
    public string Subscription { get; set; } = "";
    public DateTime? EventAt { get; set; }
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
    public string Folder { get; set; } = "";
    public string Tags { get; set; } = "";
    public bool Favorite { get; set; } = false;
    public bool Trashed { get; set; } = false;
    public string Fingerprint { get; set; } = "";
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
    public string Thread { get; set; } = "";
    public string Title { get; set; } = "";
    public bool Pinned { get; set; } = false;
    public int Rating { get; set; } = 0;
    public string Tool { get; set; } = "ask";
    public int Duration { get; set; } = 0;
    public int Tokens { get; set; } = 0;
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid OwnerId { get; set; }
    public string Question { get; set; } = "";
    public string Answer { get; set; } = "";
    public string Mode { get; set; } = "";
    public string SourcesJson { get; set; } = "[]";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public sealed class Entry
{
    public Guid Id {get;set;}=Guid.NewGuid();
    public Guid OwnerId {get;set;}
    public string Kind {get;set;}="";
    public Guid Target {get;set;}
    public string Name {get;set;}="";
    public string Body {get;set;}="";
    [System.Text.Json.Serialization.JsonIgnore] public string Secret {get;set;}="";
    public DateTime Created {get;set;}=DateTime.UtcNow;
    public DateTime? Expires {get;set;}
}

public sealed class AppDb(DbContextOptions<AppDb> options) : DbContext(options)
{
    public DbSet<Entry> Records => Set<Entry>();
    public DbSet<User> Users => Set<User>();
    public DbSet<Document> Documents => Set<Document>();
    public DbSet<DocumentFile> Files => Set<DocumentFile>();
    public DbSet<Chunk> Chunks => Set<Chunk>();
    public DbSet<Conversation> Conversations => Set<Conversation>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        builder.Entity<Entry>().HasOne<User>().WithMany().HasForeignKey(x=>x.OwnerId).OnDelete(DeleteBehavior.Cascade);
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
            ALTER TABLE "Users" ADD COLUMN IF NOT EXISTS "Plan" text NOT NULL DEFAULT 'Free';
            ALTER TABLE "Users" ADD COLUMN IF NOT EXISTS "Suspended" boolean NOT NULL DEFAULT false;
            ALTER TABLE "Users" ADD COLUMN IF NOT EXISTS "TwoStep" boolean NOT NULL DEFAULT false;
            ALTER TABLE "Users" ADD COLUMN IF NOT EXISTS "Avatar" text NOT NULL DEFAULT '';
            ALTER TABLE "Users" ADD COLUMN IF NOT EXISTS "Day" text NOT NULL DEFAULT '';
            ALTER TABLE "Users" ADD COLUMN IF NOT EXISTS "Used" integer NOT NULL DEFAULT 0;
            ALTER TABLE "Users" ADD COLUMN IF NOT EXISTS "LastLogin" timestamptz;
            ALTER TABLE "Users" ADD COLUMN IF NOT EXISTS "Subscription" text NOT NULL DEFAULT '';
            ALTER TABLE "Users" ADD COLUMN IF NOT EXISTS "EventAt" timestamptz;
            ALTER TABLE "Documents" ADD COLUMN IF NOT EXISTS "Folder" text NOT NULL DEFAULT '';
            ALTER TABLE "Documents" ADD COLUMN IF NOT EXISTS "Tags" text NOT NULL DEFAULT '';
            ALTER TABLE "Documents" ADD COLUMN IF NOT EXISTS "Favorite" boolean NOT NULL DEFAULT false;
            ALTER TABLE "Documents" ADD COLUMN IF NOT EXISTS "Trashed" boolean NOT NULL DEFAULT false;
            ALTER TABLE "Documents" ADD COLUMN IF NOT EXISTS "Fingerprint" text NOT NULL DEFAULT '';
            ALTER TABLE "Conversations" ADD COLUMN IF NOT EXISTS "Thread" text NOT NULL DEFAULT '';
            ALTER TABLE "Conversations" ADD COLUMN IF NOT EXISTS "Title" text NOT NULL DEFAULT '';
            ALTER TABLE "Conversations" ADD COLUMN IF NOT EXISTS "Pinned" boolean NOT NULL DEFAULT false;
            ALTER TABLE "Conversations" ADD COLUMN IF NOT EXISTS "Rating" integer NOT NULL DEFAULT 0;
            ALTER TABLE "Conversations" ADD COLUMN IF NOT EXISTS "Tool" text NOT NULL DEFAULT 'ask';
            ALTER TABLE "Conversations" ADD COLUMN IF NOT EXISTS "Duration" integer NOT NULL DEFAULT 0;
            ALTER TABLE "Conversations" ADD COLUMN IF NOT EXISTS "Tokens" integer NOT NULL DEFAULT 0;
            CREATE TABLE IF NOT EXISTS "Records" ("Id" uuid PRIMARY KEY, "OwnerId" uuid NOT NULL REFERENCES "Users"("Id") ON DELETE CASCADE,
              "Kind" text NOT NULL, "Target" uuid NOT NULL, "Name" text NOT NULL, "Body" text NOT NULL, "Secret" text NOT NULL,
              "Created" timestamptz NOT NULL, "Expires" timestamptz);
            CREATE INDEX IF NOT EXISTS "IX_Records_OwnerId_Kind" ON "Records" ("OwnerId","Kind");
            CREATE INDEX IF NOT EXISTS "IX_Records_Target" ON "Records" ("Target");
            CREATE UNIQUE INDEX IF NOT EXISTS "onePolicy" ON "Records" ("Kind") WHERE "Kind"='policy';
            UPDATE "Conversations" SET "Thread"="Id"::text WHERE "Thread"='';
            ALTER TABLE "Users" ADD COLUMN IF NOT EXISTS "EmailConfirmed" boolean NOT NULL DEFAULT false;
            ALTER TABLE "Users" ADD COLUMN IF NOT EXISTS "GoogleSubject" text;
            CREATE UNIQUE INDEX IF NOT EXISTS "UX_Users_GoogleSubject" ON "Users" ("GoogleSubject");
            ALTER TABLE "Documents" ADD COLUMN IF NOT EXISTS "Language" text;
            ALTER TABLE "Chunks" ADD COLUMN IF NOT EXISTS "Vector" vector(384)
            GENERATED ALWAYS AS ("Embedding"::vector(384)) STORED
            """);
    }
}
