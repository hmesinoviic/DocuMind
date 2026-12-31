"""Run against Docker Compose; creates two isolated test users and synthetic files."""
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

BASE = os.getenv("DOCUMIND_API", "http://localhost:8080/api").rstrip("/")

def call(path, method="GET", token=None, data=None, content_type="application/json", expected=200):
    headers = {"Content-Type": content_type}
    if token: headers["Authorization"] = "Bearer " + token
    if isinstance(data, dict): data = json.dumps(data).encode()
    req = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=190) as response:
            status, body = response.status, response.read()
    except urllib.error.HTTPError as ex:
        status, body = ex.code, ex.read()
    assert status == expected, (path, status, body[:500])
    if body and "download" not in path: return json.loads(body)
    return body

def register():
    email = f"smoke-{uuid.uuid4().hex}@example.invalid"
    password = "Smoke-test-password-103!"
    result = call("/auth/register", "POST", data={"name":"Smoke Tester","email":email,"password":password})
    login = call("/auth/login", "POST", data={"email":email,"password":password})
    assert login["user"]["id"] == result["user"]["id"]
    return login["token"]

def upload(token, content):
    boundary = "documind-smoke-boundary"
    data = (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="smoke.txt"\r\nContent-Type: text/plain\r\n\r\n'
            + content + f"\r\n--{boundary}--\r\n").encode()
    return call("/documents", "POST", token, data, f"multipart/form-data; boundary={boundary}", 201)

def main():
    for attempt in range(60):
        try:
            if call("/health")["status"] == "ok": break
        except (AssertionError, OSError, ValueError): time.sleep(3)
    else: raise RuntimeError("Timed out waiting for service")
    call("/documents", expected=401)
    call("/auth/contact","POST",data={"value":"invalid","text":"too short"},expected=400)
    owner, outsider = register(), register()
    content = "Annual vacation allowance is 25 paid vacation days. Expense claims have a 30-day deadline."
    doc = upload(owner,content)
    docid = doc["id"]
    assert len(call("/documents",token=owner)) == 1
    assert call("/documents",token=outsider) == []
    call(f"/documents/{docid}",token=outsider,expected=404)
    call(f"/documents/{docid}/download",token=outsider,expected=404)
    call(f"/documents/{docid}","DELETE",outsider,expected=404)
    assert call(f"/documents/{docid}/download",token=owner).decode() == content
    q = urllib.parse.urlencode({"q":"vacation allowance","documentId":docid})
    assert call("/search?"+q,token=outsider) == []
    hits = call("/search?"+q,token=owner)
    assert hits and hits[0]["documentId"] == docid
    answer = call("/chat","POST",owner,{"question":"How many vacation days?","documentId":docid})
    assert answer["sources"] and "25" in answer["answer"]
    assert all(not source.get("text") for source in answer["sources"])
    history=call("/history",token=owner)
    assert len(history)==1 and all(not s.get("text") for s in history[0]["sources"])
    call("/chat","POST",outsider,{"question":"Summarize","documentId":docid,"tool":"summary","stream":True},expected=404)
    call("/chat","POST",owner,{"question":"Compare","documentId":docid,"secondId":docid,"tool":"compare"},expected=400)
    assert call("/history",token=outsider) == []
    call("/admin/overview",token=owner,expected=403)
    call("/manage",token=owner,expected=403)
    assert call("/workspace",token=owner)["used"]==1
    call("/action","POST",outsider,{"action":"favorite","id":docid},expected=404)
    def action(name, **fields):
        return call("/action","POST",owner,{"action":name,"id":docid,**fields})
    action("favorite")
    action("move",value="University/Lectures")
    assert call("/documents",token=owner)[0]["favorite"]
    action("trash")
    assert not call("/search?"+q,token=owner)
    action("restore")
    assert call("/search?"+q,token=owner)
    action("pin",value=answer["thread"],text="true")
    assert call("/history",token=owner)[0]["pinned"]
    call(f"/documents/{docid}","DELETE",owner,expected=204)
    assert call("/documents",token=owner) == []
    assert call("/history",token=owner) == []
    print("Full-stack smoke test passed: auth, upload, index, download, search, RAG, history, isolation and deletion.")

if __name__=="__main__": main()
