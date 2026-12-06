import React, { useEffect, useMemo, useState } from "react";
import {
  BookOpen, FileText, UploadCloud, BrainCircuit, Library, ClipboardList,
  LayoutDashboard, LogIn, LogOut, Menu, X, Search, Download, ShieldCheck,
  Sparkles, GraduationCap, AlertCircle, CheckCircle2, Trash2, Plus, Loader2
} from "lucide-react";
import { supabase, isConfigured } from "./supabase";
import { departments } from "./courseCatalog";

const COLLEGE = import.meta.env.VITE_COLLEGE_NAME || "Akatsi College of Education";
const BUCKET = "campusvault-files";
const sections = [
  ["home", "Overview", LayoutDashboard],
  ["courses", "Course directory", BookOpen],
  ["uploads", "Student uploads", UploadCloud],
  ["simplify", "Simplify notes", BrainCircuit],
  ["questions", "Level 4 questions", ClipboardList],
  ["resources", "Course resources", Library],
  ["past", "Past questions", FileText],
  ["admin", "Admin dashboard", ShieldCheck],
];

function App() {
  const [page, setPage] = useState("home");
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [mobileNav, setMobileNav] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [uploads, setUploads] = useState([]);
  const [resources, setResources] = useState([]);
  const [pastPapers, setPastPapers] = useState([]);
  const [query, setQuery] = useState("");
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadCourse, setUploadCourse] = useState("");
  const [uploadBusy, setUploadBusy] = useState(false);
  const [adminType, setAdminType] = useState("resource");
  const [adminFile, setAdminFile] = useState(null);
  const [adminTitle, setAdminTitle] = useState("");
  const [adminCourse, setAdminCourse] = useState("");
  const [adminYear, setAdminYear] = useState("");
  const [adminBusy, setAdminBusy] = useState(false);
  const [studyFile, setStudyFile] = useState(null);
  const [studyText, setStudyText] = useState("");
  const [studyResult, setStudyResult] = useState("");
  const [studyBusy, setStudyBusy] = useState(false);
  const [level, setLevel] = useState("4");
  const [questionCount, setQuestionCount] = useState("10");
  const [questionType, setQuestionType] = useState("Mixed questions");
  const [questionResult, setQuestionResult] = useState("");

  const isAdmin = profile?.role === "admin";

  useEffect(() => {
    if (!isConfigured) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session?.user) { setProfile(null); return; }
    loadProfile();
    loadLibrary();
  }, [session]);

  useEffect(() => {
    if (session) loadStudentUploads();
  }, [session]);

  async function loadProfile() {
    const { data } = await supabase.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
    setProfile(data || { full_name: session.user.email, role: "student" });
  }
  async function loadLibrary() {
    const [r, p] = await Promise.all([
      supabase.from("library_items").select("*").eq("kind", "resource").order("created_at", { ascending: false }),
      supabase.from("library_items").select("*").eq("kind", "past").order("created_at", { ascending: false })
    ]);
    setResources(await addDownloadLinks(r.data || [])); setPastPapers(await addDownloadLinks(p.data || []));
  }
  async function addDownloadLinks(items) {
    return Promise.all(items.map(async item => {
      const { data } = await supabase.storage.from(BUCKET).createSignedUrl(item.file_path, 3600);
      return { ...item, file_url: data?.signedUrl || "" };
    }));
  }
  async function loadStudentUploads() {
    const { data } = await supabase.from("student_uploads").select("*").order("created_at", { ascending: false });
    setUploads(await addDownloadLinks(data || []));
  }
  function flash(message) { setNotice(message); setError(""); setTimeout(() => setNotice(""), 4500); }
  function fail(message) { setError(message); setNotice(""); }
  async function authenticate(e) {
    e.preventDefault(); setAuthBusy(true); setError("");
    try {
      if (authMode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email, password, options: { data: { full_name: fullName, college: COLLEGE } }
        });
        if (error) throw error;
        if (data.session) flash("Account created. Welcome to CampusVault!");
        else flash("Account created. Check your email to confirm your account, then sign in.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (e) { fail(e.message); } finally { setAuthBusy(false); }
  }
  async function signOut() { await supabase.auth.signOut(); setPage("home"); }

  async function uploadStudentFile(e) {
    e.preventDefault();
    if (!uploadFile || !uploadTitle.trim()) return fail("Choose a file and enter a title.");
    if (uploadFile.size > 20 * 1024 * 1024) return fail("Please keep uploads under 20 MB.");
    setUploadBusy(true);
    try {
      const safeName = `${Date.now()}-${uploadFile.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const path = `student/${session.user.id}/${safeName}`;
      const { error: storageError } = await supabase.storage.from(BUCKET).upload(path, uploadFile);
      if (storageError) throw storageError;
      const { error: dbError } = await supabase.from("student_uploads").insert({
        title: uploadTitle, course: uploadCourse, file_name: uploadFile.name,
        file_path: path, file_url: path, user_id: session.user.id,
        uploader_name: profile?.full_name || session.user.email
      });
      if (dbError) throw dbError;
      setUploadFile(null); setUploadTitle(""); setUploadCourse("");
      await loadStudentUploads(); flash("Your file has been shared with registered students.");
    } catch (e) { fail(e.message); } finally { setUploadBusy(false); }
  }

  async function adminPublish(e) {
    e.preventDefault();
    if (!isAdmin) return fail("Only an administrator can publish course materials.");
    if (!adminFile || !adminTitle.trim()) return fail("Choose a file and enter a title.");
    if (adminFile.size > 20 * 1024 * 1024) return fail("Please keep files under 20 MB.");
    setAdminBusy(true);
    try {
      const safeName = `${Date.now()}-${adminFile.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const path = `admin/${adminType}/${safeName}`;
      const { error: storageError } = await supabase.storage.from(BUCKET).upload(path, adminFile);
      if (storageError) throw storageError;
      const { error: dbError } = await supabase.from("library_items").insert({
        title: adminTitle, course: adminCourse, kind: adminType, year: adminYear || null,
        file_name: adminFile.name, file_path: path, file_url: path,
        uploaded_by: session.user.id
      });
      if (dbError) throw dbError;
      setAdminFile(null); setAdminTitle(""); setAdminCourse(""); setAdminYear("");
      await loadLibrary(); flash("Material published successfully.");
    } catch (e) { fail(e.message); } finally { setAdminBusy(false); }
  }

  async function deleteItem(item, table) {
    if (!confirm("Delete this material permanently?")) return;
    const { error: storageError } = await supabase.storage.from(BUCKET).remove([item.file_path]);
    if (storageError) return fail(storageError.message);
    const { error: dbError } = await supabase.from(table).delete().eq("id", item.id);
    if (dbError) return fail(dbError.message);
    if (table === "student_uploads") loadStudentUploads(); else loadLibrary();
    flash("Material deleted.");
  }

  async function runStudy(mode) {
    const text = studyText.trim();
    if (!text && !studyFile) return fail("Paste your notes or choose a PDF/text document first.");
    setStudyBusy(true); setStudyResult(""); setError("");
    try {
      let content = text;
      if (!content && studyFile) {
        if (studyFile.type === "text/plain") content = await studyFile.text();
        else throw new Error("For this first version, paste extracted text from your PDF/Word document into the box. Direct PDF/Word reading will be added after the AI service is connected.");
      }
      const response = await fetch("/api/study", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: content, task: mode, level: Number(level), count: Number(questionCount), type: questionType })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "The study service could not complete the request.");
      setStudyResult(result.output);
    } catch (e) { fail(e.message); } finally { setStudyBusy(false); }
  }

  const filtered = (items) => items.filter(x =>
    `${x.title} ${x.course || ""} ${x.file_name || ""}`.toLowerCase().includes(query.toLowerCase())
  );
  const currentTitle = sections.find(s => s[0] === page)?.[1] || "Overview";

  if (!isConfigured) return <SetupScreen />;
  if (!session) return <AuthScreen {...{authMode,setAuthMode,email,setEmail,password,setPassword,fullName,setFullName,authenticate,authBusy,error,notice}} />;

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav ? "open" : ""}`}>
      <div className="brand"><div className="brand-mark">CV</div><div><b>CampusVault</b><small>LEARNING HUB</small></div><button className="close-nav" onClick={() => setMobileNav(false)}><X size={19}/></button></div>
      <div className="college-tag"><GraduationCap size={17}/><span>{COLLEGE}</span></div>
      <nav>{sections.filter(s => s[0] !== "admin" || isAdmin).map(([id,label,Icon]) =>
        <button key={id} className={`nav-link ${page===id?"active":""}`} onClick={() => {setPage(id);setMobileNav(false);setError("");}}>
          <Icon size={18}/>{label}
        </button>)}</nav>
      <div className="sidebar-bottom"><div className="user-mini"><div className="avatar">{(profile?.full_name || "S").slice(0,1).toUpperCase()}</div><div><b>{profile?.full_name || "Student"}</b><small>{isAdmin ? "Administrator" : "Student account"}</small></div></div><button className="nav-link logout" onClick={signOut}><LogOut size={18}/>Sign out</button></div>
    </aside>
    {mobileNav && <div className="scrim" onClick={() => setMobileNav(false)} />}
    <main className="main-area">
      <header className="topbar"><button className="mobile-menu" onClick={() => setMobileNav(true)}><Menu/></button><div><span className="eyebrow">YOUR ACADEMIC SPACE</span><h1>{currentTitle}</h1></div><div className="top-user"><span>{profile?.full_name || session.user.email}</span><div className="avatar">{(profile?.full_name || "S").slice(0,1).toUpperCase()}</div></div></header>
      {(notice || error) && <div className={`alert ${error?"danger":"success"}`}><span>{error?<AlertCircle size={18}/>:<CheckCircle2 size={18}/>}</span>{error || notice}<button onClick={() => {setError("");setNotice("");}}><X size={16}/></button></div>}
      {page==="courses" && <CoursesPage />}
      {page==="home" && <HomePage {...{setPage,uploads,resources,pastPapers,profile,isAdmin}}/>}
      {page==="uploads" && <UploadsPage {...{uploads,query,setQuery,uploadFile,setUploadFile,uploadTitle,setUploadTitle,uploadCourse,setUploadCourse,uploadStudentFile,uploadBusy,session,profile,isAdmin,deleteItem}}/>}
      {page==="simplify" && <StudyPage {...{studyText,setStudyText,studyFile,setStudyFile,studyResult,studyBusy,runStudy,mode:"simplify",level,setLevel,questionCount,setQuestionCount,questionType,setQuestionType}}/>}
      {page==="questions" && <StudyPage {...{studyText,setStudyText,studyFile,setStudyFile,studyResult,studyBusy,runStudy,mode:"questions",level,setLevel,questionCount,setQuestionCount,questionType,setQuestionType}}/>}
      {page==="resources" && <LibraryPage title="Course resources" subtitle="Learning materials published by your administrator." items={filtered(resources)} query={query} setQuery={setQuery} isAdmin={isAdmin} deleteItem={deleteItem} table="library_items"/>}
      {page==="past" && <LibraryPage title="Past questions" subtitle="Past examination papers to support your preparation." items={filtered(pastPapers)} query={query} setQuery={setQuery} isAdmin={isAdmin} deleteItem={deleteItem} table="library_items"/>}
      {page==="admin" && isAdmin && <AdminPage {...{adminType,setAdminType,adminFile,setAdminFile,adminTitle,setAdminTitle,adminCourse,setAdminCourse,adminYear,setAdminYear,adminPublish,adminBusy,uploads,resources,pastPapers,deleteItem}}/>}
      <footer className="footer">© {new Date().getFullYear()} CampusVault · Learn together, achieve together.</footer>
    </main>
  </div>;
}

function SetupScreen() {
  return <div className="auth-wrap"><div className="auth-card"><div className="brand centered"><div className="brand-mark">CV</div><div><b>CampusVault</b><small>LEARNING HUB</small></div></div><h1>One quick setup step</h1><p className="muted">The website files are ready. Connect your Supabase project by adding the two environment variables in the <code>.env</code> file. Follow the README included in your download.</p><div className="setup-list"><p><b>1.</b> Create a Supabase project.</p><p><b>2.</b> Run the SQL in <code>supabase/schema.sql</code>.</p><p><b>3.</b> Add your Supabase URL and anon key to <code>.env</code>.</p><p><b>4.</b> Run <code>npm run dev</code>.</p></div></div></div>;
}
function AuthScreen(p) {
  return <div className="auth-wrap"><div className="auth-card"><div className="brand centered"><div className="brand-mark">CV</div><div><b>CampusVault</b><small>COLLEGE OF EDUCATION LEARNING HUB</small></div></div><span className="eyebrow center">LEARN · SHARE · PRACTISE · EXCEL</span><h1>{p.authMode==="login"?"Welcome back":"Create your student account"}</h1><p className="muted">A shared academic space for {COLLEGE}.</p>
    <form onSubmit={p.authenticate} className="stack">
      {p.authMode==="signup" && <label>Full name<input required value={p.fullName} onChange={e=>p.setFullName(e.target.value)} placeholder="Your full name"/></label>}
      <label>Email address<input type="email" required value={p.email} onChange={e=>p.setEmail(e.target.value)} placeholder="you@example.com"/></label>
      <label>Password<input type="password" minLength="6" required value={p.password} onChange={e=>p.setPassword(e.target.value)} placeholder="At least 6 characters"/></label>
      {p.error && <div className="inline-error">{p.error}</div>}{p.notice && <div className="inline-success">{p.notice}</div>}
      <button className="primary-btn full" disabled={p.authBusy}>{p.authBusy?<Loader2 className="spin"/>:null}{p.authMode==="login"?"Sign in":"Create account"}</button>
    </form>
    <p className="switch-auth">{p.authMode==="login"?"New to CampusVault?":"Already registered?"} <button onClick={()=>p.setAuthMode(p.authMode==="login"?"signup":"login")}>{p.authMode==="login"?"Create an account":"Sign in"}</button></p>
    <p className="tiny-note">Registration is restricted to the selected college community. Use your real details and follow your college's acceptable-use rules.</p>
  </div></div>;
}

function CoursesPage() {
  const [selected, setSelected] = useState("all");
  const [search, setSearch] = useState("");
  const visible = departments.filter(d => selected === "all" || d.name === selected);
  const total = departments.reduce((n,d)=>n+d.groups.reduce((m,g)=>m+g[1].length,0),0);
  return <div className="content">
    <div className="section-heading"><div><h2>College course directory</h2><p>Browse the programmes and courses listed in the college information document.</p></div></div>
    <div className="directory-summary"><b>{departments.length} departments</b><span>{total} listed courses</span><span>Choose a course to find its resources and past questions.</span></div>
    <div className="directory-controls">
      <select value={selected} onChange={e=>setSelected(e.target.value)}><option value="all">All departments</option>{departments.map(d=><option key={d.name}>{d.name}</option>)}</select>
      <div className="search-box"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search course names..."/></div>
    </div>
    <div className="department-grid">{visible.map(d=><section className="panel department-card" key={d.name}>
      <div className="department-heading"><div className="department-icon"><GraduationCap/></div><div><h3>{d.name}</h3><p>{d.areas}</p></div></div>
      {d.groups.map(([group,courses])=>{
        const matches=courses.filter(c=>c.toLowerCase().includes(search.toLowerCase()));
        if(search && !matches.length) return null;
        return <div className="course-group" key={group}><h4>{group}</h4><div className="course-chips">{matches.map(course=><span key={course}>{course}</span>)}</div></div>;
      })}
    </section>)}</div>
    <p className="directory-note">Academic note: The source document states that course allocation depends on programme, subject specialisation, level and semester. Not every student takes every listed course. Confirm current course allocation with the college.</p>
  </div>;
}

function HomePage({setPage,uploads,resources,pastPapers,profile,isAdmin}) {
  const tiles = [
    ["Student uploads",uploads.length,UploadCloud,"uploads"],
    ["Course resources",resources.length,Library,"resources"],
    ["Past question papers",pastPapers.length,FileText,"past"],
  ];
  return <div className="content">
    <section className="welcome-banner"><div><span className="eyebrow light">WELCOME TO YOUR LEARNING SPACE</span><h2>Study smarter.<br/><em>Grow together.</em></h2><p>Share learning materials, understand your notes and prepare confidently for examinations.</p><button className="white-btn" onClick={()=>setPage("simplify")}>Start learning <Sparkles size={16}/></button></div><div className="banner-art"><div className="art-circle"><BookOpen size={74}/></div><span className="float-card fc-one"><BrainCircuit/> Simplify notes</span><span className="float-card fc-two"><ClipboardList/> Practise questions</span></div></section>
    <div className="section-heading"><div><h2>Your academic hub</h2><p>Everything you need for your studies in one place.</p></div></div>
    <div className="stats-grid">{tiles.map(([label,value,Icon,target])=><button className="stat-card" key={label} onClick={()=>setPage(target)}><div className="stat-icon"><Icon size={21}/></div><strong>{value}</strong><span>{label}</span></button>)}</div>
    <div className="section-heading"><div><h2>Quick actions</h2><p>Choose what you want to do today.</p></div></div>
    <div className="action-grid">
      <ActionCard icon={UploadCloud} title="Share your slides" desc="Upload notes and slides for registered students." onClick={()=>setPage("uploads")}/>
      <ActionCard icon={BrainCircuit} title="Simplify my notes" desc="Turn difficult notes into clear explanations." onClick={()=>setPage("simplify")}/>
      <ActionCard icon={ClipboardList} title="Generate questions" desc="Practise application and analysis questions." onClick={()=>setPage("questions")}/>
      <ActionCard icon={Library} title="Browse resources" desc="Find course materials and past papers." onClick={()=>setPage("resources")}/>
      <ActionCard icon={BookOpen} title="Find your course" desc="Browse the college departments and course list." onClick={()=>setPage("courses")}/>
    </div>
    {isAdmin && <div className="admin-callout"><ShieldCheck/><div><b>Administrator access enabled</b><p>You can publish course resources and past questions from the Admin dashboard.</p></div><button className="text-btn" onClick={()=>setPage("admin")}>Open dashboard →</button></div>}
  </div>;
}
function ActionCard({icon:Icon,title,desc,onClick}) { return <button className="action-card" onClick={onClick}><div className="action-icon"><Icon size={22}/></div><div><b>{title}</b><p>{desc}</p></div><span className="arrow">↗</span></button>; }
function SearchBox({query,setQuery}) { return <div className="search-box"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search by title or course..."/></div>; }
function FileCard({item,isAdmin,onDelete}) {
  return <div className="file-card"><div className="file-icon"><FileText size={22}/></div><div className="file-info"><b>{item.title}</b><span>{item.course || "General"} {item.year?`· ${item.year}`:""}</span><small>{item.file_name}</small></div><a className="icon-btn" href={item.file_url} target="_blank" rel="noreferrer" title="Download"><Download size={18}/></a>{isAdmin&&<button className="icon-btn danger-icon" onClick={onDelete} title="Delete"><Trash2 size={17}/></button>}</div>;
}
function UploadsPage(p) {
  return <div className="content"><div className="section-heading"><div><h2>Share learning materials</h2><p>Student uploads are visible to all registered CampusVault students.</p></div></div>
    <div className="two-col"><section className="panel"><div className="panel-title"><UploadCloud/><div><h3>Upload your slides or notes</h3><p>PDF, Word and PowerPoint · Maximum 20 MB</p></div></div><form className="stack" onSubmit={p.uploadStudentFile}><label>Material title<input required value={p.uploadTitle} onChange={e=>p.setUploadTitle(e.target.value)} placeholder="e.g. Introduction to Curriculum"/></label><label>Course / subject<input value={p.uploadCourse} onChange={e=>p.setUploadCourse(e.target.value)} placeholder="e.g. EDU 201"/></label><label className="file-picker"><UploadCloud size={22}/><b>{p.uploadFile?.name || "Choose a file to upload"}</b><span>PDF, DOC, DOCX, PPT, PPTX</span><input type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.txt" onChange={e=>p.setUploadFile(e.target.files?.[0]||null)}/></label><button className="primary-btn" disabled={p.uploadBusy}>{p.uploadBusy?<Loader2 className="spin"/>:<UploadCloud size={17}/>}Share material</button><p className="tiny-note">Only upload materials you have permission to share. Your name may appear beside your upload.</p></form></section>
    <section className="panel"><div className="panel-title"><ShieldCheck/><div><h3>Sharing guidelines</h3><p>Help keep the library useful and safe.</p></div></div><ul className="guidelines"><li>Use a clear title and course name.</li><li>Upload readable, relevant learning materials.</li><li>Do not upload private student information.</li><li>Respect copyright and your lecturers' instructions.</li><li>Administrators may remove unsuitable files.</li></ul></section></div>
    <div className="section-heading list-heading"><div><h2>Community uploads</h2><p>{p.uploads.length} shared materials</p></div><SearchBox query={p.query} setQuery={p.setQuery}/></div>
    <div className="file-list">{p.uploads.filter(x=>`${x.title} ${x.course||""}`.toLowerCase().includes(p.query.toLowerCase())).map(item=><FileCard key={item.id} item={item} isAdmin={p.isAdmin} onDelete={()=>p.deleteItem(item,"student_uploads")}/>)}
    {!p.uploads.length&&<EmptyState title="No student uploads yet" text="Be the first to share a useful course material."/>}</div>
  </div>;
}
function LibraryPage({title,subtitle,items,query,setQuery,isAdmin,deleteItem,table}) {
  return <div className="content"><div className="section-heading list-heading"><div><h2>{title}</h2><p>{subtitle}</p></div><SearchBox query={query} setQuery={setQuery}/></div><div className="file-list">{items.map(item=><FileCard key={item.id} item={item} isAdmin={isAdmin} onDelete={()=>deleteItem(item,table)}/>)}</div>{!items.length&&<EmptyState title="Nothing published here yet" text="Check again later. Your administrator will add materials here."/>}</div>;
}
function EmptyState({title,text}) { return <div className="empty-state"><div><Library size={26}/></div><b>{title}</b><p>{text}</p></div>; }
function StudyPage(p) {
  const isQuestions=p.mode==="questions";
  return <div className="content"><div className="study-intro"><div className="study-symbol">{isQuestions?<ClipboardList size={27}/>:<BrainCircuit size={27}/>}</div><div><h2>{isQuestions?"Create Level 4 practice questions":"Make your notes easier to understand"}</h2><p>{isQuestions?"Generate questions that test application, analysis and problem-solving.":"Paste your lecture notes to receive a clear, student-friendly explanation."}</p></div></div>
    <div className="two-col study-layout"><section className="panel"><form className="stack" onSubmit={e=>{e.preventDefault();p.runStudy(isQuestions?"questions":"simplify");}}><label>Paste your notes or lecture content<textarea rows="12" value={p.studyText} onChange={e=>p.setStudyText(e.target.value)} placeholder="Paste the text from your lecture slides, notes or handout here..."/></label><label className="file-picker compact"><FileText/><b>{p.studyFile?.name||"Or choose a text file"}</b><span>Text file supported in this starter version</span><input type="file" accept=".txt,.pdf,.doc,.docx" onChange={e=>p.setStudyFile(e.target.files?.[0]||null)}/></label>
      {isQuestions&&<div className="form-row"><label>Question level<select value={p.level} onChange={e=>p.setLevel(e.target.value)}><option value="4">Level 4 – Application and analysis</option><option value="3">Level 3 – Application</option></select></label><label>Number of questions<select value={p.questionCount} onChange={e=>p.setQuestionCount(e.target.value)}><option>5</option><option>10</option><option>15</option><option>20</option></select></label></div>}
      {isQuestions&&<label>Question format<select value={p.questionType} onChange={e=>p.setQuestionType(e.target.value)}><option>Mixed questions</option><option>Multiple choice</option><option>Short answer</option><option>Essay and scenario-based</option></select></label>}
      <button className="primary-btn" disabled={p.studyBusy}>{p.studyBusy?<Loader2 className="spin"/>:<Sparkles size={17}/>} {p.studyBusy?"Preparing your study material":isQuestions?"Generate questions":"Simplify my notes"}</button>
      <p className="tiny-note">AI output should be checked against your lecturer's notes and course requirements.</p></form></section>
      <section className="panel result-panel"><div className="panel-title"><Sparkles/><div><h3>{isQuestions?"Your practice questions":"Simplified explanation"}</h3><p>Generated study support will appear here.</p></div></div>{p.studyBusy?<div className="loading"><Loader2 className="spin"/> Working on your material...</div>:p.studyResult?<div className="result-text">{p.studyResult}</div>:<div className="result-placeholder"><BrainCircuit size={36}/><b>Ready when you are</b><p>Enter your notes and select the button to begin.</p></div>}</section></div>
  </div>;
}
function AdminPage(p) {
  return <div className="content"><div className="admin-banner"><ShieldCheck size={25}/><div><b>Administrator workspace</b><p>Publish and manage the official course library for your college.</p></div></div>
    <div className="two-col"><section className="panel"><div className="panel-title"><Plus/><div><h3>Publish a material</h3><p>Add a course resource or past examination paper.</p></div></div><form className="stack" onSubmit={p.adminPublish}><label>Material category<select value={p.adminType} onChange={e=>p.setAdminType(e.target.value)}><option value="resource">Course resource</option><option value="past">Past question paper</option></select></label><label>Title<input required value={p.adminTitle} onChange={e=>p.setAdminTitle(e.target.value)} placeholder="e.g. Mathematics lecture notes"/></label><label>Course / subject<input value={p.adminCourse} onChange={e=>p.setAdminCourse(e.target.value)} placeholder="e.g. Mathematics"/></label>{p.adminType==="past"&&<label>Year<input value={p.adminYear} onChange={e=>p.setAdminYear(e.target.value)} placeholder="e.g. 2024"/></label>}<label className="file-picker"><UploadCloud/><b>{p.adminFile?.name||"Choose PDF or Word document"}</b><span>PDF, DOC, DOCX, PPT, PPTX · Maximum 30 MB</span><input type="file" accept=".pdf,.doc,.docx,.ppt,.pptx" onChange={e=>p.setAdminFile(e.target.files?.[0]||null)}/></label><button className="primary-btn" disabled={p.adminBusy}>{p.adminBusy?<Loader2 className="spin"/>:<UploadCloud size={17}/>}Publish material</button></form></section>
    <section className="panel"><div className="panel-title"><LayoutDashboard/><div><h3>Library summary</h3><p>Current materials available to students.</p></div></div><div className="admin-counts"><div><b>{p.uploads.length}</b><span>Student uploads</span></div><div><b>{p.resources.length}</b><span>Course resources</span></div><div><b>{p.pastPapers.length}</b><span>Past papers</span></div></div><div className="notice-box"><AlertCircle size={18}/><p>To grant administrator access, follow the instructions in the project README. Do not make every student an administrator.</p></div></section></div>
  </div>;
}

export default App;