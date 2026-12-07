// API, almacenamiento JSON y servicio de la app React compilada.
const http=require("http"),fs=require("fs"),path=require("path"),crypto=require("crypto");
const {parsePhoneNumberFromString}=require("libphonenumber-js");
const {createClient}=require("@supabase/supabase-js");
require("dotenv").config({path:path.join(__dirname,".env")});
const nodemailer=require("nodemailer");
const PORT=+process.env.PORT||3000,WA=process.env.WHATSAPP||"573000000000";
const APP_URL=(process.env.APP_URL||process.env.RENDER_EXTERNAL_URL||"http://localhost:3000").replace(/\/+$/,"");
const SUPABASE_URL=String(process.env.SUPABASE_URL||"").replace(/\/+$/,"");
const SUPABASE_SERVICE_ROLE_KEY=String(process.env.SUPABASE_SERVICE_ROLE_KEY||"");
if(Boolean(SUPABASE_URL)!==Boolean(SUPABASE_SERVICE_ROLE_KEY))throw new Error("Configura SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY juntos.");
const supabase=SUPABASE_URL?createClient(SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}}):null;
const DATA=path.join(__dirname,"data"),DB=path.join(DATA,"db.json"),UP=path.join(DATA,"uploads"),DIST=path.join(__dirname,"dist");
fs.mkdirSync(UP,{recursive:true});
const uid=()=>crypto.randomUUID(),pad=n=>String(n).padStart(2,"0");
const hash=(p,s=crypto.randomBytes(16).toString("hex"))=>s+":"+crypto.scryptSync(String(p),s,32).toString("hex");
const check=(p,h)=>{const[s,x]=h.split(":"),y=hash(p,s).split(":")[1];return crypto.timingSafeEqual(Buffer.from(x),Buffer.from(y))};
let db,saveQueue=Promise.resolve();
async function save(){
  if(supabase){
    const state=JSON.parse(JSON.stringify(db));
    const write=saveQueue.then(()=>supabase.from("app_state").upsert({id:1,state,updated_at:new Date().toISOString()}));
    saveQueue=write.catch(()=>{});
    const{error}=await write;
    if(error)throw new Error("No se pudieron guardar los datos en Supabase: "+error.message);
    return;
  }
  fs.writeFileSync(DB+".tmp",JSON.stringify(db));fs.renameSync(DB+".tmp",DB);
}
function initialDb(){
  const localDefaults=!supabase&&process.env.NODE_ENV!=="production";
  const email=String(process.env.ADMIN_EMAIL||(localDefaults?"admin@lumi.com":"")).trim().toLowerCase();
  const password=String(process.env.ADMIN_PASSWORD||(localDefaults?"admin1234":""));
  if(!email||!password)throw new Error("Configura ADMIN_EMAIL y ADMIN_PASSWORD para crear la cuenta administradora inicial.");
  if(!localDefaults&&password.length<12)throw new Error("ADMIN_PASSWORD debe tener al menos 12 caracteres.");
  const id=uid();
  return{users:[{id,name:"Administradora",email,role:"admin",pass:hash(password)}],
    techs:[{id:uid(),user_id:id,name:"Administradora",active:true}],
    services:[["Manicure tradicional",45,35000],["Semipermanente",60,50000],["Acrílico",120,110000],["Gel / Polygel",105,95000],["Pedicura spa",60,60000],["Retiro de producto",30,20000]].map(([name,minutes,price])=>({id:uid(),name,minutes,price,active:true})),
    appointments:[],gallery:[],password_resets:[]};
}
async function loadDb(){
  if(supabase){
    const{data,error}=await supabase.from("app_state").select("state").eq("id",1).maybeSingle();
    if(error)throw new Error("No se pudo leer app_state en Supabase: "+error.message);
    if(data?.state)db=data.state;
    else{db=initialDb();await save()}
  }else if(fs.existsSync(DB))db=JSON.parse(fs.readFileSync(DB,"utf8"));
  else{
    db=initialDb();await save();
    if(!supabase&&process.env.NODE_ENV!=="production"&&!process.env.ADMIN_EMAIL&&!process.env.ADMIN_PASSWORD)console.log("\nPRIMERA VEZ -> usuario: admin@lumi.com  contraseña: admin1234  (cámbiala en el panel)\n");
    else console.log("Cuenta administradora inicial creada para "+db.users[0].email);
  }
  if(!db||!Array.isArray(db.users)||!Array.isArray(db.techs)||!Array.isArray(db.services)||!Array.isArray(db.appointments)||!Array.isArray(db.gallery))throw new Error("La estructura de datos no es válida.");
  if(!Array.isArray(db.password_resets))db.password_resets=[];
}
async function storeImage(file,buffer,contentType){
  if(!supabase){fs.writeFileSync(path.join(UP,file),buffer);return"/uploads/"+file}
  const{error}=await supabase.storage.from("gallery").upload(file,buffer,{contentType,upsert:false});
  if(error)throw new Error("No se pudo guardar la imagen: "+error.message);
  return supabase.storage.from("gallery").getPublicUrl(file).data.publicUrl;
}
async function removeImage(file){
  if(!supabase){fs.rmSync(path.join(UP,path.basename(file)),{force:true});return}
  const{error}=await supabase.storage.from("gallery").remove([file]);
  if(error)throw new Error("No se pudo eliminar la imagen: "+error.message);
}
const ses=new Map(),rl=new Map();
const limited=(k,max,win)=>{const n=Date.now(),a=(rl.get(k)||[]).filter(t=>n-t<win);a.push(n);rl.set(k,a);return a.length>max};
const send=(r,c,d,h={})=>{r.writeHead(c,{"Content-Type":"application/json","X-Content-Type-Options":"nosniff",...h});r.end(JSON.stringify(d))};
const readBody=req=>new Promise((ok,no)=>{let n=0;const b=[];req.on("data",c=>{n+=c.length;if(n>5e6){no(new Error("grande"));req.destroy()}else b.push(c)});
  req.on("end",()=>{try{ok(b.length?JSON.parse(Buffer.concat(b)):{})}catch(e){no(new Error("json"))}});req.on("error",no)});
const me=req=>{const m=/(?:^|; )sid=([a-f0-9]+)/.exec(req.headers.cookie||""),s=m&&ses.get(m[1]);
  if(!s||s.exp<Date.now())return null;return db.users.find(u=>u.id===s.uid&&u.active!==false)||null};
const myTech=u=>db.techs.find(t=>t.user_id===u.id);
const bog=ms=>new Date(ms-5*36e5);
const smtpConfig=()=>{const host=String(process.env.SMTP_HOST||"").trim(),port=Number(process.env.SMTP_PORT||587),
  user=String(process.env.SMTP_USER||"").trim(),pass=process.env.SMTP_PASS||"",from=String(process.env.SMTP_FROM||"").trim();
  const missing=[];if(!host)missing.push("SMTP_HOST");if(!user)missing.push("SMTP_USER");if(!pass)missing.push("SMTP_PASS");if(!from)missing.push("SMTP_FROM");
  if(missing.length)return{error:`Completa ${missing.join(", ")} en el archivo .env.`};
  if(!Number.isInteger(port)||port<1||port>65535)return{error:"SMTP_PORT debe ser un puerto válido."};
  return{host,port,user,pass,from,secure:String(process.env.SMTP_SECURE||"").toLowerCase()==="true"}};
const resetUrl=token=>{const target=new URL(APP_URL);if(!["http:","https:"].includes(target.protocol)||process.env.NODE_ENV==="production"&&target.protocol!=="https:")throw new Error("APP_URL debe ser una dirección HTTPS pública en producción.");return target.origin+"/reset-password?token="+encodeURIComponent(token)};
function slotErr(s,mins){const n=Date.now();if(!(s>n+2*36e5&&s<n+60*864e5))return"Fecha no disponible (mínimo 2 horas de anticipación, máximo 60 días).";
  const b=bog(s),m=b.getUTCHours()*60+b.getUTCMinutes(),e=m+mins;
  if(b.getUTCDay()===0||m<540||e>1080||m%60||(m<840&&e>780))return"Horario fuera de atención (lun-sáb 9:00-18:00, almuerzo 13:00-14:00).";return null}
const taken=(tid,s,e)=>db.appointments.some(a=>a.tech_id===tid&&a.status!=="cancelled"&&a.s<e&&a.e>s);
const STAT=["pending","confirmed","completed","no_show","cancelled"];
const num=(v,min,max)=>Number.isFinite(+v)&&+v>=min&&+v<=max;
async function api(req,res,u){
  const p=u.pathname,m=req.method,user=me(req),ip=req.socket.remoteAddress;
  const b=(m==="GET"||m==="HEAD")?{}:await readBody(req),bad=(t,c=400)=>send(res,c,{error:t});
  const admin=user&&user.role==="admin",all=!!u.searchParams.get("all")&&admin;
  if(m==="GET"&&p==="/api/config")return send(res,200,{whatsapp:WA});
  if(m==="GET"&&p==="/api/services")return send(res,200,db.services.filter(s=>all||s.active));
  if(m==="GET"&&p==="/api/techs")return send(res,200,db.techs.filter(t=>all||t.active).map(t=>({id:t.id,name:t.name,active:t.active,email:all?db.users.find(x=>x.id===t.user_id)?.email:undefined})));
  if(m==="GET"&&p==="/api/gallery")return send(res,200,db.gallery);
  if(m==="GET"&&p==="/api/busy"){const d=u.searchParams.get("date")||"",s=Date.parse(d+"T00:00:00-05:00");
    if(!/^\d{4}-\d\d-\d\d$/.test(d)||isNaN(s))return bad("Fecha inválida");
    return send(res,200,db.appointments.filter(a=>a.status!=="cancelled"&&a.s<s+864e5&&a.e>s).map(a=>({tech_id:a.tech_id,s:a.s,e:a.e})))}
  if(m==="POST"&&p==="/api/forgot-password"){
    if(limited("forgot"+ip,5,15*60e3))return bad("Demasiadas solicitudes. Intenta de nuevo más tarde.",429);
    const email=String(b.email||"").trim().toLowerCase();
    if(email.length>254||!/^\S+@\S+\.\S+$/.test(email))return bad("Ingresa un correo válido.");
    const smtp=smtpConfig();if(smtp.error)return bad(smtp.error,503);
    try{resetUrl("validation")}catch(e){return bad(e.message,503)}
    const account=db.users.find(x=>x.email===email&&x.active!==false),message="Si el correo corresponde a una cuenta activa, recibirás instrucciones para recuperar el acceso.";
    if(!account)return send(res,202,{message});
    const token=crypto.randomBytes(32).toString("hex"),tokenHash=crypto.createHash("sha256").update(token).digest("hex");
    db.password_resets=db.password_resets.filter(x=>x.expires_at>Date.now()&&x.user_id!==account.id);
    db.password_resets.push({id:uid(),user_id:account.id,token_hash:tokenHash,expires_at:Date.now()+30*60e3});await save();
    const transporter=nodemailer.createTransport({host:smtp.host,port:smtp.port,secure:smtp.secure,auth:{user:smtp.user,pass:smtp.pass},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000});
    const recoveryLink=resetUrl(token);
    transporter.sendMail({from:smtp.from,to:account.email,subject:"Recupera el acceso a Lumi Nails",
      text:`Recibimos una solicitud para cambiar la contraseña de tu cuenta. Usa este enlace antes de 30 minutos: ${recoveryLink}\n\nSi no solicitaste este cambio, ignora este correo.`,
      html:`<p>Recibimos una solicitud para cambiar la contraseña de tu cuenta.</p><p><a href="${recoveryLink}">Crear una nueva contraseña</a></p><p>El enlace vence en 30 minutos. Si no solicitaste este cambio, ignora este correo.</p>`})
      .then(()=>transporter.close(),async e=>{
        transporter.close();db.password_resets=db.password_resets.filter(x=>x.token_hash!==tokenHash);
        try{await save()}catch(cleanupError){console.error("No se pudo invalidar el enlace de recuperación fallido:",cleanupError.message)}
        console.error("No se pudo enviar el correo de recuperación:",e.message);
      });
    return send(res,202,{message});
  }
  if(m==="POST"&&p==="/api/reset-password"){
    if(limited("reset"+ip,10,15*60e3))return bad("Demasiados intentos. Intenta de nuevo más tarde.",429);
    const token=String(b.token||""),password=String(b.password||"");
    if(!/^[a-f0-9]{64}$/i.test(token))return bad("El enlace no es válido o ya venció. Solicita uno nuevo.",400);
    if(password.length<8||password.length>128)return bad("La contraseña debe tener entre 8 y 128 caracteres.");
    const tokenHash=crypto.createHash("sha256").update(token).digest("hex"),reset=db.password_resets.find(x=>x.token_hash===tokenHash&&x.expires_at>Date.now());
    if(!reset)return bad("El enlace no es válido o ya venció. Solicita uno nuevo.",400);
    const account=db.users.find(x=>x.id===reset.user_id&&x.active!==false);
    if(!account){db.password_resets=db.password_resets.filter(x=>x.token_hash!==tokenHash);await save();return bad("El enlace no es válido o ya venció. Solicita uno nuevo.",400)}
    account.pass=hash(password);db.password_resets=db.password_resets.filter(x=>x.user_id!==account.id);
    for(const [key,session] of ses)if(session.uid===account.id)ses.delete(key);
    await save();return send(res,200,{ok:true});
  }
  if(m==="POST"&&p==="/api/book"){
    if(limited("b"+ip,12,36e5))return bad("Demasiados intentos, intenta más tarde.",429);
    const sv=db.services.find(s=>s.id===b.service_id&&s.active),s=Date.parse(b.start);
    if(!sv)return bad("Selecciona un servicio disponible.");
    if(!Number.isFinite(s))return bad("Selecciona una fecha y hora válidas.");
    const name=typeof b.name==="string"?b.name.trim():"",phoneInput=typeof b.phone==="string"?b.phone.trim():"",
      parsedPhone=parsePhoneNumberFromString(phoneInput),rawNotes=typeof b.notes==="string"?b.notes:"",notes=rawNotes.trim();
    if(name.length<2||name.length>80||!/^(?=.*\p{L})[\p{L}\p{M}\s.'’-]+$/u.test(name))return bad("El nombre debe tener entre 2 y 80 caracteres y contener solo letras.");
    if(phoneInput.length>25||!parsedPhone||!parsedPhone.isValid())return bad("Selecciona el país e ingresa un número de WhatsApp válido.");
    const phone=parsedPhone.number;
    if(b.notes!==undefined&&b.notes!==null&&typeof b.notes!=="string")return bad("Las notas deben ser texto.");
    if(rawNotes.length>300)return bad("Las notas no pueden superar 300 caracteres.");
    const err=slotErr(s,sv.minutes);if(err)return bad(err);const e=s+sv.minutes*6e4;
    let t=b.tech_id?db.techs.find(x=>x.id===b.tech_id&&x.active):null;
    if(b.tech_id&&!t)return bad("Manicurista no válida");
    if(!t){const c=db.techs.filter(x=>x.active&&!taken(x.id,s,e));t=c[Math.floor(Math.random()*c.length)]}
    if(!t||taken(t.id,s,e))return bad("Ese horario se acaba de ocupar. Elige otro.",409);
    const a={id:uid(),tech_id:t.id,service_id:sv.id,s,e,client_name:name,client_phone:phone,notes,status:"pending",created:Date.now()};
    db.appointments.push(a);await save();return send(res,200,{id:a.id,tech:t.name,service:sv.name})}
  if(m==="POST"&&p==="/api/login"){
    if(limited("l"+ip,10,9e5))return bad("Demasiados intentos. Espera unos minutos.",429);
    const x=db.users.find(v=>v.email===String(b.email||"").trim().toLowerCase());
    if(!x||x.active===false||!check(b.password||"",x.pass))return bad("Correo o contraseña incorrectos",401);
    const t=crypto.randomBytes(24).toString("hex");ses.set(t,{uid:x.id,exp:Date.now()+7*864e5});
    return send(res,200,{ok:true},{"Set-Cookie":`sid=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800`})}
  if(m==="POST"&&p==="/api/logout"){const k=/sid=([a-f0-9]+)/.exec(req.headers.cookie||"");if(k)ses.delete(k[1]);return send(res,200,{ok:true},{"Set-Cookie":"sid=; Path=/; Max-Age=0"})}
  if(!user)return bad("No autorizado",401);
  const mine=myTech(user),can=a=>admin||a.tech_id===mine?.id;
  if(m==="GET"&&p==="/api/me")return send(res,200,{id:user.id,name:user.name,email:user.email,role:user.role,tech_id:mine?.id});
  if(m==="GET"&&p==="/api/appointments")return send(res,200,db.appointments.filter(can).sort((a,c)=>a.s-c.s).map(a=>({...a,service:db.services.find(s=>s.id===a.service_id)?.name,tech:db.techs.find(x=>x.id===a.tech_id)?.name})));
  let r;
  if((r=/^\/api\/appointments\/([\w-]+)$/.exec(p))){const a=db.appointments.find(x=>x.id===r[1]);
    if(!a)return bad("No existe",404);if(!can(a))return bad("Sin permiso",403);
    if(m==="PATCH"){if(a.status==="blocked"||!STAT.includes(b.status))return bad("Estado inválido");a.status=b.status;await save();return send(res,200,a)}
    if(m==="DELETE"){if(!admin&&a.status!=="blocked")return bad("Sin permiso",403);db.appointments=db.appointments.filter(x=>x!==a);await save();return send(res,200,{ok:true})}}
  if(m==="POST"&&p==="/api/blocks"){const tid=admin&&b.tech_id?b.tech_id:mine?.id,s=Date.parse(`${b.date}T${pad(+b.hour)}:00:00-05:00`);
    if(!tid||isNaN(s)||!num(b.hour,0,23))return bad("Datos inválidos");if(taken(tid,s,s+36e5))return bad("Ese horario ya está ocupado",409);
    db.appointments.push({id:uid(),tech_id:tid,s,e:s+36e5,status:"blocked",created:Date.now()});await save();return send(res,200,{ok:true})}
  if(m==="POST"&&p==="/api/password"){if(String(b.new||"").length<8)return bad("La nueva contraseña debe tener mínimo 8 caracteres");if(!check(b.old||"",user.pass))return bad("La contraseña actual es incorrecta");user.pass=hash(b.new);db.password_resets=db.password_resets.filter(x=>x.user_id!==user.id);await save();return send(res,200,{ok:true})}
  if(m==="POST"&&p==="/api/gallery"){const x=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(b.image||"");
    if(!x)return bad("Imagen no válida (PNG, JPG o WEBP)");const buf=Buffer.from(x[2],"base64");if(buf.length>3e6)return bad("Máximo 3 MB");
    const f=uid()+"."+(x[1]==="jpeg"?"jpg":x[1]),contentType=x[1]==="jpeg"?"image/jpeg":"image/"+x[1],url=await storeImage(f,buf,contentType);
    const image={id:uid(),title:String(b.title||"").slice(0,60),url,file:f};db.gallery.push(image);
    try{await save()}catch(e){db.gallery=db.gallery.filter(g=>g.id!==image.id);try{await removeImage(f)}catch(cleanupError){console.error("No se pudo limpiar la imagen subida:",cleanupError.message)}throw e}
    return send(res,200,{ok:true})}
  if(!admin)return bad("Solo la administradora puede hacer esto",403);
  if((r=/^\/api\/gallery\/([\w-]+)$/.exec(p))&&m==="DELETE"){const g=db.gallery.find(x=>x.id===r[1]);if(g){const previous=db.gallery;db.gallery=db.gallery.filter(x=>x!==g);await save();
    try{await removeImage(g.file)}catch(e){db.gallery=previous;try{await save()}catch(restoreError){console.error("No se pudo restaurar la galería después del error:",restoreError.message)}throw e}}
    return send(res,200,{ok:true})}
  if(m==="POST"&&p==="/api/services"||(r=/^\/api\/services\/([\w-]+)$/.exec(p))&&m==="PUT"){
    if(String(b.name||"").trim().length<2||!num(b.minutes,15,480)||!num(b.price,0,1e8))return bad("Revisa nombre, minutos (15-480) y precio");
    const s=r?db.services.find(x=>x.id===r[1]):{id:uid()};if(!s)return bad("No existe",404);
    Object.assign(s,{name:b.name.trim(),minutes:Math.round(+b.minutes),price:Math.round(+b.price),active:b.active!==false});if(!r)db.services.push(s);await save();return send(res,200,s)}
  if(m==="POST"&&p==="/api/techs"){const email=String(b.email||"").trim().toLowerCase();
    if(String(b.name||"").trim().length<2||!/^\S+@\S+\.\S+$/.test(email)||String(b.password||"").length<8)return bad("Nombre, correo válido y contraseña de 8+ caracteres");
    if(db.users.some(x=>x.email===email))return bad("Ese correo ya existe",409);
    const id=uid();db.users.push({id,name:b.name.trim(),email,role:"tech",pass:hash(b.password)});db.techs.push({id:uid(),user_id:id,name:b.name.trim(),active:true});await save();return send(res,200,{ok:true})}
  if((r=/^\/api\/techs\/([\w-]+)$/.exec(p))&&m==="PATCH"){const t=db.techs.find(x=>x.id===r[1]),x=t&&db.users.find(v=>v.id===t.user_id);if(!t)return bad("No existe",404);
    if(b.name!==undefined){const name=String(b.name).trim();if(name.length<2||name.length>80)return bad("El nombre debe tener entre 2 y 80 caracteres");t.name=name;if(x)x.name=name}
    if(typeof b.active==="boolean"&&x.role!=="admin"){t.active=b.active;x.active=b.active}
    if(b.password){if(String(b.password).length<8)return bad("Mínimo 8 caracteres");x.pass=hash(b.password)}await save();return send(res,200,{ok:true})}
  return bad("No encontrado",404)}
const MIME={".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".svg":"image/svg+xml",".ico":"image/x-icon"};
function serve(req,res,u){let f;
  if(u.pathname.startsWith("/uploads/"))f=path.join(UP,path.basename(u.pathname));
  else{f=path.join(DIST,path.normalize(decodeURIComponent(u.pathname)));if(!f.startsWith(DIST)||!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(DIST,"index.html")}
  if(!fs.existsSync(f)){res.writeHead(404,{"Content-Type":"text/plain; charset=utf-8"});return res.end("Falta compilar la app: ejecuta npm run build")}
  res.writeHead(200,{"Content-Type":MIME[path.extname(f)]||"application/octet-stream","X-Content-Type-Options":"nosniff"});fs.createReadStream(f).pipe(res)}
async function start(){
  try{
    await loadDb();
    http.createServer(async(req,res)=>{try{const u=new URL(req.url,"http://x");if(u.pathname.startsWith("/api/"))await api(req,res,u);else serve(req,res,u)}
      catch(e){console.error("Error al procesar solicitud:",e.message);if(!res.headersSent)send(res,400,{error:e.message==="grande"?"Archivo muy grande":"Solicitud inválida"});else res.end()}})
     .listen(PORT,()=>console.log("Lumi Nails funcionando en http://localhost:"+PORT));
  }catch(e){console.error("No se pudo iniciar Lumi Nails:",e.message);process.exitCode=1}
}
start();
