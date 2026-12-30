//! 游戏说明文件 game.json：读取和校验。
use crate::{Lang, Result};
use globset::{GlobBuilder, GlobSet, GlobSetBuilder};
use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
pub struct Text {
    pub zh: String,
    pub en: String,
}
impl Text {
    pub fn get(&self, l: Lang) -> &str {
        match l {
            Lang::Zh => &self.zh,
            Lang::En => &self.en,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Players {
    pub min: u8,
    pub max: u8,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Pad {
    #[serde(default = "yes")]
    pub stick: bool,
    #[serde(default)]
    pub look: bool,
    #[serde(default)]
    pub buttons: Vec<Text>,
}
fn yes() -> bool {
    true
}

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
pub struct Mods {
    #[serde(default)]
    pub editable: Vec<String>,
    #[serde(default)]
    pub context: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Test {
    pub id: String,
    pub title: Text,
    pub file: String,
    #[serde(default)]
    pub query: String,
    #[serde(default = "minute")]
    pub timeout: u32,
}
fn minute() -> u32 {
    60
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Manifest {
    pub schema: u32,
    pub id: String,
    pub version: String,
    pub title: Text,
    pub summary: Text,
    pub entry: String,
    #[serde(default)]
    pub cover: Option<String>,
    pub players: Players,
    #[serde(default)]
    pub languages: Vec<Lang>,
    pub pad: Pad,
    pub guide: Text,
    /// 课堂笔记，见 notes.rs。没有就不显示
    #[serde(default)]
    pub notes: Option<String>,
    #[serde(default)]
    pub mods: Mods,
    #[serde(default)]
    pub tests: Vec<Test>,
    #[serde(default)]
    pub credits: Option<String>,
}

/// 包内相对路径：不能跳出文件夹，也不能有各系统的特殊写法
pub fn safe_path(p: &str) -> bool {
    !p.is_empty()
        && p.len() < 400
        && !p.contains(['\\', ':', '\0'])
        && p.split('/').all(|s| !s.is_empty() && s != "." && s != "..")
}

pub fn valid_id(id: &str) -> bool {
    (2..=41).contains(&id.len())
        && !id.starts_with('-')
        && id.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

fn globs(list: &[String]) -> Result<GlobSet> {
    let mut b = GlobSetBuilder::new();
    for g in list {
        b.add(GlobBuilder::new(g).literal_separator(true).build().map_err(|e| format!("路径规则写错了：{g}（{e}）"))?);
    }
    b.build().map_err(|e| e.to_string())
}

/// 永远不许改版碰的文件，说明文件写了也没用
pub fn protected(path: &str) -> bool {
    let p = path.to_ascii_lowercase();
    p == "game.json" || p == "agents.md" || p.starts_with("tests/") || p.starts_with("sdk/") || p.split('/').any(|s| s.starts_with('.'))
}

impl Manifest {
    /// 只检查内容
    pub fn parse(json: &str) -> Result<Manifest> {
        let m: Manifest = serde_json::from_str(json).map_err(|e| format!("game.json 格式不对：{e}"))?;
        let mut bad = vec![];
        if m.schema != 1 {
            bad.push(format!("schema 只支持 1，现在是 {}", m.schema));
        }
        if !valid_id(&m.id) {
            bad.push(format!("id 只能用小写字母、数字和短横线：{}", m.id));
        }
        if m.version.split('.').count() != 3 || !m.version.split('.').all(|n| n.parse::<u32>().is_ok()) {
            bad.push(format!("version 要写成 1.2.3：{}", m.version));
        }
        for (name, t) in [("title", &m.title), ("summary", &m.summary)] {
            if t.zh.trim().is_empty() || t.en.trim().is_empty() {
                bad.push(format!("{name} 要有中文和英文"));
            }
        }
        if m.pad.buttons.len() > 4 {
            bad.push("手柄按钮最多 4 个".into());
        }
        if m.players.min == 0 || m.players.max < m.players.min || m.players.max > 8 {
            bad.push("players 要在 1 到 8 之间".into());
        }
        for p in m.paths() {
            if !safe_path(p) {
                bad.push(format!("路径不安全：{p}"));
            }
        }
        for g in m.mods.editable.iter().chain(&m.mods.context) {
            if !safe_path(g) {
                bad.push(format!("路径规则不安全：{g}"));
            }
        }
        if m.tests.iter().any(|t| !t.file.starts_with("tests/")) {
            bad.push("测试脚本要放在 tests/ 里".into());
        }
        if let Err(e) = globs(&m.mods.editable).and(globs(&m.mods.context)) {
            bad.push(e);
        }
        if bad.is_empty() { Ok(m) } else { Err(bad.join("；")) }
    }

    fn paths(&self) -> Vec<&String> {
        let mut v = vec![&self.entry, &self.guide.zh, &self.guide.en];
        v.extend(self.cover.iter().chain(&self.credits).chain(&self.notes));
        v.extend(self.tests.iter().map(|t| &t.file));
        v
    }

    /// 读文件夹里的说明文件，并确认提到的文件都在
    pub fn load(dir: &Path) -> Result<Manifest> {
        let m = Self::parse(&std::fs::read_to_string(dir.join("game.json")).map_err(|_| "没有 game.json".to_string())?)?;
        let missing: Vec<_> = m.paths().into_iter().filter(|p| !dir.join(p).is_file()).cloned().collect();
        if !missing.is_empty() {
            return Err(format!("缺少文件：{}", missing.join("、")));
        }
        if let Some(n) = &m.notes {
            crate::notes::Book::load(&dir.join(n))?;
        }
        Ok(m)
    }

    pub fn editable(&self) -> impl Fn(&str) -> bool + use<> {
        let g = globs(&self.mods.editable).unwrap_or_default();
        move |p| !protected(p) && safe_path(p) && g.is_match(p)
    }
    pub fn context(&self) -> impl Fn(&str) -> bool + use<> {
        let g = globs(&self.mods.context).unwrap_or_default();
        move |p| !protected(p) && safe_path(p) && g.is_match(p)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn json(f: impl Fn(&mut serde_json::Value)) -> String {
        let mut v = serde_json::json!({"schema":1,"id":"demo","version":"1.0.0","title":{"zh":"试","en":"T"},"summary":{"zh":"试","en":"T"},
            "entry":"index.html","players":{"min":1,"max":2},"pad":{"buttons":[]},"guide":{"zh":"g.md","en":"g.md"},
            "mods":{"editable":["src/**/*.js","**/*"]},"tests":[{"id":"a","title":{"zh":"a","en":"a"},"file":"tests/a.js"}]});
        f(&mut v);
        v.to_string()
    }
    #[test]
    fn accepts_and_rejects() {
        assert!(Manifest::parse(&json(|_| {})).is_ok());
        for (k, val) in [("id", "../x"), ("id", "A"), ("entry", "../a.html"), ("entry", "/etc/passwd"), ("entry", "C:\\x"), ("version", "1")] {
            assert!(Manifest::parse(&json(|v| v[k] = val.into())).is_err(), "{k}={val}");
        }
        assert!(Manifest::parse(&json(|v| v["tests"][0]["file"] = "src/a.js".into())).is_err());
        assert!(Manifest::parse(&json(|v| v["mods"]["editable"][0] = "../**".into())).is_err());
    }
    #[test]
    fn protected_files_are_never_editable() {
        let e = Manifest::parse(&json(|_| {})).unwrap().editable();
        assert!(e("src/a/b.js") && e("index.html"));
        for p in ["game.json", "tests/a.js", "sdk/platform.js", "Tests/a.js", "../x", ".git/config", "AGENTS.md"] {
            assert!(!e(p), "{p}");
        }
    }
}
