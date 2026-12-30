//! 游戏页面的文件：game://localhost/…。先找改版改过的文件，再找原版。/sdk/ 由平台提供。
use std::{borrow::Cow, fs, path::{Path, PathBuf}};
use tauri::http::{header, Request, Response};

/// 一个游戏页面能看到的内容
#[derive(Clone)]
pub struct Site {
    pub dir: PathBuf,
    pub overlay: Option<PathBuf>,
    pub test: Option<String>, // 自动测试时注入的脚本
    pub port: u16,            // 本机手柄端口，只允许页面连它
}

const SDK: &[(&str, &str)] = &[
    ("platform.js", include_str!("../../sdk/platform.js")),
    ("pads.js", include_str!("../../sdk/pads.js")),
    ("harness.js", include_str!("../../sdk/harness.js")),
];

fn mime(p: &str) -> &'static str {
    match p.rsplit('.').next().unwrap_or("").to_ascii_lowercase().as_str() {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" | "gltf" => "application/json; charset=utf-8",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "svg" => "image/svg+xml",
        "mp3" => "audio/mpeg",
        "ogg" => "audio/ogg",
        "wav" => "audio/wav",
        "m4a" => "audio/mp4",
        "mp4" => "video/mp4",
        "wasm" => "application/wasm",
        "woff2" => "font/woff2",
        "glb" => "model/gltf-binary",
        _ => "application/octet-stream",
    }
}

fn unescape(s: &str) -> Option<String> {
    let b = s.as_bytes();
    let (mut out, mut i) = (vec![], 0);
    while i < b.len() {
        if b[i] == b'%' {
            out.push(u8::from_str_radix(s.get(i + 1..i + 3)?, 16).ok()?);
            i += 3;
        } else {
            out.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

/// 只读这个文件夹里面的普通文件，指到外面的链接不算
fn inside(root: &Path, rel: &str) -> Option<Vec<u8>> {
    let p = root.join(rel).canonicalize().ok()?;
    (p.starts_with(root.canonicalize().ok()?) && p.is_file()).then(|| fs::read(p).ok())?
}

impl Site {
    fn find(&self, path: &str) -> Option<(Cow<'static, [u8]>, &'static str)> {
        let path = unescape(path.trim_start_matches('/'))?;
        let path = if path.is_empty() { "index.html".to_string() } else { path };
        if !core_kit::manifest::safe_path(&path) {
            return None;
        }
        if let Some(f) = path.strip_prefix("sdk/") {
            return SDK.iter().find(|(n, _)| *n == f).map(|(_, s)| (Cow::Borrowed(s.as_bytes()), mime(f)));
        }
        if path == "__test.js" {
            return self.test.clone().map(|s| (Cow::Owned(s.into_bytes()), mime("a.js")));
        }
        let data = self.overlay.as_deref().and_then(|o| inside(o, &path)).or_else(|| inside(&self.dir, &path))?;
        Some((Cow::Owned(data), mime(&path)))
    }

    pub fn respond(&self, req: &Request<Vec<u8>>) -> Response<Cow<'static, [u8]>> {
        let Some((body, kind)) = self.find(req.uri().path()) else {
            return Response::builder().status(404).body(Cow::Borrowed(&b"Not found"[..])).unwrap();
        };
        // 不许连外网：游戏和改过的代码都不能把东西发出去
        let own = "'self' game: http://game.localhost data: blob:";
        let csp = format!(
            "default-src {own} 'unsafe-inline' 'unsafe-eval'; connect-src {own} ws://127.0.0.1:{}; frame-src 'none'; form-action 'none'; base-uri 'self'",
            self.port
        );
        let r = Response::builder().header(header::CONTENT_TYPE, kind).header("Content-Security-Policy", csp).header("Cache-Control", "no-store").header("X-Content-Type-Options", "nosniff").header("Accept-Ranges", "bytes");
        // 音频、视频会分段要
        let range = req.headers().get(header::RANGE).and_then(|v| v.to_str().ok()?.strip_prefix("bytes=")?.split_once('-').map(|(a, b)| (a.parse::<usize>().unwrap_or(0), b.parse::<usize>().ok())));
        match range {
            Some((a, b)) if a < body.len() => {
                let b = b.unwrap_or(usize::MAX).min(body.len() - 1).max(a);
                r.status(206).header(header::CONTENT_RANGE, format!("bytes {a}-{b}/{}", body.len())).body(Cow::Owned(body[a..=b].to_vec())).unwrap()
            }
            _ => r.body(body).unwrap(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn overlay_first_and_no_escape() {
        let t = std::env::temp_dir().join(format!("serve-test-{}", std::process::id()));
        let (dir, over) = (t.join("game"), t.join("files"));
        fs::create_dir_all(&dir).unwrap();
        fs::create_dir_all(&over).unwrap();
        fs::write(t.join("secret"), "s").unwrap();
        fs::write(dir.join("index.html"), "old").unwrap();
        fs::write(dir.join("b.js"), "b").unwrap();
        fs::write(over.join("index.html"), "new").unwrap();
        #[cfg(unix)]
        std::os::unix::fs::symlink(t.join("secret"), over.join("link.js")).unwrap();
        let s = Site { dir, overlay: Some(over), test: None, port: 1 };
        let get = |p: &str| s.respond(&Request::builder().uri(format!("game://localhost{p}")).body(vec![]).unwrap());
        assert_eq!(&*get("/").into_body(), b"new");
        assert_eq!(&*get("/b.js").into_body(), b"b");
        assert_eq!(get("/sdk/platform.js").status(), 200);
        for p in ["/../secret", "/%2e%2e/secret", "/link.js", "/__test.js", "/sdk/../b.js", "/none"] {
            assert_eq!(get(p).status(), 404, "{p}");
        }
        fs::remove_dir_all(t).unwrap();
    }
}
