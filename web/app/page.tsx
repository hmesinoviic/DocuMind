"use client";
import {useState,useEffect,useRef,useCallback} from "react";
import type {FormEvent,DragEvent,ChangeEvent} from "react";

type User={id:string;name:string;email:string;role:string};
type Doc={id:string;name:string;contentType:string;size:number;language?:string;pageCount:number|null;chunkCount:number;embeddingVersion:string;createdAt:string};
type Hit={documentId:string;document:string;page:number|null;chunkIndex:number;text:string;score:number};
type Answer={id:string;question:string;answer:string;mode:string;sources:Hit[];createdAt:string};
type Session={token:string;user:User};
type Health={status:string;mode:string;embedding:string};
type View="Overview"|"Documents"|"Ask AI"|"Search"|"History";
const sampleText=`NORTHSTAR STUDIO — EMPLOYEE HANDBOOK
Version 1.2 — Sample document (fictional)
Annual leave
Full-time employees receive 25 paid vacation days per year. Vacation requests must be submitted at least 14 calendar days before the first day of leave.
Remote work
Employees may work remotely up to three days per week with manager approval. Core collaboration hours are 10:00 to 15:00 Central European Time.
Expense reimbursement
Business expenses must be submitted within 30 days with an itemized receipt. The daily meal allowance is EUR 35.
Information security
Use multi-factor authentication for company accounts. Report suspected security incidents to the IT team immediately. Confidential client files must be stored only in approved company systems.
Professional development
Each employee has an annual learning budget of EUR 600 for relevant books, courses and certification fees.`;
function formatSize(n:number){return n<1024?n+" B":n<1048576?(n/1024).toFixed(1)+" KB":(n/1048576).toFixed(1)+" MB"}
function formatDate(s:string){return new Date(s).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"})}
function kind(name:string){return name.split(".").pop()?.toUpperCase()||"FILE"}
const NAV:{name:View;icon:string}[]=[{name:"Overview",icon:"◫"},{name:"Documents",icon:"▤"},{name:"Ask AI",icon:"✧"},{name:"Search",icon:"⌕"},{name:"History",icon:"◷"}];
async function request<T>(path:string,token?:string,options:RequestInit={}):Promise<T>{
  const headers=new Headers(options.headers);if(token)headers.set("Authorization","Bearer "+token);
  if(options.body && !(options.body instanceof FormData))headers.set("Content-Type","application/json");
  const r=await fetch("/api/"+path,{...options,headers});
  if(!r.ok){
    let message=r.status===401?"Your session expired. Please sign in again.":r.status===429?"Too many requests. Please try again in a minute.":"Something went wrong.";
    try {const data=await r.json();message=data.error||data.detail||message;}catch{}
    throw new Error(typeof message==="string"?message:"Invalid request.");
  }
  return (r.status===204?undefined:await r.json()) as T;
}
function DocIcon({name}:{name:string}){const ext=kind(name);return <span className={"file-icon "+ext.toLowerCase()}>{ext}</span>}
function Brand(){return <div className="brand"><span className="brand-symbol"><i/><i/><i/></span><span>documind<span className="brand-dot">.</span></span></div>}

type Identity={initialize:(o:{client_id:string,callback:(r:{credential:string})=>void})=>void;
  renderButton:(el:HTMLElement,opts:Record<string,string|number>)=>void};
function GoogleButton({id,submit}:{id:string,submit:(token:string)=>void}){
  const ref=useRef<HTMLDivElement>(null);
  const callback=useRef(submit);
  useEffect(()=>{callback.current=submit},[submit]);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    if(!id)return;
    const show=()=>{
      const api=(window as Window & {google?:{accounts:{id:Identity}}}).google?.accounts.id;
      if(!api||!ref.current)return;
      api.initialize({client_id:id,callback:r=>{if(ref.current)callback.current(r.credential)}});
      ref.current.replaceChildren();
      api.renderButton(ref.current,{theme:"outline",size:"large",text:"continue_with",width:Math.min(398,ref.current.clientWidth)});
    };
    const script=document.querySelector<HTMLScriptElement>("#google-login")||document.createElement("script");
    const fail=()=>setFailed(true);
    script.addEventListener("load",show);script.addEventListener("error",fail);
    if(!script.id){script.id="google-login";script.src="https://accounts.google.com/gsi/client";script.async=true;document.head.appendChild(script)}
    else show();
    return ()=>{script.removeEventListener("load",show);script.removeEventListener("error",fail)};
  },[id]);
  return id?<div className="google-login" ref={ref}>{failed?"Google sign-in is unavailable.":null}</div>:null;
}

export default function Home(){
  const [session,setSession]=useState<Session|null>(null);
  const [authMode,setAuthMode]=useState<"login"|"register">("login"),[email,setEmail]=useState(""),[name,setName]=useState(""),[password,setPassword]=useState("");
  const [view,setView]=useState<View>("Overview"),[docs,setDocs]=useState<Doc[]>([]),[history,setHistory]=useState<Answer[]>([]);
  const [health,setHealth]=useState<Health|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(""),[notice,setNotice]=useState("");
  const [question,setQuestion]=useState(""),[query,setQuery]=useState(""),[scope,setScope]=useState(""),[answer,setAnswer]=useState<Answer|null>(null),[hits,setHits]=useState<Hit[]|null>(null);
  const [filter,setFilter]=useState(""),[drag,setDrag]=useState(false),[mobile,setMobile]=useState(false);
  const fileInput=useRef<HTMLInputElement>(null);
  useEffect(()=>{try {const s=sessionStorage.getItem("documind-session");if(s)setSession(JSON.parse(s));}catch{}},[]);
  const token=session?.token;
  const refresh=useCallback(async(t:string)=>{
    const [documents,conversations]=await Promise.all([request<Doc[]>("documents",t),request<Answer[]>("history",t)]);
    setDocs(documents);setHistory(conversations);
    try{setHealth(await request<Health>("health"))}catch{setHealth(null)}
  },[]);
  useEffect(()=>{if(token)refresh(token).catch(e=>setError(e.message));},[token,refresh]);
  useEffect(()=>{if(notice){const id=setTimeout(()=>setNotice(""),4500);return()=>clearTimeout(id)}},[notice]);
  function selectView(v:View){setView(v);setMobile(false);setError("");}
  function signout(){sessionStorage.removeItem("documind-session");setSession(null);setAutoSummary(false);setStats(null);setSecond("");setDocs([]);setHistory([]);setAnswer(null);setHits(null);setScope("");setQuestion("");setQuery("");setFilter("");setError("");setNotice("");setView("Overview")}
  const [googleId,setGoogleId]=useState("");
  const [challenge,setChallenge]=useState("");
  const [credential,setCredential]=useState("");
  const [link,setLink]=useState(false);
  const [code,setCode]=useState("");
  const [cooldown,setCooldown]=useState(0);
  const [dark,setDark]=useState(false);
  const [autoSummary,setAutoSummary]=useState(false);
  const [second,setSecond]=useState("");
  const [stats,setStats]=useState<Record<string,number>|null>(null);
  useEffect(()=>{setDark(localStorage.getItem("dmTheme")==="dark")},[]);
  useEffect(()=>{document.documentElement.classList.toggle("dark",dark)},[dark]);
  useEffect(()=>{
    if(!token)request<{googleId?:string}>("auth/options").then(x=>setGoogleId(x.googleId||"")).catch(()=>{});
    else if(session?.user.role==="Admin")request<Record<string,number>>("admin/overview",token).then(setStats).catch(()=>setStats(null));
  },[token,session?.user.role]);
  useEffect(()=>{
    if(!cooldown)return;
    const id=setTimeout(()=>setCooldown(cooldown-1),1000);
    return ()=>clearTimeout(id);
  },[cooldown]);
  function resetAuth(){
    setCredential("");setLink(false);setEmail("");setPassword("");setChallenge("");setCode("");setError("");
  }
  async function authenticate(e?:FormEvent,demo=false,googleToken="",resend=false){
    e?.preventDefault();if(busy)return;
    setBusy("auth");setError("");
    try{
      const verify=challenge&&!resend;
      const path=demo?"demo":verify?"verify":googleToken||credential?"google":authMode;
      const data=verify?{challenge,code}:path==="google"?{credential:googleToken||credential,password:link?password:undefined}:{email,name,password};
      const result=await request<Session|{challenge:string,email:string}|{linkRequired:true,email:string}>("auth/"+path,undefined,{method:"POST",body:demo?undefined:JSON.stringify(data)});
      if("linkRequired" in result){setCredential(googleToken||credential);setEmail(result.email);setPassword("");setLink(true);return}
      if("challenge" in result){setCredential(googleToken||credential);setEmail(result.email);setChallenge(result.challenge);setCode("");setCooldown(60);return}
      sessionStorage.setItem("documind-session",JSON.stringify(result));setSession(result);resetAuth();setView("Overview");
    }catch(e){setError((e as Error).message)}finally{setBusy("")}
  }
  const themeButton=<button type="button" className="theme-button" aria-label="Toggle dark mode" onClick={()=>{localStorage.setItem("dmTheme",dark?"light":"dark");setDark(!dark)}}>{dark?"☀":"☾"}</button>;
  async function upload(files:FileList|File[]){
    if(!token||busy)return;setBusy("upload");setError("");let added=0;let uploaded="";const filesCount=files.length;
    try{
      for(const file of Array.from(files)){
        if(file.size>10*1024*1024)throw new Error(file.name+" exceeds 10 MB.");
        const f=new FormData();f.append("file",file);
        uploaded=(await request<Doc>("documents",token,{method:"POST",body:f})).id;added++;
      }
      setNotice(added+" document"+(added===1?"":"s")+" indexed");setView("Documents");
    }catch(e){setError((e as Error).message)}finally{
      try{await refresh(token)}catch(e){setError((e as Error).message)}
      setBusy("");if(fileInput.current)fileInput.current.value="";
      if(autoSummary && uploaded && filesCount===1){
        setScope(uploaded);setSecond("");setView("Ask AI");
        await ask(undefined,"summary",uploaded);
      }
    }
  }
  async function remove(doc:Doc){
    if(!token||busy||!confirm("Delete "+doc.name+" and its associated answers?"))return;
    setBusy("delete");setError("");
    try{await request("documents/"+doc.id,token,{method:"DELETE"});if(scope===doc.id)setScope("");setAnswer(null);setHits(null);await refresh(token);setNotice("Document deleted");}
    catch(e){setError((e as Error).message)}finally{setBusy("")}
  }
  async function download(doc:Doc){
    if(!token)return;
    try{const r=await fetch("/api/documents/"+doc.id+"/download",{headers:{Authorization:"Bearer "+token}});if(!r.ok)throw new Error("Download failed.");
      const url=URL.createObjectURL(await r.blob());const a=document.createElement("a");a.href=url;a.download=doc.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(e){setError((e as Error).message)}
  }
  async function ask(e?:FormEvent,tool="ask",docId=scope){
    e?.preventDefault();if(!token||busy)return;
    const prompts:Record<string,string>={
      summary:"Summarize the selected passages in 3–5 short bullet points. Cite the sources.",
      compare:"Compare the two documents. Identify agreements, differences and missing information. Cite both documents by name and number.",
      quiz:"Write 5 numbered study questions about the selected material. Then provide the solutions and citations under a separate line titled ANSWERS."
    };
    const prompt=tool==="ask"?question.trim():prompts[tool];
    if(!prompt)return;
    setBusy("ask");setError("");setAnswer(null);
    try{
      const res=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
        body:JSON.stringify({question:prompt,documentId:docId||null,stream:true,tool,secondId:tool==="compare"?second:null})});
      if(!res.ok||!res.body)throw new Error((await res.json().catch(()=>({}))).error||"Unable to get an answer.");
      const reader=res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer="",message="",complete=false;
      while(true){
        const {done,value}=await reader.read();
        buffer+=value||"";
        const lines=buffer.split("\n");
        buffer=lines.pop()||"";
        if(done&&buffer)lines.push(buffer);
        for(const line of lines.filter(Boolean)){
          const item=JSON.parse(line);
          if(item.done||item.id){setAnswer(item.done||item);complete=true}
          else if(item.delta){message+=item.delta;setAnswer({id:"pending",question:prompt,answer:message,mode:item.mode,sources:[],createdAt:""})}
        }
        if(done)break;
      }
      if(!complete)throw new Error("Connection interrupted. Please retry.");
      if(tool==="ask")setQuestion("");
      await refresh(token);
    }catch(e){setError((e as Error).message)}finally{setBusy("")}
  }
  async function search(e:FormEvent){
    e.preventDefault();if(!token||!query.trim()||busy)return;setBusy("search");setError("");setHits(null);
    try{const params=new URLSearchParams({q:query.trim()});if(scope)params.set("documentId",scope);setHits(await request<Hit[]>("search?"+params,token))}
    catch(e){setError((e as Error).message)}finally{setBusy("")}
  }
  async function clearHistory(){
    if(!token||!confirm("Delete all chat history?"))return;setBusy("clear");
    try{await request("history",token,{method:"DELETE"});setHistory([]);setAnswer(null);setNotice("History cleared")}catch(e){setError((e as Error).message)}finally{setBusy("")}
  }
  const displayed=docs.filter(d=>d.name.toLowerCase().includes(filter.toLowerCase()));
  const totalSize=docs.reduce((s,d)=>s+d.size,0),chunks=docs.reduce((s,d)=>s+d.chunkCount,0);
  const stale=health?docs.filter(d=>d.embeddingVersion!==health.embedding).length:0;
  function sourceList(list:Hit[]){
    return <div className="sources">{list.map((s,i)=><article className="source" key={s.documentId+"-"+s.chunkIndex}><div className="source-heading"><span className="source-number">{i+1}</span><DocIcon name={s.document}/><div><strong>{s.document}</strong><small>{s.page?"Page "+s.page:"Section "+(s.chunkIndex+1)}</small></div></div><p>{s.text}</p></article>)}</div>
  }
  function answerBlock(a:Answer){
    const [body,key]=(a.mode==="extractive" && a.answer.length>230?a.answer.slice(0,225)+"…":a.answer).split(/\n\s*\*{0,2}ANSWERS\*{0,2}:?\s*\n/i);
    return <div className="answer-content" key={a.id}><div className="question-bubble">{a.question.startsWith("Summarize the selected passages in 3–5")?"Summarize this document":a.question.startsWith("Compare the two documents. Identify")?"Compare these documents":a.question.startsWith("Write 5 numbered study questions about")?"Create a study quiz":a.question}</div>
      <article className="answer"><div className="answer-head"><span className="spark">✦</span><strong>DocuMind</strong>
      <span className="mode">{a.mode==="generative"?"AI answer":a.mode==="interrupted"?"Interrupted":"Evidence excerpt"}</span></div>
      <div className="answer-text">{body}</div>
      {key&&<details><summary>Show quiz answers</summary><div className="answer-text">{key}</div></details>}</article>
      <div className="answer-tools">
        {a.sources.length>0&&<details><summary>Sources ({a.sources.length})</summary>
          {a.sources.map((s,i)=><p key={i}>[{i+1}] {s.document} · {s.page?"Page "+s.page:"Section "+(s.chunkIndex+1)}</p>)}
        </details>}
        {a.id!=="pending"&&<button className="text-btn" onClick={()=>window.print()}>Print / Save PDF</button>}
      </div></div>
  }
  function table(items:Doc[],compact=false){
    return <div className="table-wrap"><table><thead><tr><th>Document name</th><th>Size</th><th>Indexed</th><th>Status</th><th aria-label="Actions"></th></tr></thead><tbody>
      {items.map(d=><tr key={d.id}><td><div className="doc-cell"><DocIcon name={d.name}/><div><strong>{d.name}</strong>{d.language&&<span className="lang" title="Estimated language">{d.language.toUpperCase()}</span>}<small>{d.pageCount?d.pageCount+" pages · ":""}{d.chunkCount} chunks</small></div></div></td><td>{formatSize(d.size)}</td><td>{formatDate(d.createdAt)}</td><td><span className="status"><span/>Ready</span></td><td><div className="actions"><button className="icon-btn" title="Ask about this document" aria-label={"Ask about "+d.name} onClick={()=>{setSecond("");setScope(d.id);selectView("Ask AI");setAnswer(null)}}>✧</button><button className="icon-btn" title="Download" aria-label={"Download "+d.name} onClick={()=>download(d)}>↓</button>{!compact&&<button className="icon-btn danger" title="Delete document" aria-label={"Delete "+d.name} disabled={!!busy} onClick={()=>remove(d)}>×</button>}</div></td></tr>)}
      </tbody></table>{!items.length&&<div className="empty"><span className="empty-icon">▤</span><strong>No documents {filter?"match your search":"yet"}</strong><p>{filter?"Try a different filename.":"Upload a document to start exploring its contents."}</p>{!filter&&<button className="primary" disabled={!!busy} onClick={()=>fileInput.current?.click()}>+ Upload document</button>}</div>}</div>
  }
  if(!session)return <main className="auth-shell"><section className="auth-visual"><Brand/><div className="auth-hero"><div className="auth-pre">DOCUMENT INTELLIGENCE</div><h1>Knowledge, without the noise.</h1><p>Search PDF, DOCX, TXT and Markdown files. Ask a question and follow the citations back to the original passages.</p><div className="auth-card-demo"><div className="auth-card-line"><DocIcon name="handbook.pdf"/><span>Employee handbook.pdf</span><span className="status"><span/>Ready</span></div><div className="fake-question">How many vacation days do we receive?</div><div className="fake-answer"><b>✦ DocuMind</b><p>Full-time employees receive 25 paid vacation days per year. [1]</p><small>Source: Employee handbook · p. 1</small></div></div></div><footer>Built for thoughtful document workflows.</footer></section>
    <section className="auth-panel"><div className="theme-login">{themeButton}</div><div className="auth-form"><div className="auth-mobile"><Brand/></div>      {challenge||link?<><h2>{challenge?"Check your inbox":"Link your account"}</h2>
        <p>{challenge?"Enter the six-digit code sent to "+email+". It expires in 10 minutes.":"Enter your existing DocuMind password to link "+email+" to Google."}</p>
        {error&&<div role="alert" className="error">{error}</div>}
        <form onSubmit={e=>authenticate(e)}>
          {challenge?<label>Verification code<input autoFocus autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,""))}/></label>:
            <label>DocuMind password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>}
          <button className="primary wide" disabled={!!busy}>{busy?"Please wait…":challenge?"Verify email":"Link and sign in"}</button>
          {challenge&&<button className="text-btn" type="button" disabled={!!busy||cooldown>0} onClick={()=>authenticate(undefined,false,"",true)}>{cooldown?"Resend in "+cooldown+"s":"Send new code"}</button>}
          <button className="secondary" type="button" disabled={!!busy} onClick={resetAuth}>Back</button>
        </form></>:<>
<h2>{authMode==="login"?"Welcome back":"Create your workspace"}</h2><p>{authMode==="login"?"Sign in to search your documents and ask AI questions.":"Start organizing and exploring your documents."}</p>{error&&<div role="alert" className="error">{error}</div>}
      <form onSubmit={e=>authenticate(e)}>{authMode==="register"&&<label>Name<input required minLength={2} maxLength={100} value={name} autoComplete="name" onChange={e=>setName(e.target.value)} placeholder="Your name"/></label>}<label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" required placeholder="you@example.com"/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={authMode==="login"?"current-password":"new-password"} minLength={authMode==="register"?10:undefined} maxLength={128} required placeholder="Enter your password"/></label><button className="primary wide" disabled={!!busy}>{busy?"Please wait…":authMode==="login"?"Sign in":"Create account"}</button></form>
      <div className="auth-or">or</div><GoogleButton id={googleId} submit={g=>authenticate(undefined,false,g)}/><button className="secondary wide" disabled={!!busy} onClick={()=>authenticate(undefined,true)}>Try an isolated demo <span>↗</span></button><p className="auth-toggle">{authMode==="login"?"New to DocuMind?":"Already have an account?"} <button className="text-btn" onClick={()=>{setAuthMode(authMode==="login"?"register":"login");setPassword("");setError("")}}>{authMode==="login"?"Create an account":"Sign in"}</button></p></>}</div></section></main>;
  return <div className="app-shell">
    <input ref={fileInput} type="file" accept=".pdf,.docx,.txt,.md,.jpg,.jpeg,.png" multiple hidden onChange={(e:ChangeEvent<HTMLInputElement>)=>e.target.files&&upload(e.target.files)}/>
    {mobile&&<button className="overlay" onClick={()=>setMobile(false)} aria-label="Close menu"/>}
    <aside className={"sidebar "+(mobile?"open":"")}><Brand/><div className="workspace"><div className="workspace-icon">D</div><div><strong>My workspace</strong><small>Personal</small></div></div><div className="nav-caption">WORKSPACE</div><nav>{NAV.map(n=><button className={view===n.name?"active":""} key={n.name} onClick={()=>selectView(n.name)}><span className="nav-icon">{n.icon}</span>{n.name}{n.name==="Documents"&&<small>{docs.length}</small>}</button>)}</nav><div className="side-bottom"><div className="engine-card"><span className="engine-light"/><div><strong>{health?.mode==="generative"?"Generative AI":health?"Local retrieval":"Connecting"}</strong><small>{health?.embedding.startsWith("openai:")?"Semantic embeddings":"Private workspace"}</small></div></div><button className="profile" disabled={!!busy} onClick={signout} title="Sign out"><span className="avatar">{session.user.name.slice(0,1).toUpperCase()}</span><span><strong>{session.user.name}</strong><small>Sign out</small></span><span className="logout">↗</span></button></div></aside>
    <div className="content-shell"><header className="topbar"><button className="mobile-toggle" onClick={()=>setMobile(true)} aria-label="Open menu">☰</button><div className="breadcrumb">Workspace <span>/</span> <strong>{view}</strong></div>{themeButton}<button className="primary top-upload" disabled={!!busy} onClick={()=>fileInput.current?.click()}><span>+</span> Upload document</button></header>
    <main className="main-content">{error&&<div className="error" role="alert">{error}<button onClick={()=>setError("")} aria-label="Dismiss">×</button></div>}{notice&&<div role="status" className="notice">{notice}</div>}{stale>0&&<div className="error">{stale} document(s) use a different embedding model. Download and re-upload them to include them in searches.</div>}
    {view==="Overview"&&<><div className="page-heading"><div><div className="eyebrow">YOUR WORKSPACE</div><h1>Welcome, {session.user.name.split(" ")[0]}.</h1><p>All your knowledge, one intelligent workspace.</p></div><button className="secondary" onClick={()=>selectView("Ask AI")}>✧ Ask a question</button></div>
      <div className="stats"><article><span className="stat-icon">▤</span><small>Documents</small><strong>{docs.length}</strong><p>Indexed files</p></article><article><span className="stat-icon green">▦</span><small>Knowledge chunks</small><strong>{chunks}</strong><p>Searchable passages</p></article><article><span className="stat-icon peach">◷</span><small>Recent questions</small><strong>{history.length}</strong><p>Last 50 queries</p></article><article><span className="stat-icon blue">◉</span><small>Storage used</small><strong>{formatSize(totalSize)}</strong><p>Original documents</p></article></div>
      {stats&&session.user.role==="Admin"&&<section className="panel admin"><h2>Admin · Platform overview</h2><div className="stats">{Object.entries(stats).map(([k,v])=><article key={k}><small>{k}</small><strong>{v}</strong></article>)}</div></section>}<section className="quick-grid"><div className="quick-ask"><span className="quick-symbol">✦</span><h2>Find the answers in your files.</h2><p>Ask a question across your entire document library. Get answers backed by source passages.</p><button className="white-btn" onClick={()=>selectView("Ask AI")}>Open AI assistant <span>→</span></button></div><div className={"drop-zone "+(drag?"dragging":"")} onDragOver={(e:DragEvent)=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)} onDrop={(e:DragEvent)=>{e.preventDefault();setDrag(false);upload(e.dataTransfer.files)}}><span className="upload-icon">↑</span><h3>{busy==="upload"?"Indexing your files…":"Add to your knowledge base"}</h3><p>Drop files here or browse your device.</p><button className="secondary" disabled={!!busy} onClick={()=>fileInput.current?.click()}>Browse files</button><small>PDF, DOCX, TXT, MD, JPG, PNG · Scans up to 5 pages</small></div></section>
      <label className="auto-summary"><input type="checkbox" checked={autoSummary} onChange={e=>setAutoSummary(e.target.checked)}/> Automatically summarize a single upload in this session. Sends selected passages to the AI provider.</label>
      <section className="panel"><div className="panel-heading"><div><h2>Recent documents</h2><p>Recently added to your workspace.</p></div><button className="text-btn" onClick={()=>selectView("Documents")}>View all →</button></div>{table(docs.slice(0,5),true)}</section>
      {!docs.length&&<div className="sample-prompt"><span>Want to explore the workflow first?</span><button className="text-btn" disabled={!!busy} onClick={()=>upload([new File([sampleText],"Northstar employee handbook.txt",{type:"text/plain"})])}>Load sample document →</button></div>}
    </>}
    {view==="Documents"&&<><div className="page-heading"><div><h1>Documents</h1><p>Manage the files in your knowledge base.</p></div><button className="primary" disabled={!!busy} onClick={()=>fileInput.current?.click()}>+ Upload files</button></div><div className="panel"><div className="panel-heading"><div><h2>All documents <span className="muted">{docs.length}</span></h2><p>PDF, Word, text and scanned images.</p></div><input className="search-input" placeholder="Search by filename…" value={filter} onChange={e=>setFilter(e.target.value)}/></div>{table(displayed)}</div><div className="sample-prompt"><span>Try a fictional employee handbook.</span><button className="text-btn" disabled={!!busy} onClick={()=>upload([new File([sampleText],"Northstar employee handbook.txt",{type:"text/plain"})])}>Load sample →</button></div></>}
    {(view==="Ask AI"||view==="Search")&&<><div className="page-heading"><div><h1>{view==="Ask AI"?"Ask your documents":"Search documents"}</h1><p>{view==="Ask AI"?"Get grounded answers with supporting source passages.":"Find relevant passages, not just matching filenames."}</p></div></div><div className="panel query-panel"><div className="panel-heading"><div><h2>{view==="Ask AI"?"AI assistant":"Knowledge search"}</h2><p>{health?.mode==="generative"&&view==="Ask AI"?"Generative answers enabled":"Local retrieval is available without an API key."}</p></div><select aria-label="Document scope" value={scope} disabled={!!busy} onChange={e=>{setSecond("");setScope(e.target.value);setAnswer(null)}}><option value="">All documents</option>{docs.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
      {view==="Ask AI"&&docs.length>0&&<div className="ai-tools">
        <div className="actions-wrap">
          <button className="secondary" disabled={!scope||!!busy} onClick={()=>ask(undefined,"summary")}>Summarize</button>
          <button className="secondary" disabled={!scope||!!busy} onClick={()=>ask(undefined,"quiz")}>Create quiz</button>
          {docs.length>1&&<><select aria-label="Second document" disabled={!scope||!!busy} value={second} onChange={e=>setSecond(e.target.value)}>
            <option value="">Compare with…</option>{docs.filter(d=>d.id!==scope).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select>
            <button className="secondary" disabled={!second||!scope||!!busy} onClick={()=>ask(undefined,"compare")}>Compare</button></>}
        </div>
        <small>{scope?"AI tools use up to 12 passages sampled across the document, or 6 per file for comparison.":"Choose a document above to enable AI tools."}</small>
      </div>}
      {view==="Ask AI"?<>{answer?answerBlock(answer):<div className="ask-empty"><span className="big-spark">✦</span><h2>What would you like to know?</h2><p>Ask about the content in your {scope?"selected document":"workspace"}.</p>{docs.length>0&&<div className="suggestions">{["How many vacation days are provided?","What is the expense policy?"].map(x=><button key={x} onClick={()=>setQuestion(x)}>{x}</button>)}</div>}{!docs.length&&<button className="secondary" onClick={()=>selectView("Documents")}>Add your first document</button>}</div>}<form className="query-box" onSubmit={ask}><textarea maxLength={2000} value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Ask a question about your documents…" rows={2}/><button className="primary" disabled={!!busy||!question.trim()||!docs.length}>{busy==="ask"?"Thinking…":"Ask AI →"}</button></form><p className="hint">Check original sources before relying on an answer. {health?.mode!=="generative"?"Local mode returns matching excerpts.":""}</p></>:<><form className="query-box" onSubmit={search}><input maxLength={2000} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search for a topic, phrase, or detail…"/><button className="primary" disabled={!!busy||!query.trim()||!docs.length}>{busy==="search"?"Searching…":"Search →"}</button></form>{hits===null?<div className="ask-empty"><span className="big-spark">⌕</span><h2>Explore your knowledge base</h2><p>Enter a search query to find supporting passages.</p></div>:hits.length?sourceList(hits):<div className="empty"><strong>No relevant passages found</strong><p>Try a more specific query, or add more documents.</p></div>}</>}
    </div></>}
    {view==="History"&&<><div className="page-heading"><div><h1>History</h1><p>Revisit your recent questions and their sources.</p></div><button className="secondary" disabled={!!busy||!history.length} onClick={clearHistory}>Clear history</button></div><div className="panel"><div className="panel-heading"><h2>Recent conversations</h2></div>{history.length?history.map(a=><button className="history-row" key={a.id} onClick={()=>{setAnswer(a);selectView("Ask AI")}}><span className="stat-icon">◷</span><span><strong>{a.question}</strong><small>{formatDate(a.createdAt)} · {a.sources.length} sources · {a.mode}</small></span><span>→</span></button>):<div className="empty"><strong>No questions yet</strong><p>Your chat history will appear here.</p><button className="secondary" onClick={()=>selectView("Ask AI")}>Ask a question</button></div>}</div></>}
    </main><footer className="footer"><span>DocuMind AI</span><span>Document intelligence workspace</span></footer></div>
  </div>
}
