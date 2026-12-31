using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using DocuMind.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace DocuMind.Api.Services;

// Sandbox only. Browser state cannot grant paid access.
public static class Billing
{
    public static bool Ready(IConfiguration c)=>new[]{"KEY","TOKEN","PRO","PREMIUM","SECRET"}.All(n=>!string.IsNullOrWhiteSpace(c["PADDLE_"+n]))&&c["PADDLE_TOKEN"]!.StartsWith("test_")&&c["PADDLE_PRO"]!=c["PADDLE_PREMIUM"];
    public static void Map(RouteGroupBuilder g,RouteGroupBuilder api){
        g.MapPost("/checkout",async (Workspace s,ActionData a,IConfiguration cfg,IHttpClientFactory factory,CancellationToken ct)=>{
            if(!Ready(cfg)||s.Demo||!s.Me.EmailConfirmed)return Workspace.Fail("Sandbox requires a verified account and Paddle configuration.");
            if(a.Value is not ("Pro" or "Premium" or "Cancel"))return Workspace.Fail("Invalid plan");
            var cancel=a.Value=="Cancel";
            if(cancel!=(s.Me.Subscription!=""))return Workspace.Fail("Check your current subscription.");
            var path=cancel?"subscriptions/"+s.Me.Subscription+"/cancel":"transactions";
            using var req=new HttpRequestMessage(HttpMethod.Post,"https://sandbox-api.paddle.com/"+path);
            req.Headers.Authorization=new AuthenticationHeaderValue("Bearer",cfg["PADDLE_KEY"]);
            req.Content=cancel?JsonContent.Create(new{effective_from="immediately"}):JsonContent.Create(new{
                items=new[]{new{price_id=cfg["PADDLE_"+a.Value.ToUpperInvariant()],quantity=1}},
                custom_data=new{account=s.U.ToString()}});
            using var res=await factory.CreateClient().SendAsync(req,ct);
            if(!res.IsSuccessStatusCode)return Workspace.Fail("Sandbox declined the request. Check prices and the configured payment link.",502);
            if(cancel)return Results.Ok(new{pending=true});
            using var doc=JsonDocument.Parse(await res.Content.ReadAsStringAsync(ct));
            return Results.Ok(new{transaction=doc.RootElement.GetProperty("data").GetProperty("id").GetString(),token=cfg["PADDLE_TOKEN"]});
        }).RequireRateLimiting("work");
        api.MapPost("/billing/hook",Hook);
    }
    static async Task<IResult> Hook(HttpRequest request,AppDb db,IConfiguration cfg,CancellationToken ct){
        if(!Ready(cfg))return Results.NotFound();
        var sig=request.Headers["Paddle-Signature"].ToString().Split(';');
        var stamp=sig.FirstOrDefault(x=>x.StartsWith("ts="))?[3..];
        var now=DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        if(!long.TryParse(stamp,out var ts)||ts<now-60||ts>now+60||request.ContentLength>500000)return Results.Unauthorized();
        using var reader=new StreamReader(request.Body);
        var raw=await reader.ReadToEndAsync(ct);
        var mac=HMACSHA256.HashData(Encoding.UTF8.GetBytes(cfg["PADDLE_SECRET"]!),Encoding.UTF8.GetBytes(stamp+":"+raw));
        if(!sig.Any(x=>x.StartsWith("h1=")&&x.Length==67&&x[3..].All(Uri.IsHexDigit)&&CryptographicOperations.FixedTimeEquals(mac,Convert.FromHexString(x[3..]))))return Results.Unauthorized();
        using var payload=JsonDocument.Parse(raw);
        var root=payload.RootElement;
        var kind=root.GetProperty("event_type").GetString()!;
        if(!kind.StartsWith("subscription."))return Results.Ok();
        var data=root.GetProperty("data");
        if(!data.TryGetProperty("custom_data",out var custom)||custom.ValueKind!=JsonValueKind.Object||!custom.TryGetProperty("account",out var acct)||!Guid.TryParse(acct.GetString(),out var id))return Results.Ok();
        var sub=data.GetProperty("id").GetString()!;
        var date=root.GetProperty("occurred_at").GetDateTimeOffset().UtcDateTime;
        var status=data.GetProperty("status").GetString();
        var price=data.GetProperty("items")[0].GetProperty("price").GetProperty("id").GetString();
        var plan=price==cfg["PADDLE_PREMIUM"]?"Premium":price==cfg["PADDLE_PRO"]?"Pro":null;
        if(plan==null)return Results.Ok();
        await using var tx=await db.Database.BeginTransactionAsync(ct);
        await db.Database.ExecuteSqlInterpolatedAsync($"SELECT 1 FROM \"Users\" WHERE \"Id\"={id} FOR UPDATE",ct);
        var user=await db.Users.FindAsync(id);
        if(user==null||user.EventAt>=date||(user.Subscription!=""&&user.Subscription!=sub))return Results.Ok();
        user.Subscription=status=="canceled"?"":sub;
        user.Plan=status is "active" or "trialing"?plan:"Free";
        user.EventAt=date;
        db.Records.Add(new Entry{OwnerId=id,Kind="billing",Name=kind,Body=user.Plan});
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
        return Results.Ok();
    }
}
