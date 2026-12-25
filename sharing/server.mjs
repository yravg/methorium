import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const email = value => typeof value === 'string' && value.length <= 254 && /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(value) ? value.toLowerCase() : '';
const types = {js:'text/javascript',css:'text/css',json:'application/json',wav:'audio/wav',mp3:'audio/mpeg',svg:'image/svg+xml',png:'image/png',webp:'image/webp'};

// Trust only Tailscale Serve on this single-user host, never a LAN listener or Funnel.
export function app({owner,host,store,root}) {
  if (!email(owner) || !host) throw Error('Owner and host required');
  owner = email(owner);
  const db = new DatabaseSync(store);
  db.exec(`CREATE TABLE IF NOT EXISTS members(login TEXT PRIMARY KEY,role TEXT,lastSeen TEXT);
    CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY,author TEXT,kind TEXT,message TEXT,context TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP,resolved INTEGER DEFAULT 0)`);
  const roleOf = login => login === owner ? 'Owner' : db.prepare('SELECT role FROM members WHERE login=?').get(login)?.role;
  const server = createServer(async (req,res) => {
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    const send = (status,data,type='application/json') => {
      res.writeHead(status,{'Content-Type':type});
      res.end(type==='application/json'?JSON.stringify(data):data);
    };
    const deny = () => send(403,'Methorium | Access restricted. Ask the owner to add your Tailscale sign-in email in People & Access.','text/plain');
    try {
      const login = email(req.headers['tailscale-user-login']);
      if(req.headers.host!==host || !login || !roleOf(login)) return deny();
      const route = new URL(req.url,`https://${host}`).pathname;
      const role = roleOf(login);
      if(req.method==='GET' || req.method==='HEAD') {
        if(route==='/api/me') {
          db.prepare('UPDATE members SET lastSeen=CURRENT_TIMESTAMP WHERE login=?').run(login);
          return send(200,{login,role});
        }
        if(route==='/api/people') return role==='Owner' ? send(200,[{login:owner,role},...db.prepare('SELECT * FROM members ORDER BY login').all()]) : deny();
        if(route==='/api/feedback') return send(200,db.prepare(`SELECT * FROM notes ${role==='Engineer'?'WHERE author=?':''} ORDER BY id DESC LIMIT 100`).all(...(role==='Engineer'?[login]:[])));
        if(route==='/' || route==='/index.html') {
          const html = readFileSync(join(root,'index.html'),'utf8');
          return send(200,html.replace('</body>','<script type="module" src="/team.js"></script></body>'),'text/html; charset=utf-8');
        }
        if(route==='/team.js') return send(200,readFileSync(new URL('./team.js',import.meta.url)),types.js);
        const ext=route.split('.').at(-1);
        if(/^\/(assets|vo)\/[\w./-]+$/.test(route) && !route.includes('..') && Object.hasOwn(types,ext)) return send(200,readFileSync(join(root,route)),types[ext]);
        return send(404,'Not found');
      }
      if(req.method!=='POST'|| req.headers.origin!==`https://${host}` || req.headers['content-type']!=='application/json') return deny();
      let raw=''; req.setEncoding('utf8');
      for await(const chunk of req){raw+=chunk;if(raw.length>8192)return send(413,'Too large');}
      const body=JSON.parse(raw);
      const current=roleOf(login);
      if(!current) return deny();
      if(route==='/api/people') {
        if(current!=='Owner') return deny();
        const id=email(body.login);
        if(!id || id===owner || !['Engineer','Reviewer','Remove'].includes(body.role))return send(400,'Invalid member');
        if(body.role==='Remove') db.prepare('DELETE FROM members WHERE login=?').run(id);
        else db.prepare('INSERT INTO members(login,role) VALUES(?,?) ON CONFLICT(login) DO UPDATE SET role=excluded.role').run(id,body.role);
      } else if(route==='/api/feedback') {
        const {kind,message,context=''}=body;
        if(!['Issue','Suggestion','Question'].includes(kind)||typeof message!=='string'||!message.trim()||message.length>2000||typeof context!=='string'||context.length>240)return send(400,'Invalid feedback');
        if(db.prepare("SELECT count(*) AS n FROM notes WHERE author=? AND created>=datetime('now','-1 minute')").get(login).n>=10)return send(429,'Try again in a minute');
        db.prepare('INSERT INTO notes(author,kind,message,context) VALUES(?,?,?,?)').run(login,kind,message.trim(),context);
      } else if(route==='/api/resolve') {
        if(current==='Engineer') return deny();
        if(!Number.isSafeInteger(body.id)||typeof body.resolved!=='boolean')return send(400,'Invalid status');
        if(!db.prepare('UPDATE notes SET resolved=? WHERE id=?').run(Number(body.resolved),body.id).changes)return send(404,'Missing note');
      } else return send(404,'Not found');
      send(200,{ok:true});
    } catch(e) {send(e.code==='ENOENT'?404:e instanceof SyntaxError?400:500,'Request failed');}
  });
  server.on('close',()=>db.close());
  return server;
}
if(process.argv[1]===fileURLToPath(import.meta.url)) {
  process.umask(0o077);
  app({owner:process.env.OWNER,host:process.env.SITE,store:'team.sqlite',root:'dist'}).listen(33136,'127.0.0.1');
}
