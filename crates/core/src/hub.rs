//! 手柄服务。两个监听：
//! - 局域网端口：只提供手机手柄页 `/` 和手柄连接 `/pad`；开着的游戏有课堂笔记时，加一份只读的 `/notes.json`。别的都是 404；
//! - 本机端口（只绑 127.0.0.1）：游戏连接 `/game?token=…`，令牌每次启动游戏都换。
//! 全部是阻塞读，没有轮询；没人连接时不占 CPU。
use crate::Lang;
use base64::Engine;
use serde_json::{json, Value};
use sha1::{Digest, Sha1};
use std::{
    collections::BTreeMap,
    io::{ErrorKind, Read, Write},
    net::{IpAddr, Ipv4Addr, SocketAddr, TcpListener, TcpStream},
    sync::{atomic::{AtomicUsize, Ordering}, Arc, Mutex, MutexGuard},
    thread,
    time::{Duration, Instant},
};

const MAX_PLAYERS: u8 = 8;
const MAX_CONNS: usize = 40;
const STALE: Duration = Duration::from_millis(1500); // 突然没消息就先松开按键
const DROP: Duration = Duration::from_secs(5); // 再久算掉线
const KEEP: Duration = Duration::from_secs(120); // 掉线后保留位置
const COLORS: [&str; 8] = ["#E5484D", "#2F6FED", "#1F9D55", "#F2B705", "#8E4EC6", "#F2711C", "#12A5B8", "#E64FA0"];

#[derive(Debug)]
pub enum HubEvent {
    Players,
    Nav(&'static str),
    GameConnected,
    GameGone,
    State(Value),
    Test(Value),
    Shell(String), // 游戏页里按了 Esc、要全屏
}
type OnEvent = Arc<dyn Fn(HubEvent) + Send + Sync>;

#[derive(Clone)]
struct Out(Arc<Mutex<TcpStream>>);
impl Out {
    fn frame(&self, op: u8, data: &[u8]) {
        let mut f = vec![0x80 | op];
        match data.len() {
            n if n < 126 => f.push(n as u8),
            n if n < 65536 => { f.push(126); f.extend((n as u16).to_be_bytes()); }
            n => { f.push(127); f.extend((n as u64).to_be_bytes()); }
        }
        f.extend(data);
        let s = &mut *self.0.lock().unwrap();
        if s.write_all(&f).is_err() {
            let _ = s.shutdown(std::net::Shutdown::Both); // 读线程随后会收尾
        }
    }
    fn send(&self, v: &Value) {
        self.frame(1, v.to_string().as_bytes());
    }
    fn close(&self, code: u16) {
        self.frame(8, &code.to_be_bytes());
        let _ = self.0.lock().unwrap().shutdown(std::net::Shutdown::Both);
    }
    fn same(&self, o: &Out) -> bool {
        Arc::ptr_eq(&self.0, &o.0)
    }
}

struct Player {
    token: String,
    out: Option<Out>,
    name: String,
    dropped: Option<Instant>,
    x: f64,
    y: f64,
    btn: [u8; 4],
    look: [f64; 2],
    layout: Option<Value>,
    message: String,
    dir: &'static str, // 在库界面里推着哪个方向
}
impl Player {
    fn view(&self, id: u8) -> Value {
        json!({"id":id,"name":self.name,"color":COLORS[id as usize-1],"connected":self.out.is_some(),
            "x":self.x,"y":self.y,"btn":self.btn,"lx":self.look[0],"ly":self.look[1]})
    }
}

struct Inner {
    players: BTreeMap<u8, Player>,
    game: Option<Out>,
    token: String,
    layout: Value,
    lang: Lang,
    notes: Option<Arc<str>>, // 开着的游戏的课堂笔记
}
struct Shared {
    s: Mutex<Inner>,
    on: OnEvent,
    page: String,
    conns: AtomicUsize,
}
#[derive(Clone)]
pub struct Hub {
    sh: Arc<Shared>,
    lan: u16,
    local: u16,
}

pub fn random_hex(bytes: usize) -> String {
    let mut b = vec![0u8; bytes];
    getrandom::fill(&mut b).expect("系统随机数不可用");
    b.iter().map(|x| format!("{x:02x}")).collect()
}

fn clean(v: &Value, max: usize) -> String {
    let s: String = v.as_str().unwrap_or("").chars().filter(|c| !c.is_control()).collect();
    s.trim().chars().take(max).collect()
}
fn axis(v: &Value) -> f64 {
    let n = v.as_f64().unwrap_or(0.0);
    if n.is_finite() { (n.clamp(-1.0, 1.0) * 100.0).round() / 100.0 } else { 0.0 }
}
fn library_layout(l: Lang) -> Value {
    let b = match l { Lang::Zh => ["确定", "返回"], Lang::En => ["OK", "Back"] };
    json!({"stick": true, "look": false, "buttons": b})
}

impl Hub {
    /// port 被占用就往后找；page 是手机手柄页
    pub fn start(port: u16, page: String, lang: Lang, on: OnEvent) -> crate::Result<Hub> {
        let lan = (port..port + 20).find_map(|p| TcpListener::bind((Ipv4Addr::UNSPECIFIED, p)).ok()).ok_or("找不到可用的手柄端口")?;
        let local = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).map_err(|e| e.to_string())?;
        let hub = Hub {
            lan: lan.local_addr().unwrap().port(),
            local: local.local_addr().unwrap().port(),
            sh: Arc::new(Shared {
                s: Mutex::new(Inner { players: BTreeMap::new(), game: None, token: random_hex(16), layout: library_layout(lang), lang, notes: None }),
                on, page, conns: AtomicUsize::new(0),
            }),
        };
        for (l, is_lan) in [(lan, true), (local, false)] {
            let sh = hub.sh.clone();
            thread::spawn(move || {
                for c in l.incoming().flatten() {
                    if sh.conns.fetch_add(1, Ordering::SeqCst) >= MAX_CONNS {
                        sh.conns.fetch_sub(1, Ordering::SeqCst);
                        continue;
                    }
                    let sh = sh.clone();
                    thread::spawn(move || {
                        let _ = sh.serve(c, is_lan);
                        sh.conns.fetch_sub(1, Ordering::SeqCst);
                    });
                }
            });
        }
        Ok(hub)
    }

    pub fn lan_port(&self) -> u16 { self.lan }
    pub fn local_port(&self) -> u16 { self.local }
    pub fn join_url(&self) -> String { format!("http://{}:{}/", lan_ip(), self.lan) }
    pub fn players(&self) -> Vec<Value> {
        self.sh.lock().players.iter().map(|(id, p)| json!({"id":id,"name":p.name,"color":COLORS[*id as usize-1],"connected":p.out.is_some()})).collect()
    }
    pub fn set_lang(&self, lang: Lang) {
        let mut s = self.sh.lock();
        s.lang = lang;
        if s.game.is_none() {
            s.layout = library_layout(lang);
            s.players.values().for_each(|p| s.send_layout(p));
        }
    }
    /// 换新令牌并断开旧游戏；layout 是说明文件里的默认布局，notes 是给手机看的课堂笔记
    pub fn open_game(&self, layout: Value, notes: Option<String>) -> String {
        let old = {
            let mut s = self.sh.lock();
            s.token = random_hex(16);
            s.notes = notes.map(Into::into);
            s.set_layout(layout);
            s.game.take()
        };
        if let Some(o) = old { o.close(1000) }
        self.sh.lock().token.clone()
    }
    pub fn close_game(&self) {
        let l = library_layout(self.sh.lock().lang);
        self.open_game(l, None);
    }
}

impl Inner {
    fn send_layout(&self, p: &Player) {
        let Some(o) = &p.out else { return };
        let mut v = p.layout.clone().unwrap_or_else(|| self.layout.clone());
        v["t"] = "layout".into();
        v["game"] = true.into();
        v["notes"] = self.notes.is_some().into();
        o.send(&v);
    }
    fn hello(&self) -> Value {
        json!({"t":"hello","players":self.players.iter().map(|(id, p)| p.view(*id)).collect::<Vec<_>>()})
    }
    fn set_layout(&mut self, l: Value) {
        self.layout = l;
        for p in self.players.values_mut() {
            p.layout = None;
            if !p.message.is_empty() {
                p.message.clear();
                if let Some(o) = &p.out { o.send(&json!({"t":"message","text":""})) }
            }
        }
        self.players.values().for_each(|p| self.send_layout(p));
    }
    fn to_game(&self, v: Value) {
        if let Some(g) = &self.game { g.send(&v) }
    }
    /// 更新输入；没有游戏时返回要发给库界面的导航键
    fn input(&mut self, id: u8, x: f64, y: f64, btn: [u8; 4], look: [f64; 2]) -> Vec<&'static str> {
        let has_game = self.game.is_some();
        let Some(p) = self.players.get_mut(&id) else { return vec![] };
        if (p.x, p.y, p.btn, p.look) == (x, y, btn, look) { return vec![] }
        let mut nav = vec![];
        let dir = if x.hypot(y) < 0.6 { "" } else if x.abs() > y.abs() { if x > 0.0 { "right" } else { "left" } } else if y > 0.0 { "down" } else { "up" };
        if !has_game {
            if dir != p.dir && !dir.is_empty() { nav.push(dir) }
            if btn[0] > p.btn[0] { nav.push("ok") }
            if btn[1] > p.btn[1] { nav.push("back") }
        }
        (p.x, p.y, p.btn, p.look, p.dir) = (x, y, btn, look, dir);
        self.to_game(json!({"t":"input","id":id,"x":x,"y":y,"btn":btn,"lx":look[0],"ly":look[1]}));
        nav
    }
    fn release(&mut self, id: u8) {
        if let Some(l) = self.players.get(&id).map(|p| p.look) { self.input(id, 0.0, 0.0, [0; 4], l); }
    }
    fn remove(&mut self, id: u8) {
        if self.players.remove(&id).is_some() { self.to_game(json!({"t":"leave","id":id})) }
    }
}

struct Request {
    path: String,
    query: String,
    headers: BTreeMap<String, String>,
    rest: Vec<u8>,
}
fn read_request(c: &mut TcpStream) -> Option<Request> {
    let until = Instant::now() + Duration::from_secs(5);
    let mut buf = vec![];
    let end = loop {
        c.set_read_timeout(Some(until.checked_duration_since(Instant::now())?.max(Duration::from_millis(1)))).ok()?;
        let mut b = [0; 2048];
        let n = c.read(&mut b).ok()?;
        if n == 0 || buf.len() > 8192 { return None }
        buf.extend(&b[..n]);
        if let Some(i) = buf.windows(4).position(|w| w == b"\r\n\r\n") { break i }
    };
    let head = String::from_utf8_lossy(&buf[..end]).into_owned();
    let mut lines = head.split("\r\n");
    let mut first = lines.next()?.split(' ');
    if first.next()? != "GET" { return None }
    let (path, query) = first.next().map(|u| u.split_once('?').unwrap_or((u, "")))?;
    let headers = lines.filter_map(|l| l.split_once(':')).map(|(k, v)| (k.trim().to_ascii_lowercase(), v.trim().to_string())).collect();
    Some(Request { path: path.into(), query: query.into(), headers, rest: buf[end + 4..].to_vec() })
}
fn reply(c: &mut TcpStream, status: &str, kind: &str, body: &str) -> std::io::Result<()> {
    let _ = c.set_write_timeout(Some(Duration::from_secs(10))); // 笔记有几十 KB，信号差的手机收得慢
    write!(c, "HTTP/1.1 {status}\r\nContent-Type: {kind}; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-cache\r\nX-Content-Type-Options: nosniff\r\nX-Frame-Options: DENY\r\nConnection: close\r\n\r\n{body}", body.len())
}

/// 客户端发来的帧。按缓冲区解析，读超时不会丢半帧
struct Frames { c: TcpStream, buf: Vec<u8>, max: usize }
enum Got { Text(Vec<u8>), Ping(Vec<u8>), Closed, Quiet }
impl Frames {
    fn parse(&mut self) -> Option<Got> {
        let b = &self.buf;
        if b.len() < 2 { return None }
        let (op, fin, masked) = (b[0] & 15, b[0] & 0x80 != 0, b[1] & 0x80 != 0);
        let (len, at) = match b[1] & 127 {
            126 if b.len() >= 4 => (u16::from_be_bytes([b[2], b[3]]) as usize, 4),
            126 => return None,
            127 => return Some(Got::Closed), // 没有这么长的消息
            n => (n as usize, 2),
        };
        if !masked || !fin || len > self.max || op == 0 { return Some(Got::Closed) }
        if b.len() < at + 4 + len { return None }
        let key = [b[at], b[at + 1], b[at + 2], b[at + 3]];
        let data = b[at + 4..at + 4 + len].iter().enumerate().map(|(i, x)| x ^ key[i % 4]).collect();
        self.buf.drain(..at + 4 + len);
        Some(match op { 1 => Got::Text(data), 9 => Got::Ping(data), 10 => return self.parse(), _ => Got::Closed })
    }
    fn next(&mut self) -> Got {
        loop {
            if let Some(g) = self.parse() { return g }
            let mut b = [0; 4096];
            match self.c.read(&mut b) {
                Ok(0) => return Got::Closed,
                Ok(n) => self.buf.extend(&b[..n]),
                Err(e) if matches!(e.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut) => return Got::Quiet,
                Err(e) if e.kind() == ErrorKind::Interrupted => {}
                Err(_) => return Got::Closed,
            }
        }
    }
}

impl Shared {
    fn lock(&self) -> MutexGuard<'_, Inner> { self.s.lock().unwrap() }

    fn serve(self: &Arc<Self>, mut c: TcpStream, lan: bool) -> Option<()> {
        let _ = c.set_nodelay(true);
        let _ = c.set_write_timeout(Some(Duration::from_millis(500)));
        let r = read_request(&mut c)?;
        let host = r.headers.get("host").cloned().unwrap_or_default();
        // 只认用 IP 或 localhost 打开的，别的网站不能借玩家的浏览器连进来
        let host_ok = host.parse::<SocketAddr>().is_ok() || host.parse::<IpAddr>().is_ok() || host.split(':').next() == Some("localhost");
        let upgrade = r.headers.get("upgrade").is_some_and(|u| u.eq_ignore_ascii_case("websocket"));
        if lan && host_ok && !upgrade && r.path == "/" {
            return reply(&mut c, "200 OK", "text/html", &self.page).ok();
        }
        if lan && host_ok && !upgrade && r.path == "/notes.json" {
            let notes = self.lock().notes.clone();
            if let Some(n) = notes { return reply(&mut c, "200 OK", "application/json", &n).ok() }
        }
        let allowed = if lan {
            r.path == "/pad" && host_ok && r.headers.get("origin").is_none_or(|o| o.strip_prefix("http://") == Some(&host))
        } else {
            let peer = c.peer_addr().is_ok_and(|a| a.ip().is_loopback());
            r.path == "/game" && peer && r.query.strip_prefix("token=") == Some(self.lock().token.as_str())
        };
        let key = r.headers.get("sec-websocket-key").filter(|_| upgrade && allowed);
        let Some(key) = key else { return reply(&mut c, "404 Not Found", "text/plain", "Not found").ok() };
        let accept = base64::engine::general_purpose::STANDARD.encode(Sha1::digest(format!("{key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11")));
        write!(c, "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: {accept}\r\n\r\n").ok()?;
        let out = Out(Arc::new(Mutex::new(c.try_clone().ok()?)));
        c.set_read_timeout(if lan { Some(STALE) } else { None }).ok()?;
        let f = Frames { c, buf: r.rest, max: if lan { 4096 } else { 65535 } };
        if lan { self.pad(f, out) } else { self.game(f, out) }
        Some(())
    }

    fn pad(self: &Arc<Self>, mut f: Frames, out: Out) {
        let mut id = 0u8;
        let mut seen: Option<[f64; 2]> = None; // 手机刷新后滑动累计值会从 0 重数，只累加差值
        let mut last = Instant::now();
        loop {
            let data = match f.next() {
                Got::Text(d) => d,
                Got::Ping(d) => { out.frame(10, &d); continue }
                Got::Quiet if last.elapsed() < DROP => {
                    let mut s = self.lock();
                    if s.players.get(&id).is_some_and(|p| p.out.as_ref().is_some_and(|o| o.same(&out))) { s.release(id) }
                    continue;
                }
                _ => break,
            };
            last = Instant::now();
            let Ok(m) = serde_json::from_slice::<Value>(&data) else { continue };
            if m["t"] == "join" && id == 0 {
                match self.join(&out, &m) {
                    Some(n) => id = n,
                    None => return,
                }
            }
            if m["t"] != "input" || id == 0 { continue }
            let mut s = self.lock();
            let Some(p) = s.players.get(&id).filter(|p| p.out.as_ref().is_some_and(|o| o.same(&out))) else { return };
            let mut look = p.look;
            if let (Some(x), Some(y)) = (m["lx"].as_f64().filter(|v| v.abs() < 1e9), m["ly"].as_f64().filter(|v| v.abs() < 1e9)) {
                if let Some(old) = seen { look = [look[0] + x - old[0], look[1] + y - old[1]].map(|v| (v * 10.0).round() / 10.0) }
                seen = Some([x, y]);
            }
            let btn = std::array::from_fn(|i| u8::from(m["btn"][i].as_f64().is_some_and(|v| v != 0.0) || m["btn"][i] == true));
            let nav = s.input(id, axis(&m["x"]), axis(&m["y"]), btn, look);
            drop(s);
            if !m["n"].is_null() { out.send(&json!({"t":"pong","n":m["n"]})) }
            nav.into_iter().for_each(|k| (self.on)(HubEvent::Nav(k)));
        }
        let mut s = self.lock();
        if s.players.get(&id).is_some_and(|p| p.out.as_ref().is_some_and(|o| o.same(&out))) {
            s.release(id);
            let p = s.players.get_mut(&id).unwrap();
            (p.out, p.dropped) = (None, Some(Instant::now()));
            s.to_game(json!({"t":"status","id":id,"connected":false}));
            drop(s);
            (self.on)(HubEvent::Players);
            // 到点还没回来才让出位置
            let sh = self.clone();
            thread::spawn(move || {
                thread::sleep(KEEP + Duration::from_millis(50));
                let mut s = sh.lock();
                if s.players.get(&id).is_some_and(|p| p.dropped.is_some_and(|d| d.elapsed() >= KEEP)) {
                    s.remove(id);
                    drop(s);
                    (sh.on)(HubEvent::Players);
                }
            });
        }
    }

    fn join(self: &Arc<Self>, out: &Out, m: &Value) -> Option<u8> {
        let (token, name) = (clean(&m["token"], 64), clean(&m["name"], 8));
        if token.is_empty() { return None }
        let mut s = self.lock();
        let known = s.players.iter().find(|(_, p)| p.token == token).map(|(id, _)| *id);
        let id = if let Some(id) = known {
            s.release(id); // 同一部手机回来了：换上新连接，保留位置
            let p = s.players.get_mut(&id).unwrap();
            let old = p.out.replace(out.clone());
            p.dropped = None;
            if !name.is_empty() { p.name = name }
            let name = p.name.clone();
            if let Some(o) = old { o.close(4001) }
            s.to_game(json!({"t":"status","id":id,"connected":true,"name":name}));
            id
        } else {
            if s.players.len() >= MAX_PLAYERS as usize {
                // 满员时，让掉线最久的人让出位置
                if let Some(id) = s.players.iter().filter_map(|(id, p)| Some((p.dropped?, *id))).min().map(|x| x.1) { s.remove(id) }
            }
            let Some(id) = (1..=MAX_PLAYERS).find(|i| !s.players.contains_key(i)) else { out.close(4002); return None };
            let name = if !name.is_empty() { name } else if s.lang == Lang::Zh { format!("玩家{id}") } else { format!("P{id}") };
            let p = Player { token, out: Some(out.clone()), name, dropped: None, x: 0.0, y: 0.0, btn: [0; 4], look: [0.0; 2], layout: None, message: String::new(), dir: "" };
            s.to_game(json!({"t":"join","player":p.view(id)}));
            s.players.insert(id, p);
            id
        };
        let p = &s.players[&id];
        out.send(&json!({"t":"you","id":id,"name":p.name,"color":COLORS[id as usize-1]}));
        s.send_layout(p);
        out.send(&json!({"t":"message","text":p.message}));
        drop(s);
        (self.on)(HubEvent::Players);
        Some(id)
    }

    fn game(self: &Arc<Self>, mut f: Frames, out: Out) {
        let hello = {
            let mut s = self.lock();
            let old = s.game.replace(out.clone());
            if let Some(o) = old { o.close(1000) }
            s.hello()
        };
        out.send(&hello);
        (self.on)(HubEvent::GameConnected);
        loop {
            let data = match f.next() { Got::Text(d) => d, Got::Ping(d) => { out.frame(10, &d); continue } Got::Quiet => continue, Got::Closed => break };
            let Ok(m) = serde_json::from_slice::<Value>(&data) else { continue };
            let mut s = self.lock();
            if !s.game.as_ref().is_some_and(|g| g.same(&out)) { return }
            let id = m["id"].as_u64().unwrap_or(0) as u8;
            match m["t"].as_str().unwrap_or("") {
                "layout" => {
                    let buttons: Vec<_> = m["buttons"].as_array().into_iter().flatten().take(4).map(|b| clean(b, 10)).collect();
                    let next = json!({"stick": m["stick"] != false, "look": m["look"] == true, "buttons": buttons, "note": m["note"].as_u64()});
                    if let Some(p) = s.players.get_mut(&id) {
                        p.layout = Some(next);
                        s.send_layout(&s.players[&id]);
                    } else if m["id"].is_null() {
                        s.layout = next;
                        s.players.values_mut().for_each(|p| p.layout = None);
                        s.players.values().for_each(|p| s.send_layout(p));
                    }
                }
                "vibrate" => if let Some(o) = s.players.get(&id).and_then(|p| p.out.as_ref()) {
                    o.send(&json!({"t":"vibrate","ms":m["ms"].as_f64().unwrap_or(0.0).clamp(0.0, 2000.0).round()}));
                },
                "message" => if let Some(p) = s.players.get_mut(&id) {
                    let text = clean(&m["text"], 24);
                    if text != p.message {
                        p.message = text;
                        if let Some(o) = &p.out { o.send(&json!({"t":"message","text":p.message})) }
                    }
                },
                "state" => { drop(s); (self.on)(HubEvent::State(m["state"].clone())) }
                "shell" => { drop(s); (self.on)(HubEvent::Shell(clean(&m["action"], 20))) }
                "hello" => out.send(&s.hello()),
                "test" => { drop(s); (self.on)(HubEvent::Test(m["result"].clone())) }
                _ => {}
            }
        }
        let mut s = self.lock();
        if s.game.as_ref().is_some_and(|g| g.same(&out)) {
            s.game = None;
            drop(s);
            (self.on)(HubEvent::GameGone);
        }
    }
}

/// 手机能访问到的地址。跳过 VPN 等虚拟网卡，否则二维码会指向手机连不上的 IP
#[cfg(unix)]
pub fn lan_ip() -> Ipv4Addr {
    let mut best = (9, Ipv4Addr::LOCALHOST);
    unsafe {
        let mut list = std::ptr::null_mut();
        if libc::getifaddrs(&mut list) != 0 { return best.1 }
        let mut p = list;
        while let Some(i) = p.as_ref() {
            p = i.ifa_next;
            if i.ifa_addr.is_null() || (*i.ifa_addr).sa_family as i32 != libc::AF_INET { continue }
            let ip = Ipv4Addr::from(u32::from_be((*(i.ifa_addr as *const libc::sockaddr_in)).sin_addr.s_addr));
            if ip.is_loopback() || ip.is_link_local() || ip.is_unspecified() { continue }
            let name = std::ffi::CStr::from_ptr(i.ifa_name).to_string_lossy();
            let rank = if name == "en0" { 0 } else if ["en", "eth", "wl"].iter().any(|s| name.starts_with(s)) { 1 }
                else if ["utun", "tun", "tap", "bridge", "awdl", "llw", "vmnet", "vbox", "docker", "veth", "ppp", "ipsec"].iter().any(|s| name.starts_with(s)) { 3 } else { 2 };
            if rank < best.0 { best = (rank, ip) }
        }
        libc::freeifaddrs(list);
    }
    best.1
}
#[cfg(not(unix))]
pub fn lan_ip() -> Ipv4Addr {
    // 不会真的发数据，只是问系统走哪块网卡
    let ask = || { let s = std::net::UdpSocket::bind("0.0.0.0:0").ok()?; s.connect("192.0.2.1:9").ok()?; s.local_addr().ok() };
    match ask().map(|a| a.ip()) { Some(IpAddr::V4(ip)) => ip, _ => Ipv4Addr::LOCALHOST }
}

/// 二维码，SVG 文本
pub fn qr_svg(text: &str) -> String {
    let q = qrcodegen::QrCode::encode_text(text, qrcodegen::QrCodeEcc::Medium).expect("网址太长");
    let n = q.size();
    let mut d = String::new();
    for y in 0..n { for x in 0..n { if q.get_module(x, y) { d += &format!("M{},{}h1v1h-1z", x + 2, y + 2) } } }
    format!("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 {0} {0}\" shape-rendering=\"crispEdges\"><path fill=\"#fff\" d=\"M0 0h{0}v{0}H0z\"/><path d=\"{d}\"/></svg>", n + 4)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc;

    struct Ws(TcpStream, Vec<u8>);
    impl Ws {
        fn open(port: u16, path: &str, origin: &str) -> std::result::Result<Ws, String> {
            let mut c = TcpStream::connect(("127.0.0.1", port)).unwrap();
            c.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
            write!(c, "GET {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nOrigin: {origin}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n").unwrap();
            let mut b = vec![];
            while !b.ends_with(b"\r\n\r\n") { let mut x = [0]; if c.read(&mut x).unwrap_or(0) == 0 { break } b.push(x[0]) }
            let s = String::from_utf8_lossy(&b).into_owned();
            if s.starts_with("HTTP/1.1 101") { assert!(s.contains("s3pPLMBiTxaQ9kYGzzhZRbK+xOo=")); Ok(Ws(c, vec![])) } else { Err(s) }
        }
        fn send(&mut self, v: Value) {
            let d = v.to_string().into_bytes();
            let mut f = vec![0x81];
            if d.len() < 126 { f.push(0x80 | d.len() as u8) } else { f.push(0xfe); f.extend((d.len() as u16).to_be_bytes()) }
            f.extend([1, 2, 3, 4]);
            f.extend(d.iter().enumerate().map(|(i, b)| b ^ [1, 2, 3, 4][i % 4]));
            self.0.write_all(&f).unwrap();
        }
        fn recv(&mut self) -> Option<Value> {
            let mut h = [0; 2];
            self.0.read_exact(&mut h).ok()?;
            let mut n = h[1] as usize;
            if n == 126 { let mut l = [0; 2]; self.0.read_exact(&mut l).ok()?; n = u16::from_be_bytes(l) as usize }
            self.1.resize(n, 0);
            self.0.read_exact(&mut self.1).ok()?;
            if h[0] & 15 == 8 { return Some(json!({"close": u16::from_be_bytes([self.1[0], self.1[1]])})) }
            serde_json::from_slice(&self.1).ok()
        }
        fn until(&mut self, f: impl Fn(&Value) -> bool) -> Value {
            loop { let v = self.recv().expect("没等到消息"); if f(&v) { return v } }
        }
    }
    fn hub() -> (Hub, mpsc::Receiver<HubEvent>) {
        let (tx, rx) = mpsc::channel();
        let tx = Mutex::new(tx);
        (Hub::start(45000 + (std::process::id() % 5000) as u16, "PAD".into(), Lang::Zh, Arc::new(move |e| { let _ = tx.lock().unwrap().send(e); })).unwrap(), rx)
    }
    fn phone(h: &Hub, token: &str) -> Ws {
        let mut p = Ws::open(h.lan, "/pad", &format!("http://127.0.0.1:{}", h.lan)).unwrap();
        p.send(json!({"t":"join","token":token,"name":"妈妈"}));
        p
    }
    fn get(port: u16, path: &str, host: &str) -> String {
        let mut c = TcpStream::connect(("127.0.0.1", port)).unwrap();
        write!(c, "GET {path} HTTP/1.1\r\nHost: {host}\r\n\r\n").unwrap();
        let mut s = String::new();
        let _ = c.read_to_string(&mut s);
        s
    }

    #[test]
    fn lan_only_serves_the_pad() {
        let (h, _rx) = hub();
        assert!(get(h.lan, "/", "192.168.1.5:4330").contains("PAD"));
        for p in ["/game", "/game.json", "/games/x", "/mods", "/ask", "/../etc/passwd", "/state"] { assert!(get(h.lan, p, "127.0.0.1").starts_with("HTTP/1.1 404"), "{p}") }
        assert!(get(h.lan, "/", "evil.example").starts_with("HTTP/1.1 404")); // DNS 重绑定
        let t = h.open_game(json!({"stick":true,"look":false,"buttons":["A"]}), None);
        assert!(Ws::open(h.lan, &format!("/game?token={t}"), "x").is_err()); // 局域网端口不接游戏
        assert!(Ws::open(h.lan, "/pad", "http://evil.example").is_err());
        assert!(Ws::open(h.local, "/game?token=wrong", "x").is_err());
        assert!(Ws::open(h.local, "/pad", "x").is_err());
        assert!(Ws::open(h.local, &format!("/game?token={t}"), "x").is_ok());
        h.open_game(json!({}), None);
        assert!(Ws::open(h.local, &format!("/game?token={t}"), "x").is_err()); // 旧令牌作废
        // 笔记只在有笔记的游戏开着时给，也不给别的网站
        assert!(get(h.lan, "/notes.json", "127.0.0.1").starts_with("HTTP/1.1 404"));
        h.open_game(json!({}), Some("{\"n\":1}".into()));
        assert!(get(h.lan, "/notes.json", "127.0.0.1").ends_with("{\"n\":1}"));
        assert!(get(h.lan, "/notes.json", "evil.example").starts_with("HTTP/1.1 404"));
        assert!(get(h.lan, "/game.json", "127.0.0.1").starts_with("HTTP/1.1 404"));
        h.close_game();
        assert!(get(h.lan, "/notes.json", "127.0.0.1").starts_with("HTTP/1.1 404"));
    }

    #[test]
    fn phone_to_game_and_back() {
        let (h, rx) = hub();
        let mut a = phone(&h, "a");
        assert_eq!(a.until(|v| v["t"] == "layout")["buttons"][0], "确定");
        a.send(json!({"t":"input","x":1,"y":0,"btn":[1,0,0,0]}));
        let mut nav = vec![];
        while nav.len() < 2 { if let HubEvent::Nav(k) = rx.recv_timeout(Duration::from_secs(2)).unwrap() { nav.push(k) } }
        assert_eq!(nav, ["right", "ok"]);
        let t = h.open_game(json!({"stick":true,"look":true,"buttons":["跳"]}), None);
        assert_eq!(a.until(|v| v["t"] == "layout")["buttons"][0], "跳");
        let mut g = Ws::open(h.local, &format!("/game?token={t}"), "x").unwrap();
        assert_eq!(g.recv().unwrap()["players"][0]["name"], "妈妈");
        a.send(json!({"t":"input","x":5,"y":-0.5,"btn":[0,1,0,0],"lx":10,"ly":0,"n":7}));
        let i = g.until(|v| v["t"] == "input" && v["btn"][1] == 1);
        assert_eq!((i["x"].as_f64(), i["y"].as_f64()), (Some(1.0), Some(-0.5)));
        assert_eq!(a.until(|v| v["t"] == "pong")["n"], 7);
        g.send(json!({"t":"hello"})); // 游戏晚接手柄时会再要一次名单
        assert_eq!(g.until(|v| v["t"] == "hello")["players"][0]["connected"], true);
        g.send(json!({"t":"layout","id":1,"buttons":["飞针"]}));
        assert_eq!(a.until(|v| v["t"] == "layout")["buttons"][0], "飞针");
        g.send(json!({"t":"vibrate","id":1,"ms":99999}));
        assert_eq!(a.until(|v| v["t"] == "vibrate")["ms"].as_f64(), Some(2000.0));
        g.send(json!({"t":"state","state":{"task":"x"}}));
        loop { if let HubEvent::State(s) = rx.recv_timeout(Duration::from_secs(2)).unwrap() { assert_eq!(s["task"], "x"); break } }
        // 突然没消息：先松开，再掉线；回来还是同一个位置
        g.until(|v| v["t"] == "input" && v["btn"][1] == 0);
        drop(a);
        g.until(|v| v["t"] == "status" && v["connected"] == false);
        let mut a = phone(&h, "a");
        assert_eq!(a.until(|v| v["t"] == "you")["id"], 1);
        g.until(|v| v["t"] == "status" && v["connected"] == true);
        // 同一部手机开第二个页面，旧的被顶掉
        let _b = phone(&h, "a");
        assert_eq!(a.until(|v| !v["close"].is_null())["close"], 4001);
    }

    #[test]
    fn eight_seats_only() {
        let (h, _rx) = hub();
        let mut all: Vec<_> = (0..8).map(|i| { let mut p = phone(&h, &format!("p{i}")); p.until(|v| v["t"] == "you"); p }).collect();
        assert_eq!(phone(&h, "p9").until(|v| !v["close"].is_null())["close"], 4002);
        assert_eq!(h.players().len(), 8);
        all.clear();
        thread::sleep(Duration::from_millis(200));
        assert_eq!(phone(&h, "p9").until(|v| v["t"] == "you")["t"], "you"); // 让掉线的人让位
    }
}
