//! 游戏附带的课堂笔记 notes.json。来自游戏包，不可信：只认这里列出的字段，图只当图片用，不当网页。
use crate::Result;
use serde::{Deserialize, Serialize};
use std::path::Path;

const MAX: u64 = 2_000_000;

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Book {
    pub chapters: Vec<Chapter>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Chapter {
    pub name: String,
    pub title: String,
    #[serde(default)]
    pub source: String,
    pub pages: Vec<Page>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Page {
    pub tag: String,
    pub parts: Vec<Part>,
}
/// 一段：小标题 h、正文 p、公式 formula、配图 fig（SVG 文本）。hidden 要点一下才显示，比如答案
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Part {
    #[serde(skip_serializing_if = "String::is_empty")]
    pub h: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub p: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub formula: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub fig: String,
    /// 出处的网址，只认 https。手机页上能点开，平台里只显示文字
    #[serde(skip_serializing_if = "String::is_empty")]
    pub url: String,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub hidden: bool,
}

impl Book {
    pub fn parse(json: &str) -> Result<Book> {
        let mut b: Book = serde_json::from_str(json).map_err(|e| format!("课堂笔记格式不对：{e}"))?;
        if b.chapters.is_empty() || b.chapters.iter().any(|c| c.pages.is_empty()) {
            return Err("课堂笔记是空的".into());
        }
        for p in b.chapters.iter_mut().flat_map(|c| &mut c.pages).flat_map(|g| &mut g.parts) {
            if !p.url.starts_with("https://") {
                p.url.clear();
            }
        }
        Ok(b)
    }
    pub fn load(path: &Path) -> Result<Book> {
        if std::fs::metadata(path).map_or(0, |m| m.len()) > MAX {
            return Err("课堂笔记太大".into());
        }
        Self::parse(&std::fs::read_to_string(path).map_err(|e| format!("课堂笔记打不开：{e}"))?)
    }
    /// 给“问 AI”检索用。每个标题都带上是哪一关，回答时就能说出处
    pub fn markdown(&self) -> String {
        let mut s = String::from("\n# 课堂笔记\n");
        for c in &self.chapters {
            for g in &c.pages {
                let mut head = String::new();
                for p in g.parts.iter().filter(|p| !p.p.is_empty() || !p.formula.is_empty()) {
                    let part = if p.h.is_empty() || p.h == g.tag { String::new() } else { format!(" · {}", p.h) };
                    // 章名和标题一样的不是某一关的笔记，比如“出处和声明”
                    let whose = if c.name == c.title { c.name.clone() } else { format!("{}课堂笔记：{}", c.name, c.title) };
                    let next = format!("## {whose}（{}{part}）", g.tag);
                    if next != head {
                        s += &format!("\n{next}\n");
                        head = next;
                    }
                    s += if p.p.is_empty() { &p.formula } else { &p.p };
                    s.push('\n');
                    if !p.url.is_empty() {
                        s += &p.url;
                        s.push('\n');
                    }
                }
            }
        }
        s
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn keeps_known_fields_and_names_the_level() {
        let b = Book::parse(r#"{"x":1,"chapters":[{"name":"第一关「切字铺」","title":"分词","onclick":"x","pages":[{"tag":"这一关","parts":[{"h":"刚才","p":"数一数。"},{"formula":"a=b","url":"javascript:x"},{"p":"网站","url":"https://a.b/"},{"fig":"<svg/>"}]},{"tag":"算一遍","parts":[{"p":"一。"},{"p":"二。"}]}]}]}"#).unwrap();
        assert!(!serde_json::to_string(&b).unwrap().contains("onclick"));
        let m = b.markdown();
        assert!(m.contains("## 第一关「切字铺」课堂笔记：分词（这一关 · 刚才）\n数一数。") && m.contains("（算一遍）\n一。\n二。\n"), "{m}");
        assert!(!m.contains("svg") && !m.contains("javascript") && m.contains("网站\nhttps://a.b/"));
        assert!(Book::parse(r#"{"chapters":[]}"#).is_err());
    }
}
