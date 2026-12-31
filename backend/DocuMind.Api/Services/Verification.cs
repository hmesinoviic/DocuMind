using System.Security.Cryptography;
using System.Net.Http.Headers;
using DocuMind.Api.Data;

namespace DocuMind.Api.Services;

// Single Render instance. A restart invalidates pending codes, never confirmed accounts.
public sealed class Verification(IHttpClientFactory clients, IConfiguration config)
{
    static string Template(string heading, string body, string code = "")
    {
        var token = code == "" ? "" : $"<p style='letter-spacing:7px;font-size:32px;font-weight:bold;background:#f0ecff;padding:20px;color:#4935c7'>{code}</p>";
        return $"<div style='background:#f5f5fc;padding:25px;font:16px/1.6 Arial;color:#21243c'><div style='max-width:520px;padding:30px;margin:auto;background:white;border-radius:18px'><strong style='font-size:23px;color:#5942dd'>documind.</strong><h2>{heading}</h2><p>{body}</p>{token}<hr style='border:1px solid #efeff8'><small>If you didn't request this, ignore this message. Never share your code.</small></div></div>";
    }
    public async Task<IResult> Invite(string email){
        if(string.IsNullOrWhiteSpace(config["RESEND_API_KEY"]))return Workspace.Fail("Email is not configured.");
        using var req=new HttpRequestMessage(HttpMethod.Post,"https://api.resend.com/emails");
        req.Headers.Authorization=new AuthenticationHeaderValue("Bearer",config["RESEND_API_KEY"]);
        req.Content=JsonContent.Create(new{from=config["EMAIL_FROM"],to=new[]{email},subject="DocuMind invitation",html=Template("Your workspace is ready","Sign in at <a href='https://documind.hmesinovic.dev/login'>DocuMind</a> to verify your account or view shared documents."),text="Sign in to verify your account or check shared documents at https://documind.hmesinovic.dev/"});
        using var res=await clients.CreateClient().SendAsync(req);
        return res.IsSuccessStatusCode?Results.Ok(new{sent=true}):Workspace.Fail("Unable to send invitation.");
    }
    public bool Required => config.GetValue("VerifyEmail", true);
    public string? GoogleId => config["GOOGLE_CLIENT_ID"];
    private record Pending(User Snapshot, bool Existing, string Code, DateTime Sent, int Tries,string Purpose);
    private readonly Dictionary<string, Pending> codes = new();
    private readonly Queue<DateTime> sent = new();

    public async Task<IResult> Send(User user, bool existing, CancellationToken ct,string purpose="login",string? recipient=null)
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
            codes[id] = new(user,existing,code,now,5,purpose);
            sent.Enqueue(now);
        }
        using var req = new HttpRequestMessage(HttpMethod.Post,"https://api.resend.com/emails");
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer",key);
        req.Headers.UserAgent.ParseAdd("DocuMind/4.1");
        var heading = purpose.Split(':')[0] switch
        {
            "reset" => "Reset your DocuMind password",
            "email" => "Confirm your new email address",
            "twoStep" => "Confirm your sign-in settings",
            "deleteAccount" => "Confirm permanent account deletion",
            _ => existing ? "Confirm your DocuMind sign-in" : "Verify your DocuMind email"
        };
        var instructions = "Use this code in DocuMind within ten minutes.";
        req.Content = JsonContent.Create(new {from,to=new[]{recipient??user.Email},subject=heading,
            html=Template(heading,instructions,code),
            text=$"{heading}. Your DocuMind verification code is {code}. {instructions} Never share it. If you did not request this, ignore this message."});
        try {
            using var response = await clients.CreateClient().SendAsync(req,ct);
            if(response.IsSuccessStatusCode) return Results.Ok(new {challenge=id,email=user.Email});
        } catch(HttpRequestException) {}
        lock(codes) codes.Remove(id);
        return Results.Json(new {error="Could not send the code. Check your email address or retry later."}, statusCode:503);
    }

    public (User User,bool Existing)? Take(string id,string code,string purpose="login")
    {
        lock(codes)
        {
            if(!codes.TryGetValue(id,out var p) || p.Purpose!=purpose || p.Tries<=0 || p.Sent<=DateTime.UtcNow.AddMinutes(-10)) return null;
            if(p.Code!=code){codes[id]=p with {Tries=p.Tries-1};return null;}
            codes.Remove(id);
            return (p.Snapshot,p.Existing);
        }
    }
}
