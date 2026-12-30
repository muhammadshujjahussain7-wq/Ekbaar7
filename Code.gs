// EkBaar server. In a Google Sheet: Extensions > Apps Script > paste > Deploy > Web app (Execute as: Me, Access: Anyone)
const CLIENT_ID='464740738969-a3jevosafqks22mrsc3uohh8bb1uu9dg.apps.googleusercontent.com';
const ADMIN_USER='muhammadshujja7';
const ADMIN_PASS='3211234321'; // CHANGE to a strong password before going live
const FREE=300,COST=70,WEEK=6048e5;
const db=PropertiesService.getScriptProperties(),cache=CacheService.getScriptCache();
function doPost(e){
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  try{return reply(handle(JSON.parse(e.postData.contents)))}
  catch(err){return reply({error:err.message})}
  finally{lock.releaseLock()}
}
function reply(o){return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON)}
function handle(q){
  if(q.action==='login'){ // Continue with Google
    const t=JSON.parse(UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?access_token='+encodeURIComponent(q.token)).getContentText());
    if(t.aud!==CLIENT_ID||String(t.email_verified)!=='true')throw new Error('Google sign-in not verified');
    const em=t.email.toLowerCase();
    if(!db.getProperty('U_'+em)){save(em,user(em));log('(Google)',em)}
    return{session:newSession(em),email:em};
  }
  if(q.action==='register'){
    const name=String(q.user),em=String(q.email).trim().toLowerCase();
    if(!/^[a-z0-9_.-]{3,30}$/.test(name)||name===ADMIN_USER)throw new Error('Choose another username (3-30 letters or numbers, no spaces).');
    if(!/^\S+@\S+\.\S+$/.test(em))throw new Error('Enter a valid email address.');
    if(db.getProperty('N_'+name))throw new Error('That username is already registered.');
    if(db.getProperty('U_'+em))throw new Error('This Gmail is already registered.');
    const salt=Utilities.getUuid();
    db.setProperty('N_'+name,JSON.stringify({email:em,salt:salt,hash:sha(salt+q.key)}));
    save(em,user(em));log(name,em);
    return{session:newSession(em),email:em};
  }
  if(q.action==='signin'){
    const name=String(q.user),k='f_'+name,n=Number(cache.get(k))||0;
    if(n>=5)throw new Error('Too many tries. Wait 15 minutes.');
    const a=JSON.parse(db.getProperty('N_'+name)||'null');
    if(!a)throw new Error('You are not registered. Please create an account.');
    if(a.hash!==sha(a.salt+q.key)){cache.put(k,String(n+1),900);throw new Error('Wrong password.')}
    return{session:newSession(a.email),email:a.email};
  }
  if(q.action==='adminLogin'){
    const n=Number(cache.get('fails'))||0;
    if(n>=5)throw new Error('Too many tries. Wait 15 minutes.');
    if(String(q.user).toLowerCase()!==ADMIN_USER||q.pass!==ADMIN_PASS){cache.put('fails',String(n+1),900);throw new Error('Wrong username or password.')}
    return{session:newSession('admin:')};
  }
  const email=db.getProperty('S_'+q.session);
  if(!email)throw new Error('Please sign in again');
  if(q.action==='activate'){
    if(email!=='admin:')throw new Error('Admin only');
    const target=String(q.email).trim().toLowerCase();
    if(!db.getProperty('U_'+target))throw new Error('This Gmail is not added.');
    const u=user(target),d=new Date(Math.max(Date.now(),u.until)),day=d.getDate();
    d.setMonth(d.getMonth()+1);if(d.getDate()!==day)d.setDate(0);
    d.setHours(23,59,59,0);u.until=d.getTime();save(target,u);return{until:u.until};
  }
  const u=user(email),admin=email==='admin:',pro=admin||u.until>Date.now();
  if(q.action==='spend'&&!pro)u.left=Math.max(0,u.left-COST);
  save(email,u);
  return{admin:admin,pro:pro,until:u.until,left:u.left,next:u.start+WEEK};
}
function newSession(email){const s=Utilities.getUuid();db.setProperty('S_'+s,email);return s}
function sha(t){return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,t))}
function log(name,email){const s=SpreadsheetApp.getActive();if(s)s.getSheets()[0].appendRow([new Date(),name,"'"+email])}
function user(email){const u=JSON.parse(db.getProperty('U_'+email)||'{"until":0,"left":300,"start":0}');if(Date.now()-u.start>=WEEK){u.left=FREE;u.start=Date.now()}return u}
function save(email,u){db.setProperty('U_'+email,JSON.stringify(u))}
