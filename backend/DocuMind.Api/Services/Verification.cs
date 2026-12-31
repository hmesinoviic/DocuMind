using System.Security.Cryptography;
using System.Net.Http.Headers;
using DocuMind.Api.Data;

namespace DocuMind.Api.Services;

// Single Render instance. A restart invalidates pending codes, never confirmed accounts.
public sealed class Verification(IHttpClientFactory clients, IConfiguration config)
{
    public bool Required => config.GetValue("VerifyEmail", true);
    public string? GoogleId => config["GOOGLE_CLIENT_ID"];
    private record Pending(User Snapshot, bool Existing, string Code, DateTime Sent, int Tries);
    private readonly Dictionary<string, Pending> codes = new();
    private readonly Queue<DateTime> sent = new();

    public async Task<IResult> Send(User user, bool existing, CancellationToken ct)
    {
        var key = config["RESEND_API_KEY"];
        var from = config["EMAIL_FROM"];
        if(string.IsNullOrWhiteSpace(key) || string.IsNullOrWhiteSpace(from))
            return Results.Json(new {error="Email verification is not configured. Please use the demo."},statusCode:503);
        var id = Guid.NewGuid().ToString("N");
        var code = RandomNumberGenerator.GetInt32(100000,1000000).ToString();
        lock(codes)
        {
            var now = DateTime.UtcNow;
            foreach(var k in codes.Where(p=>p.Value.Sent <= now.AddMinutes(-10)).Select(p=>p.Key).ToArray()) codes.Remove(k);
            while(sent.TryPeek(out var first) && first <= now.AddHours(-1)) sent.Dequeue();
            var prior = codes.Where(p=>p.Value.Snapshot.Email == user.Email).ToArray();
            if(sent.Count >= 40 || prior.Any(p=>p.Value.Sent > now.AddMinutes(-1)))
                return Results.Json(new {error="Too many email requests. Wait at least one minute and retry."},statusCode:429);
            foreach(var p in prior) codes.Remove(p.Key);
            codes[id] = new(user,existing,code,now,5);
            sent.Enqueue(now);
        }
        using var req = new HttpRequestMessage(HttpMethod.Post,"https://api.resend.com/emails");
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer",key);
        req.Headers.UserAgent.ParseAdd("DocuMind/2.0");
        req.Content = JsonContent.Create(new {from,to=new[]{user.Email},subject="Verify your DocuMind email",
            text=$"Your DocuMind verification code is {code}. It expires in 10 minutes. Never share it. If you did not request this, ignore this message."});
        try {
            using var response = await clients.CreateClient().SendAsync(req,ct);
            if(response.IsSuccessStatusCode) return Results.Ok(new {challenge=id,email=user.Email});
        } catch(HttpRequestException) {}
        lock(codes) codes.Remove(id);
        return Results.Json(new {error="Could not send the code. Check your email address or retry later."}, statusCode:503);
    }

    public (User User,bool Existing)? Take(string id,string code)
    {
        lock(codes)
        {
            if(!codes.TryGetValue(id,out var p) || p.Tries<=0 || p.Sent<=DateTime.UtcNow.AddMinutes(-10)) return null;
            if(p.Code!=code){codes[id]=p with {Tries=p.Tries-1};return null;}
            codes.Remove(id);
            return (p.Snapshot,p.Existing);
        }
    }
}
