// 声明全部命令。声明后默认谁都不能调，只有 capabilities/ui.json 放行的库界面可以；游戏页面一个都调不了
const COMMANDS: &[&str] = &[
    "state", "cover", "notes", "launch", "close_game", "set_lang", "set_panel", "install_pack", "toggle_fullscreen",
    "ask", "ask_install", "ask_cancel", "ask_uninstall",
    "agents", "adapter_install", "mod_start", "mod_answer", "mod_cancel", "mod_enable", "mod_restore", "mod_diff",
];
fn main() {
    let allow: Vec<String> = COMMANDS.iter().map(|c| format!("allow-{}", c.replace('_', "-"))).chain(["core:window:allow-start-dragging".into(), "core:window:allow-internal-toggle-maximize".into(), "core:event:allow-listen".into(), "core:event:allow-unlisten".into()]).collect();
    let cap = format!(r#"{{"identifier":"ui","webviews":["ui"],"permissions":{allow:?}}}"#);
    if std::fs::read_to_string("capabilities/ui.json").ok().as_deref() != Some(&cap) {
        std::fs::write("capabilities/ui.json", cap).unwrap();
    }
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(COMMANDS))).unwrap()
}
