"use client";
import {useState,useEffect,useRef,useCallback} from "react";
import type {FormEvent,DragEvent,ChangeEvent} from "react";

type User={id:string;name:string;email:string;role:string};
type Doc={id:string;name:string;contentType:string;size:number;pageCount:number|null;chunkCount:number;embeddingVersion:string;createdAt:string};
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

export default function Home(){
  const [mounted,setMounted]=useState(false),[session,setSession]=useState<Session|null>(null);
  const [authMode,setAuthMode]=useState<"login"|"register">("login"),[email,setEmail]=useState(""),[name,setName]=useState(""),[password,setPassword]=useState("");
  const [view,setView]=useState<View>("Overview"),[docs,setDocs]=useState<Doc[]>([]),[history,setHistory]=useState<Answer[]>([]);
  const [health,setHealth]=useState<Health|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(""),[notice,setNotice]=useState("");
  const [question,setQuestion]=useState(""),[query,setQuery]=useState(""),[scope,setScope]=useState(""),[answer,setAnswer]=useState<Answer|null>(null),[hits,setHits]=useState<Hit[]|null>(null);
  const [filter,setFilter]=useState(""),[drag,setDrag]=useState(false),[mobile,setMobile]=useState(false);
  const fileInput=useRef<HTMLInputElement>(null);
  useEffect(()=>{try {const s=sessionStorage.getItem("documind-session");if(s)setSession(JSON.parse(s));}catch{} setMounted(true)},[]);
  const token=session?.token;
  const refresh=useCallback(async(t:string)=>{
    const [documents,conversations]=await Promise.all([request<Doc[]>("documents",t),request<Answer[]>("history",t)]);
    setDocs(documents);setHistory(conversations);
    try{setHealth(await request<Health>("health"))}catch{setHealth(null)}
  },[]);
  useEffect(()=>{if(token)refresh(token).catch(e=>setError(e.message));},[token,refresh]);
  useEffect(()=>{if(notice){const id=setTimeout(()=>setNotice(""),4500);return()=>clearTimeout(id)}},[notice]);
  function selectView(v:View){setView(v);setMobile(false);setError("");}
  function signout(){sessionStorage.removeItem("documind-session");setSession(null);setDocs([]);setHistory([]);setAnswer(null);setHits(null);setScope("");setQuestion("");setQuery("");setFilter("");setError("");setNotice("");setView("Overview")}
  async function authenticate(e?:FormEvent, demo=false){
    e?.preventDefault();setBusy("auth");setError("");
    try{
      const result=await request<Session>("auth/"+(demo?"demo":authMode),undefined,{method:"POST",body:demo?undefined:JSON.stringify({email,name,password})});
      sessionStorage.setItem("documind-session",JSON.stringify(result));setSession(result);setPassword("");setView("Overview");
    }catch(e){setError((e as Error).message)}finally{setBusy("")}
  }
  async function upload(files:FileList|File[]){
    if(!token||busy)return;setBusy("upload");setError("");let added=0;
    try{
      for(const file of Array.from(files)){
        if(file.size>10*1024*1024)throw new Error(file.name+" exceeds 10 MB.");
        const f=new FormData();f.append("file",file);
        await request<Doc>("documents",token,{method:"POST",body:f});added++;
      }
      setNotice(added+" document"+(added===1?"":"s")+" indexed");setView("Documents");
    }catch(e){setError((e as Error).message)}finally{
      try{await refresh(token)}catch(e){setError((e as Error).message)}
      setBusy("");if(fileInput.current)fileInput.current.value="";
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
  async function ask(e:FormEvent){
    e.preventDefault();if(!token||!question.trim()||busy)return;setBusy("ask");setError("");setAnswer(null);
    try{const result=await request<Answer>("chat",token,{method:"POST",body:JSON.stringify({question:question.trim(),documentId:scope||null})});setAnswer(result);setQuestion("");await refresh(token)}
    catch(e){setError((e as Error).message)}finally{setBusy("")}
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
    return <div className="answer-content"><div className="question-bubble">{a.question}</div><article className="answer"><div className="answer-head"><span className="spark">✦</span><strong>DocuMind</strong><span className="mode">{a.mode==="generative"?"AI answer":"Evidence excerpts"}</span></div><div className="answer-text">{a.answer}</div></article>{a.sources.length>0&&<><h3>Supporting sources <span className="muted">({a.sources.length})</span></h3>{sourceList(a.sources)}</>}</div>
  }
  function table(items:Doc[],compact=false){
    return <div className="table-wrap"><table><thead><tr><th>Document name</th><th>Size</th><th>Indexed</th><th>Status</th><th aria-label="Actions"></th></tr></thead><tbody>
      {items.map(d=><tr key={d.id}><td><div className="doc-cell"><DocIcon name={d.name}/><div><strong>{d.name}</strong><small>{d.pageCount?d.pageCount+" pages · ":""}{d.chunkCount} chunks</small></div></div></td><td>{formatSize(d.size)}</td><td>{formatDate(d.createdAt)}</td><td><span className="status"><span/>Ready</span></td><td><div className="actions"><button className="icon-btn" title="Ask about this document" aria-label={"Ask about "+d.name} onClick={()=>{setScope(d.id);selectView("Ask AI");setAnswer(null)}}>✧</button><button className="icon-btn" title="Download" aria-label={"Download "+d.name} onClick={()=>download(d)}>↓</button>{!compact&&<button className="icon-btn danger" title="Delete document" aria-label={"Delete "+d.name} disabled={!!busy} onClick={()=>remove(d)}>×</button>}</div></td></tr>)}
      </tbody></table>{!items.length&&<div className="empty"><span className="empty-icon">▤</span><strong>No documents {filter?"match your search":"yet"}</strong><p>{filter?"Try a different filename.":"Upload a document to start exploring its contents."}</p>{!filter&&<button className="primary" disabled={!!busy} onClick={()=>fileInput.current?.click()}>+ Upload document</button>}</div>}</div>
  }
  if(!mounted)return <div className="loading-screen"><Brand/></div>;
  if(!session)return <main className="auth-shell"><section className="auth-visual"><Brand/><div className="auth-hero"><div className="auth-pre">DOCUMENT INTELLIGENCE</div><h1>Knowledge, without the noise.</h1><p>Turn scattered documents into a searchable workspace. Find the right information, ask better questions, and trace every answer to its source.</p><div className="auth-card-demo"><div className="auth-card-line"><DocIcon name="handbook.pdf"/><span>Employee handbook.pdf</span><span className="status"><span/>Ready</span></div><div className="fake-question">How many vacation days do we receive?</div><div className="fake-answer"><b>✦ DocuMind</b><p>Full-time employees receive 25 paid vacation days per year. [1]</p><small>Source: Employee handbook · p. 1</small></div></div></div><footer>Built for thoughtful document workflows.</footer></section>
    <section className="auth-panel"><div className="auth-form"><div className="auth-mobile"><Brand/></div><h2>{authMode==="login"?"Welcome back":"Create your workspace"}</h2><p>{authMode==="login"?"Sign in to your DocuMind workspace.":"Start organizing and exploring your documents."}</p>{error&&<div role="alert" className="error">{error}</div>}
      <form onSubmit={e=>authenticate(e)}>{authMode==="register"&&<label>Name<input required minLength={2} maxLength={100} value={name} autoComplete="name" onChange={e=>setName(e.target.value)} placeholder="Your name"/></label>}<label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" required placeholder="you@example.com"/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={authMode==="login"?"current-password":"new-password"} minLength={authMode==="register"?10:undefined} required placeholder="Enter your password"/></label><button className="primary wide" disabled={!!busy}>{busy?"Please wait…":authMode==="login"?"Sign in":"Create account"}</button></form>
      <div className="auth-or">or</div><button className="secondary wide" disabled={!!busy} onClick={()=>authenticate(undefined,true)}>Try an isolated demo <span>↗</span></button><p className="auth-toggle">{authMode==="login"?"New to DocuMind?":"Already have an account?"} <button className="text-btn" onClick={()=>{setAuthMode(authMode==="login"?"register":"login");setError("")}}>{authMode==="login"?"Create an account":"Sign in"}</button></p></div></section></main>;
  return <div className="app-shell">
    <input ref={fileInput} type="file" accept=".pdf,.docx,.txt,.md" multiple hidden onChange={(e:ChangeEvent<HTMLInputElement>)=>e.target.files&&upload(e.target.files)}/>
    {mobile&&<button className="overlay" onClick={()=>setMobile(false)} aria-label="Close menu"/>}
    <aside className={"sidebar "+(mobile?"open":"")}><Brand/><div className="workspace"><div className="workspace-icon">D</div><div><strong>My workspace</strong><small>Personal</small></div></div><div className="nav-caption">WORKSPACE</div><nav>{NAV.map(n=><button className={view===n.name?"active":""} key={n.name} onClick={()=>selectView(n.name)}><span className="nav-icon">{n.icon}</span>{n.name}{n.name==="Documents"&&<small>{docs.length}</small>}</button>)}</nav><div className="side-bottom"><div className="engine-card"><span className="engine-light"/><div><strong>{health?.mode==="generative"?"Generative AI":health?"Local retrieval":"Connecting"}</strong><small>{health?.embedding.startsWith("openai:")?"Semantic embeddings":"Private workspace"}</small></div></div><button className="profile" onClick={signout} title="Sign out"><span className="avatar">{session.user.name.slice(0,1).toUpperCase()}</span><span><strong>{session.user.name}</strong><small>Sign out</small></span><span className="logout">↗</span></button></div></aside>
    <div className="content-shell"><header className="topbar"><button className="mobile-toggle" onClick={()=>setMobile(true)} aria-label="Open menu">☰</button><div className="breadcrumb">Workspace <span>/</span> <strong>{view}</strong></div><button className="primary top-upload" disabled={!!busy} onClick={()=>fileInput.current?.click()}><span>+</span> Upload document</button></header>
    <main className="main-content">{error&&<div className="error" role="alert">{error}<button onClick={()=>setError("")} aria-label="Dismiss">×</button></div>}{notice&&<div role="status" className="notice">{notice}</div>}{stale>0&&<div className="error">{stale} document(s) use a different embedding model. Download and re-upload them to include them in searches.</div>}
    {view==="Overview"&&<><div className="page-heading"><div><div className="eyebrow">YOUR WORKSPACE</div><h1>Welcome, {session.user.name.split(" ")[0]}.</h1><p>All your knowledge, one intelligent workspace.</p></div><button className="secondary" onClick={()=>selectView("Ask AI")}>✧ Ask a question</button></div>
      <div className="stats"><article><span className="stat-icon">▤</span><small>Documents</small><strong>{docs.length}</strong><p>Indexed files</p></article><article><span className="stat-icon green">▦</span><small>Knowledge chunks</small><strong>{chunks}</strong><p>Searchable passages</p></article><article><span className="stat-icon peach">◷</span><small>Recent questions</small><strong>{history.length}</strong><p>Last 50 queries</p></article><article><span className="stat-icon blue">◉</span><small>Storage used</small><strong>{formatSize(totalSize)}</strong><p>Original documents</p></article></div>
      <section className="quick-grid"><div className="quick-ask"><span className="quick-symbol">✦</span><h2>Find the answers in your files.</h2><p>Ask a question across your entire document library. Get answers backed by source passages.</p><button className="white-btn" onClick={()=>selectView("Ask AI")}>Open AI assistant <span>→</span></button></div><div className={"drop-zone "+(drag?"dragging":"")} onDragOver={(e:DragEvent)=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)} onDrop={(e:DragEvent)=>{e.preventDefault();setDrag(false);upload(e.dataTransfer.files)}}><span className="upload-icon">↑</span><h3>{busy==="upload"?"Indexing your files…":"Add to your knowledge base"}</h3><p>Drop files here or browse your device.</p><button className="secondary" disabled={!!busy} onClick={()=>fileInput.current?.click()}>Browse files</button><small>PDF, DOCX, TXT, MD · up to 10 MB each</small></div></section>
      <section className="panel"><div className="panel-heading"><div><h2>Recent documents</h2><p>Recently added to your workspace.</p></div><button className="text-btn" onClick={()=>selectView("Documents")}>View all →</button></div>{table(docs.slice(0,5),true)}</section>
      {!docs.length&&<div className="sample-prompt"><span>Want to explore the workflow first?</span><button className="text-btn" disabled={!!busy} onClick={()=>upload([new File([sampleText],"Northstar employee handbook.txt",{type:"text/plain"})])}>Load sample document →</button></div>}
    </>}
    {view==="Documents"&&<><div className="page-heading"><div><h1>Documents</h1><p>Manage the files in your knowledge base.</p></div><button className="primary" disabled={!!busy} onClick={()=>fileInput.current?.click()}>+ Upload files</button></div><div className="panel"><div className="panel-heading"><div><h2>All documents <span className="muted">{docs.length}</span></h2><p>PDF, Word and text files.</p></div><input className="search-input" placeholder="Search by filename…" value={filter} onChange={e=>setFilter(e.target.value)}/></div>{table(displayed)}</div><div className="sample-prompt"><span>Try a fictional employee handbook.</span><button className="text-btn" disabled={!!busy} onClick={()=>upload([new File([sampleText],"Northstar employee handbook.txt",{type:"text/plain"})])}>Load sample →</button></div></>}
    {(view==="Ask AI"||view==="Search")&&<><div className="page-heading"><div><h1>{view==="Ask AI"?"Ask your documents":"Search documents"}</h1><p>{view==="Ask AI"?"Get grounded answers with supporting source passages.":"Find relevant passages, not just matching filenames."}</p></div></div><div className="panel query-panel"><div className="panel-heading"><div><h2>{view==="Ask AI"?"AI assistant":"Knowledge search"}</h2><p>{health?.mode==="generative"&&view==="Ask AI"?"Generative answers enabled":"Local retrieval is available without an API key."}</p></div><select aria-label="Document scope" value={scope} onChange={e=>setScope(e.target.value)}><option value="">All documents</option>{docs.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
      {view==="Ask AI"?<>{answer?answerBlock(answer):<div className="ask-empty"><span className="big-spark">✦</span><h2>What would you like to know?</h2><p>Ask about the content in your {scope?"selected document":"workspace"}.</p>{docs.length>0&&<div className="suggestions">{["Summarize the key points","How many vacation days are provided?","What is the expense policy?"].map(x=><button key={x} onClick={()=>setQuestion(x)}>{x}</button>)}</div>}{!docs.length&&<button className="secondary" onClick={()=>selectView("Documents")}>Add your first document</button>}</div>}<form className="query-box" onSubmit={ask}><textarea maxLength={2000} value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Ask a question about your documents…" rows={2}/><button className="primary" disabled={!!busy||!question.trim()||!docs.length}>{busy==="ask"?"Thinking…":"Ask AI →"}</button></form><p className="hint">Check original sources before relying on an answer. {health?.mode!=="generative"?"Local mode returns matching excerpts.":""}</p></>:<><form className="query-box" onSubmit={search}><input maxLength={2000} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search for a topic, phrase, or detail…"/><button className="primary" disabled={!!busy||!query.trim()||!docs.length}>{busy==="search"?"Searching…":"Search →"}</button></form>{hits===null?<div className="ask-empty"><span className="big-spark">⌕</span><h2>Explore your knowledge base</h2><p>Enter a search query to find supporting passages.</p></div>:hits.length?sourceList(hits):<div className="empty"><strong>No relevant passages found</strong><p>Try a more specific query, or add more documents.</p></div>}</>}
    </div></>}
    {view==="History"&&<><div className="page-heading"><div><h1>History</h1><p>Revisit your recent questions and their sources.</p></div><button className="secondary" disabled={!!busy||!history.length} onClick={clearHistory}>Clear history</button></div><div className="panel"><div className="panel-heading"><h2>Recent conversations</h2></div>{history.length?history.map(a=><button className="history-row" key={a.id} onClick={()=>{setAnswer(a);selectView("Ask AI")}}><span className="stat-icon">◷</span><span><strong>{a.question}</strong><small>{formatDate(a.createdAt)} · {a.sources.length} sources · {a.mode}</small></span><span>→</span></button>):<div className="empty"><strong>No questions yet</strong><p>Your chat history will appear here.</p><button className="secondary" onClick={()=>selectView("Ask AI")}>Ask a question</button></div>}</div></>}
    </main><footer className="footer"><span>DocuMind AI</span><span>Document intelligence workspace</span></footer></div>
  </div>
}
