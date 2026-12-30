//! Antigravity（agy 1.5.1 起自带 ACP）。
use super::{acp::Acp, fail, proc, FailKind, Fail, Launch};
use std::path::{Path, PathBuf};

/// Antigravity 编辑器也会装一个叫 agy 的启动器，运行它只会打开窗口，要避开
pub fn program() -> Option<PathBuf> {
    let official = if cfg!(windows) { std::env::var_os("LOCALAPPDATA").map(|d| Path::new(&d).join("agy/bin/agy.exe")) } else { proc::home().map(|h| h.join(".local/bin/agy")) };
    official.into_iter().filter(|p| proc::runnable(p)).chain(proc::find_all("agy")).find(|p| !is_editor(p))
}

fn is_editor(p: &Path) -> bool {
    let real = p.canonicalize().unwrap_or_else(|_| p.into());
    real.file_stem().is_some_and(|n| n.eq_ignore_ascii_case("antigravity")) || [p, &real].iter().any(|p| p.iter().any(|c| c == ".antigravity" || c == ".antigravity-ide"))
}

pub fn prepare(cwd: &Path, prompt: &str, _data: &Path) -> Result<Launch, Fail> {
    let program = program().ok_or_else(|| fail(FailKind::NotInstalled, "没有找到 Antigravity 命令行程序（agy）"))?;
    let mut command = proc::command(program);
    command.args(["acp", "--sandbox", "--process-per-session"]);
    Ok(Launch { command, protocol: Box::new(Acp::new(cwd, prompt)) })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn skips_the_editor_launcher() {
        assert!(is_editor(Path::new("/Users/a/.antigravity/antigravity/bin/agy")));
        assert!(!is_editor(Path::new("/Users/a/.local/bin/agy")));
    }
}
