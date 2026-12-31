using DocuMind.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Identity;
using System.Net.Mail;
using System.Text.Json;
using System.Security.Claims;

namespace DocuMind.Api.Services;

public record Policy(bool Registration=true,bool Demo=true,bool Maintenance=false,bool AI=true,bool Sharing=true,
    string Announcement="",string Model="",int MaxTokens=1400,int Free=5,int Pro=50,int Premium=150,
    decimal PerMillion=0,string Fallback="",string Provider="primary",int DemoHours=72,int MaxUpload=50,string Extensions="pdf,docx,xlsx,pptx,jpg,jpeg,png,txt,md");
public record Tier(int Docs,int Mb,int Queries);
public record ActionData(string Action="",Guid Id=default,string Value="",string Text="",string Password="",string Code="",string Challenge="",int Days=7,Guid Target=default);
public class SessionGate(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext c,AppDb db,Workspace s,IConfiguration cfg)
    {
        if(!c.Request.Path.StartsWithSegments("/api") || c.Request.Path=="/api/health" || c.Request.Path=="/api/billing/hook"){await next(c);return;}
        var policy=await db.Records.AsNoTracking().Where(x=>x.Kind=="policy").Select(x=>x.Body).FirstOrDefaultAsync();
        if(policy!=null)s.Settings=JsonSerializer.Deserialize<Policy>(policy)??new();
        var path=c.Request.Path.Value!.TrimEnd('/').ToLowerInvariant();
        if(c.User.Identity?.IsAuthenticated==true){
            var u=await db.Users.FindAsync(AuthOwner.Get(c.User));
            if(u==null || u.Suspended || !Guid.TryParse(c.User.FindFirstValue("sid"),out var sid) ||
              !await db.Records.AnyAsync(x=>x.Kind=="session" && x.Id==sid && x.OwnerId==u.Id && x.Expires>DateTime.UtcNow)){
                c.Response.StatusCode=401; await c.Response.WriteAsJsonAsync(new {error="Session ended. Please sign in again."});return;
            }
            s.Me=u;s.Session=sid;
            s.Admin=u.Role=="Admin" || (u.EmailConfirmed && Guid.TryParse(cfg["ADMIN_USER_ID"],out var id)&&id==u.Id);
            if(c.User.IsInRole("Admin") && !s.Admin) throw new AiException("Sign in again.",401);
        }
        if(s.Settings.Maintenance && !s.Admin && !path.StartsWith("/api/auth/"))throw new AiException("Maintenance in progress.",503);
        if((path=="/api/auth/register" && !s.Settings.Registration) || (path=="/api/auth/demo"&&!s.Settings.Demo))
            throw new AiException("This sign-in option is paused.",403);
        await next(c);
    }
}
public sealed class Workspace(AppDb db,PasswordHasher<User> hasher,Verification verification,IConfiguration cfg)
{
    public User Me {get;set;}=null!;
    public Guid Session;
    public bool Admin;
    public Policy Settings=new();
    public Guid U=>Me.Id;
    public bool Demo=>Me.Email.EndsWith("@example.invalid");
    public static string Today=>DateTime.UtcNow.ToString("yyyy-MM-dd");
    public Tier Limits=>PlanLimits with {Mb=Math.Min(PlanLimits.Mb,Settings.MaxUpload)};
    Tier PlanLimits=>Me.Plan switch {"Pro"=>new(100,25,Settings.Pro),"Premium"=>new(500,50,Settings.Premium),_=>new(5,4,Settings.Free)};
    public Entry Record(string kind,string name,string body="",Guid target=default,Guid? owner=null){
        var r=new Entry{Kind=kind,Name=name,Body=body,OwnerId=owner??U,Target=target};db.Records.Add(r);return r;
    }
    public static IResult Fail(string error,int status=400)=>Results.Json(new{error},statusCode:status);
    public static string Short(string? value,int max=120)=> (value??"").Trim() is var v && v.Length>max ? v[..max] : v;
    public async Task<bool> Reserve(string tool){
        var day=Today;var limit=Limits.Queries;
        var rows=await db.Users.Where(x=>x.Id==U && (x.Day!=day || x.Used<limit))
          .ExecuteUpdateAsync(s=>s.SetProperty(x=>x.Used,x=>x.Day==day?x.Used+1:1).SetProperty(x=>x.Day,day));
        if(rows==0)return false;
        var used=await db.Users.AsNoTracking().Where(x=>x.Id==U).Select(x=>x.Used).SingleAsync();
        if(used==limit-1||used==limit)Record("notice","Daily usage",$"{used} of {limit} requests used. Resets at midnight UTC.");
        Record("usage",tool);await db.SaveChangesAsync();return true;
    }
    public static void Map(RouteGroupBuilder g,RouteGroupBuilder auth){
        g.MapGet("/workspace",(Workspace s)=>s.State());
        g.MapPost("/action",(Workspace s,ActionData a)=>s.Change(a)).RequireRateLimiting("work");
        g.MapGet("/manage",(Workspace s)=>s.Management()).RequireAuthorization("Admin");
        g.MapPost("/manage",(Workspace s,ActionData a)=>s.Manage(a)).RequireAuthorization("Admin").RequireRateLimiting("work");
        g.MapPost("/policy",(Workspace s,Policy p)=>s.SetPolicy(p)).RequireAuthorization("Admin");
        g.MapGet("/read/{id:guid}",(Workspace s,Guid id)=>s.Read(id));
        g.MapGet("/export",(Workspace s)=>s.Export());
        auth.MapPost("/contact", (Workspace s, ActionData a) => s.Contact(a))
            .RequireRateLimiting("contact").WithMetadata(new Microsoft.AspNetCore.Mvc.RequestSizeLimitAttribute(16384));
        auth.MapPost("/shared",(Workspace s,ActionData a)=>s.Shared(a));
        auth.MapPost("/recover",(Workspace s,ActionData a,CancellationToken ct)=>s.Recover(a,ct));
    }
    async Task<IResult> Contact(ActionData a)
    {
        var address = (a.Value ?? "").Trim();
        var message = (a.Text ?? "").Trim();
        if (!string.IsNullOrEmpty(a.Password) || message.Length is < 10 or > 2000 ||
            address.Length > 254 || address.Any(char.IsControl) ||
            !MailAddress.TryCreate(address, out var parsed) || parsed.Address != address)
            return Fail("Enter a valid address and a message of 10 to 2000 characters.");
        Guid.TryParse(cfg["ADMIN_USER_ID"], out var owner);
        var dest = await db.Users.AsNoTracking()
            .Where(u => !u.Suspended && u.EmailConfirmed && (u.Id == owner || u.Role == "Admin"))
            .OrderByDescending(u => u.Id == owner).Select(u => u.Id).FirstOrDefaultAsync();
        if (dest == Guid.Empty) return Fail("Contact is not configured.", 503);
        var cutoff = DateTime.UtcNow.AddMinutes(-2);
        if (await db.Records.AnyAsync(r => r.Kind == "contact" && r.Name == address && r.Created > cutoff))
            return Fail("Please wait two minutes before sending another message.", 429);
        Record("contact", address, message, owner: dest).Expires = DateTime.UtcNow.AddDays(30);
        await db.SaveChangesAsync();
        return Results.Ok(new { received = true });
    }
    async Task<IResult> Recover(ActionData a,CancellationToken ct){
        if(a.Action=="request"){
            var email=a.Value.Trim().ToLowerInvariant();
            var u=await db.Users.SingleOrDefaultAsync(x=>x.Email==email);
            if(u==null || u.Suspended || email.EndsWith("@example.invalid"))return Results.Ok(new{challenge=Guid.NewGuid().ToString("N")});
            return await verification.Send(u,true,ct,"reset");
        }
        if(a.Password.Length is <10 or >128)return Fail("Choose 10–128 characters.");
        var pending=verification.Take(a.Challenge,a.Code,"reset");
        if(pending==null)return Fail("Invalid or expired code.");
        var account=await db.Users.FindAsync(pending.Value.User.Id);
        if(account==null || account.Suspended || account.Email!=pending.Value.User.Email || account.PasswordHash!=pending.Value.User.PasswordHash)return Fail("Request another code.");
        await using var tx=await db.Database.BeginTransactionAsync();
        account.PasswordHash=hasher.HashPassword(account,a.Password);account.EmailConfirmed=true;
        await db.Records.Where(x=>x.OwnerId==account.Id&&x.Kind=="session").ExecuteDeleteAsync();
        await db.SaveChangesAsync();await tx.CommitAsync();return Results.Ok(new{ok=true});
    }
    async Task<IResult> State(){
        var now=DateTime.UtcNow;
        var items=await db.Records.AsNoTracking().Where(x=>(x.OwnerId==U || (x.Kind=="invite"&&x.Target==U))&&
            x.Kind!="contact"&&x.Kind!="policy"&&x.Kind!="usage"&&x.Kind!="audit"&&x.Kind!="billing"&&(x.Expires==null||x.Expires>now))
            .OrderByDescending(x=>x.Created).Take(600).ToListAsync();
        var ids=items.Where(x=>Settings.Sharing && x.Kind=="invite" && x.Target==U).Select(x=>Guid.TryParse(x.Body,out var doc)?doc:Guid.Empty).ToArray();
        var shared=Settings.Sharing?await db.Documents.Where(x=>ids.Contains(x.Id)&&!x.Trashed).Select(x=>new{x.Id,x.Name,x.OwnerId}).ToListAsync():[];
        var comments=await db.Records.Where(x=>x.Kind=="comment"&&(ids.Contains(x.Target)||db.Documents.Any(d=>d.Id==x.Target&&d.OwnerId==U)))
          .OrderByDescending(x=>x.Created).Take(200).ToListAsync();
        return Results.Ok(new{Me.Id,Me.Name,Me.Email,Me.Avatar,Me.TwoStep,Me.Plan,Me.EmailConfirmed,admin=Admin,demo=Demo,
            session=Session,limits=Limits,used=Me.Day==Today?Me.Used:0,items,shared,comments,Settings.Announcement,Settings.Sharing,
            Settings.Extensions,Settings.MaxUpload,plans=new[]{Settings.Free,Settings.Pro,Settings.Premium},billing=Billing.Ready(cfg),subscribed=Me.Subscription!="",google=Me.GoogleSubject!=null});
    }
    async Task<IResult> Export(){
        var files=await db.Documents.AsNoTracking().Where(x=>x.OwnerId==U).Select(x=>new{x.Id,x.Name,x.Tags,x.Folder,x.Size,x.CreatedAt}).ToListAsync();
        var chats=await db.Conversations.Where(x=>x.OwnerId==U).Select(x=>new{x.Question,x.Answer,x.CreatedAt,x.Title,x.Rating}).ToListAsync();
        var data=await db.Records.Where(x=>x.OwnerId==U&&new[]{"deck","ticket","comment","folder","preferences","notice"}.Contains(x.Kind)).ToListAsync();
        return Results.Ok(new{Me.Email,Me.Name,Me.Plan,Me.CreatedAt,files,chats,data});
    }
    async Task<Entry?> Grant(Guid id)=>!Settings.Sharing?null:await db.Records.FirstOrDefaultAsync(x=>x.Kind=="invite"&&x.Target==U&&x.Body==id.ToString());
    async Task<IResult> Read(Guid id){
        var grant=await Grant(id);
        var file=await db.Documents.AsNoTracking().SingleOrDefaultAsync(x=>x.Id==id&&!x.Trashed);
        if(file==null|| (file.OwnerId!=U && file.OwnerId!=grant?.OwnerId))return Results.NotFound();
        var sections=await db.Chunks.Where(c=>c.DocumentId==id).OrderBy(c=>c.Index).Select(c=>new{c.Index,c.Page,c.Text}).ToListAsync();
        return Results.Ok(new{file.Name,sections});
    }
    async Task<IResult> Shared(ActionData a){
        if(!Settings.Sharing||Settings.Maintenance)return Results.NotFound();
        var r=await db.Records.SingleOrDefaultAsync(x=>x.Kind=="link"&&x.Id==a.Id&&x.Expires>DateTime.UtcNow);
        if(r==null || !await db.Users.AnyAsync(x=>x.Id==r.OwnerId&&!x.Suspended))return Results.NotFound();
        if(r.Secret!="" && (a.Password.Length>128 || hasher.VerifyHashedPassword(null!,r.Secret,a.Password)==PasswordVerificationResult.Failed))return Fail("Enter the link password.",403);
        if(r.Name=="chat"){
            var chat=await db.Conversations.Where(x=>x.Id==r.Target&&x.OwnerId==r.OwnerId).Select(x=>new{x.Question,x.Answer}).FirstOrDefaultAsync();
            return chat==null?Results.NotFound():Results.Ok(new{title=chat.Question,text=chat.Answer});
        }
        var d=await db.Documents.SingleOrDefaultAsync(x=>x.Id==r.Target&&x.OwnerId==r.OwnerId&&!x.Trashed);
        if(d==null)return Results.NotFound();
        var parts=await db.Chunks.Where(c=>c.DocumentId==d.Id).OrderBy(c=>c.Index).Select(c=>c.Text).ToListAsync();
        return Results.Ok(new{title=d.Name,text=string.Join("\n\n",parts)});
    }
    async Task<IResult> Change(ActionData a){
        var text=Short(a.Text,4000);var val=Short(a.Value,254);
        var mine=db.Records.Where(x=>x.OwnerId==U);
        var file=await db.Documents.SingleOrDefaultAsync(d=>d.OwnerId==U&&d.Id==a.Id);
        bool passwordOk()=>a.Password.Length<=128&&hasher.VerifyHashedPassword(Me,Me.PasswordHash,a.Password)!=PasswordVerificationResult.Failed;
        switch(a.Action){
            case "profile":
                if(val.Length is <2 or >100 || (a.Text.Length>150000 || a.Text!=""&&!a.Text.StartsWith("data:image/jpeg;base64,")))return Fail("Check your name or photo.");
                Me.Name=val;Me.Avatar=a.Text;break;
            case "password":
                if(!passwordOk()||text.Length is <10 or >128 || text!=a.Text)return Fail("Check your current and new password (10–128 characters).");
                Me.PasswordHash=hasher.HashPassword(Me,text);
                await mine.Where(x=>x.Kind=="session"&&x.Id!=Session).ExecuteDeleteAsync();break;
            case "email":
            case "twoStep":
            case "deleteAccount":
                if(Demo)return Fail("Use a registered account.");
                if(a.Action=="email" && (!passwordOk()||Me.GoogleSubject!=null||!MailAddress.TryCreate(val,out var addr)||addr.Address!=val||await db.Users.AnyAsync(x=>x.Email==val.ToLower())))return Fail("Check password and address. Linked Google emails are fixed.");
                var purpose=a.Action+":"+val;
                if(a.Challenge=="")return await verification.Send(Me,true,CancellationToken.None,purpose,a.Action=="email"?val:null);
                var p=verification.Take(a.Challenge,a.Code,purpose);
                if(p==null||p.Value.User.Id!=U||p.Value.User.Email!=Me.Email||p.Value.User.PasswordHash!=Me.PasswordHash)return Fail("Invalid or expired code.");
                if(a.Action=="deleteAccount"){
                    if(Admin||Me.Subscription!="")return Fail("Remove admin access or cancel your subscription first.");
                    await db.Records.Where(x=>x.Kind=="invite"&&x.Target==U).ExecuteDeleteAsync();
                    db.Users.Remove(Me);
                }else if(a.Action=="twoStep") Me.TwoStep=!Me.TwoStep;
                else {Me.Email=val.ToLowerInvariant();Me.EmailConfirmed=true;}
                await mine.Where(x=>x.Kind=="session"&&x.Id!=Session).ExecuteDeleteAsync();break;
            case "logoutAll":await mine.Where(x=>x.Kind=="session").ExecuteDeleteAsync();break;
            case "clearNotices":await mine.Where(x=>x.Kind=="notice").ExecuteDeleteAsync();break;
            case "remove":
                await mine.Where(x=>x.Id==a.Id && new[]{"deck","folder","link","invite","session","notice","ticket","comment"}.Contains(x.Kind)).ExecuteDeleteAsync();break;
            case "folder":
                if(val==""||val.Length>120)return Fail("Enter a folder name.");
                if(!await mine.AnyAsync(x=>x.Kind=="folder"&&x.Name==val))Record("folder",val);break;
            case "ticket":
                if(text=="")return Fail("Explain your request.");
                Record("ticket",Short(val),text);break;
            case "deck":
                if(file==null||a.Text.Length>45000)return Fail("Check the file and deck size.");
                var deck=await mine.FirstOrDefaultAsync(x=>x.Kind=="deck"&&x.Id==a.Target);
                if(deck==null)deck=Record("deck",Short(val),"",a.Id);
                deck.Body=a.Text;await db.SaveChangesAsync();return Results.Ok(new{deckId=deck.Id});
            case "preferences":
                var prefs=await mine.FirstOrDefaultAsync(x=>x.Kind=="preferences")??Record("preferences","");
                prefs.Body=text;break;
            case "comment":
                var grant=await Grant(a.Id);
                if(file==null && (grant==null||!grant.Name.StartsWith("Editor")||!await db.Documents.AnyAsync(d=>d.Id==a.Id&&!d.Trashed)))return Fail("No edit permission.",403);
                if(text=="")return Fail("Empty comment.");
                Record("comment",Me.Name,text,a.Id);
                if(grant!=null)Record("notice","New comment",Me.Name,a.Id,grant.OwnerId);break;
            case "invite":
                if(!Settings.Sharing||file==null||file.Trashed||Demo)return Fail("Sharing unavailable.");
                var member=await db.Users.FirstOrDefaultAsync(x=>x.Email==val.ToLower()&&x.EmailConfirmed&&!x.Suspended);
                if(member==null||member.Id==U)return Fail("Choose a verified DocuMind member.");
                var invitation=await mine.FirstOrDefaultAsync(x=>x.Kind=="invite"&&x.Target==member.Id&&x.Body==a.Id.ToString())??Record("invite","",a.Id.ToString(),member.Id);
                invitation.Name=(text=="Editor"?"Editor":"Viewer")+" · "+member.Email;
                Record("notice","Shared document",Me.Name+" shared "+file.Name,file.Id,member.Id);break;
            case "link":
                if(!Settings.Sharing||Demo||a.Days is <1 or >30 ||a.Password.Length>128)return Fail("Use a registered account and 1–30 days.");
                if(val=="chat"? !await db.Conversations.AnyAsync(c=>c.Id==a.Id&&c.OwnerId==U):file==null||file.Trashed)return Results.NotFound();
                var link=Record("link",val=="chat"?"chat":"document",Short(file?.Name??"Shared answer"),a.Id);
                link.Expires=DateTime.UtcNow.AddDays(a.Days);
                if(a.Password!="")link.Secret=hasher.HashPassword(Me,a.Password);
                await db.SaveChangesAsync();return Results.Ok(new{link=link.Id});
            case "rate":
                await db.Conversations.Where(c=>c.Id==a.Id&&c.OwnerId==U).ExecuteUpdateAsync(s=>s.SetProperty(c=>c.Rating,Math.Clamp(a.Days,-1,1)));break;
            case "renameChat": case "pin": case "deleteChat":
                var thread=db.Conversations.Where(c=>c.OwnerId==U&&c.Thread==val);
                if(a.Action=="deleteChat")await thread.ExecuteDeleteAsync();
                else if(a.Action=="pin")await thread.ExecuteUpdateAsync(s=>s.SetProperty(c=>c.Pinned,text=="true"));
                else await thread.ExecuteUpdateAsync(s=>s.SetProperty(c=>c.Title,Short(text,80)));break;
            default:
                if(file==null)return Results.NotFound();
                if(a.Action=="rename" && val!="" && Path.GetExtension(val).Equals(Path.GetExtension(file.Name),StringComparison.OrdinalIgnoreCase)&&!val.Any(char.IsControl)&&!val.Contains('/')&&!val.Contains('\\'))file.Name=val;
                else if(a.Action=="favorite")file.Favorite=!file.Favorite;
                else if(a.Action=="tags")file.Tags=val;
                else if(a.Action=="move")file.Folder=Short(val);
                else if(a.Action=="trash"||a.Action=="restore"){
                    file.Trashed=a.Action=="trash";
                    if(file.Trashed)await mine.Where(r=>(r.Kind=="link"&&r.Target==a.Id)||(r.Kind=="invite"&&r.Body==a.Id.ToString())).ExecuteDeleteAsync();
                }else return Fail("Check the filename and extension.");
                break;
        }
        await db.SaveChangesAsync();return Results.Ok(new{ok=true});
    }
    bool Root=>Guid.TryParse(cfg["ADMIN_USER_ID"],out var root)&&root==U;
    async Task<IResult> Management(){
        if(!Admin)return Results.Forbid();
        var users=await db.Users.AsNoTracking().OrderByDescending(u=>u.CreatedAt).Select(u=>new{u.Id,u.Name,u.Email,u.Plan,u.CreatedAt,u.LastLogin,u.EmailConfirmed,u.Role,u.Suspended,
            used=u.Day==Today?u.Used:0,documents=db.Documents.Count(x=>x.OwnerId==u.Id),bytes=db.Documents.Where(x=>x.OwnerId==u.Id).Sum(x=>x.Size),tokens=db.Conversations.Where(x=>x.OwnerId==u.Id).Sum(x=>(long)x.Tokens)}).ToListAsync();
        var since=DateTime.UtcNow.AddDays(-30);
        var usage=await db.Conversations.Where(c=>c.CreatedAt>=since).Select(c=>new{c.OwnerId,c.Duration,c.CreatedAt,c.Mode,c.Tool,c.Tokens,c.Rating}).ToListAsync();
        var events=await db.Records.Where(x=>new[]{"ticket","reply","audit","billing","error"}.Contains(x.Kind)).OrderByDescending(x=>x.Created).Take(250).ToListAsync();
        var storage=await db.Documents.GroupBy(x=>x.ContentType).Select(g=>new{type=g.Key,bytes=g.Sum(d=>d.Size),files=g.Count()}).ToListAsync();
        var contacts = await db.Records.AsNoTracking().Where(x => x.Kind == "contact" && x.Expires > DateTime.UtcNow)
            .OrderByDescending(x => x.Created).Take(100).ToListAsync();
        return Results.Ok(new{users,usage,events,contacts,storage,settings=Settings,root=Root});
    }
    async Task<IResult> SetPolicy(Policy p){
        if(!Admin)return Results.Forbid();
        if(p.MaxUpload is <1 or >50 || string.IsNullOrWhiteSpace(p.Extensions)||p.Extensions.Length>100 ||
          p.Extensions.Split(',',StringSplitOptions.TrimEntries).Any(x=>!new[]{"pdf","docx","xlsx","pptx","jpg","jpeg","png","txt","md"}.Contains(x)) ||
          p.Announcement.Length>400 || p.Model.Length>100 || p.Fallback.Length>100 ||p.Provider is not ("primary" or "secondary")||
           p.MaxTokens is <128 or >4000 ||p.DemoHours is <8 or >720||p.PerMillion<0||new[]{p.Free,p.Pro,p.Premium}.Any(v=>v<1||v>5000))return Fail("Invalid settings.");
        if(p.Provider=="secondary"&&cfg["SECONDARY_ENABLED"]!="true")return Fail("Configure a secondary AI provider first.");
        var policy=await db.Records.SingleOrDefaultAsync(x=>x.Kind=="policy")??Record("policy","Settings");
        policy.Body=JsonSerializer.Serialize(p);Record("audit","Updated platform settings");
        await db.SaveChangesAsync();return Results.Ok(new{ok=true});
    }
    async Task<IResult> Manage(ActionData a){
        if(!Admin)return Results.Forbid();
        var val=Short(a.Value,3000);
        if(a.Action=="resolveContact"){
            var contact = await db.Records.SingleOrDefaultAsync(x => x.Id == a.Id && x.Kind == "contact");
            if (contact == null) return Results.NotFound();
            db.Records.Remove(contact);
        }else if(a.Action=="reply"||a.Action=="close"){
            var ticket=await db.Records.FirstOrDefaultAsync(x=>x.Kind=="ticket"&&x.Id==a.Id);
            if(ticket==null)return Results.NotFound();
            if(a.Action=="close")ticket.Name="Closed";
            else {Record("reply","Support",val,ticket.Id,ticket.OwnerId);Record("notice","Support reply",val,ticket.Id,ticket.OwnerId);}
        }else{
            var u=await db.Users.FindAsync(a.Id);
            if(u==null)return Results.NotFound();
            if(u.Id==U|| (Guid.TryParse(cfg["ADMIN_USER_ID"],out var root)&&root==u.Id)|| (u.Role=="Admin"&&!Root))return Fail("Protected account.",403);
            switch(a.Action){
                case "role":if(!Root||!u.EmailConfirmed)return Results.Forbid();u.Role=val=="Admin"?"Admin":"Member";break;
                case "suspend":u.Suspended=!u.Suspended;break;
                case "plan":if(val is not ("Free" or "Pro" or "Premium")||u.Subscription!="")return Fail("Check subscription.");u.Plan=val;Record("notice","Plan changed",val,default,u.Id);break;
                case "reset":u.Used=0;break;
                case "delete":if(!Root||val!=u.Email||u.Subscription!="")return Fail("Protected account or wrong email.");db.Users.Remove(u);break;
                case "verify":
                    if(u.EmailConfirmed||u.Email.EndsWith("@example.invalid"))return Fail("Not applicable.");
                    Record("audit","Verification invitation",target:u.Id);await db.SaveChangesAsync();
                    return await verification.Invite(u.Email);
                default:return Fail("Unknown operation.");
            }
            if(a.Action is "role" or "suspend")await db.Records.Where(x=>x.Kind=="session"&&x.OwnerId==u.Id).ExecuteDeleteAsync();
        }
        Record("audit",a.Action,target:a.Id);
        await db.SaveChangesAsync();return Results.Ok(new{ok=true});
    }
}
public class Cleanup(IServiceScopeFactory scopes,ILogger<Cleanup> log):BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct){
        while(!ct.IsCancellationRequested){
            await Task.Delay(TimeSpan.FromMinutes(5),ct);
            try{
                using var scope=scopes.CreateScope();
                var db=scope.ServiceProvider.GetRequiredService<AppDb>();
                var policy=await db.Records.Where(x=>x.Kind=="policy").Select(x=>x.Body).FirstOrDefaultAsync(ct);
                var hours=policy==null?72:JsonSerializer.Deserialize<Policy>(policy)!.DemoHours;
                var cutoff=DateTime.UtcNow.AddHours(-hours);
                await db.Users.Where(x=>x.Email.Length==53&&x.Email.StartsWith("demo-")&&x.Email.EndsWith("@example.invalid")&&!x.EmailConfirmed&&x.CreatedAt<cutoff&&x.Role=="Member"&&x.Subscription=="").ExecuteDeleteAsync(ct);
                var expiry=DateTime.UtcNow.AddDays(-30);
                await db.Records.Where(x=>x.Expires<DateTime.UtcNow||((x.Kind=="usage"||x.Kind=="notice"||x.Kind=="error")&&x.Created<expiry)).ExecuteDeleteAsync(ct);
            }catch(Exception ex) when(!ct.IsCancellationRequested){log.LogWarning(ex,"Cleanup deferred");}
        }
    }
}
