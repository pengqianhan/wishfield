#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! 客户端入口和命令。逻辑在 core-kit；窗口在 shell.rs；AI 的活在 jobs.rs。
mod jobs;
#[cfg(all(feature = "remote", target_os = "macos"))]
mod remote;
mod serve;
mod shell;

use base64::Engine;
use core_kit::{hub::Hub, library::Library, Lang};
use serde_json::{json, Value};
use shell::*;
use std::{fs, path::PathBuf, sync::{atomic::{AtomicBool, Ordering::SeqCst}, Arc, Mutex, OnceLock}, time::Duration};
use tauri::{utils::config::BackgroundThrottlingPolicy, AppHandle, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};

// ---------- 命令：只有库界面能调（见 build.rs） ----------
#[tauri::command]
fn state(h: AppHandle) -> Value {
    snapshot(&h)
}
#[tauri::command]
fn cover(h: AppHandle, id: String) -> Res<String> {
    let g = app(&h).lib.get(&id)?;
    let c = g.manifest.cover.ok_or("没有封面")?;
    let data = fs::read(g.dir.join(&c)).map_err(|e| e.to_string())?;
    let kind = match c.rsplit('.').next() {
        Some("png") => "png",
        Some("webp") => "webp",
        _ => "jpeg",
    };
    Ok(format!("data:image/{kind};base64,{}", base64::engine::general_purpose::STANDARD.encode(data)))
}
#[tauri::command]
fn notes(h: AppHandle, id: String) -> Res<core_kit::notes::Book> {
    notes_of(&app(&h).lib.get(&id)?).ok_or("这个游戏没有课堂笔记".into())
}
#[tauri::command]
fn launch(h: AppHandle, id: String) -> Res<()> {
    play(&h, &id)
}
#[tauri::command]
fn close_game(h: AppHandle) {
    stop_game(&h)
}
fn name_of(lang: Lang) -> &'static str {
    if lang == Lang::Zh { "Wishfield · 愿野" } else { "Wishfield" }
}
#[tauri::command]
fn set_lang(h: AppHandle, lang: Lang) {
    let a = app(&h);
    a.view.lock().unwrap().lang = lang;
    a.hub().set_lang(lang);
    if let Some(w) = h.get_window("ui") {
        let _ = w.set_title(name_of(lang));
    }
    let _ = fs::write(a.data.join("settings.json"), json!({"lang": lang}).to_string());
    changed(&h);
}
#[tauri::command]
fn set_panel(h: AppHandle, panel: Option<String>) {
    let to = if panel.is_some() { "ui" } else { "game" };
    if panel.as_deref() == Some("ask") {
        jobs::warm(&h);
    }
    app(&h).view.lock().unwrap().panel = panel;
    arrange(&h);
    if let Some(w) = h.get_webview(to).filter(|_| !QUIET) {
        let _ = w.set_focus();
    }
    changed(&h);
}
#[tauri::command]
async fn install_pack(h: AppHandle) -> Res<()> {
    let Some(f) = rfd::AsyncFileDialog::new().add_filter("Game pack", &["gamepack"]).pick_file().await else { return Ok(()) };
    app(&h).lib.install(f.path())?;
    changed(&h);
    Ok(())
}
#[tauri::command]
fn toggle_fullscreen(h: AppHandle) {
    let on = !app(&h).view.lock().unwrap().immersive;
    set_immersive(&h, on);
}

/// 系统按钮也能进出全屏。动画中途读到的状态不准，等它停下来再对一次
fn settle(h: &AppHandle) {
    static WAITING: AtomicBool = AtomicBool::new(false);
    if WAITING.swap(true, SeqCst) {
        return;
    }
    let h = h.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(900));
        WAITING.store(false, SeqCst);
        let (Some(a), Some(w)) = (h.try_state::<App>(), h.get_window("ui")) else { return };
        let real = w.is_fullscreen().unwrap_or(false);
        let was = std::mem::replace(&mut a.view.lock().unwrap().immersive, real);
        if was != real {
            arrange(&h);
            changed(&h);
        }
    });
}

fn main() {
    // `--install 包.gamepack`：装好就退出，给脚本用；`--data 文件夹`：换数据目录，测试用；`--play id`：直接开游戏；`--test id`：跑这个游戏自带的测试；`--mute`：不出声
    let args: Vec<String> = std::env::args().collect();
    let arg = |n: &str| args.windows(2).find(|w| w[0] == n).map(|w| w[1].clone());
    let (data_arg, open) = (arg("--data").map(PathBuf::from), arg("--play"));
    let check = arg("--test");
    let install: Vec<String> = args.windows(2).filter(|w| w[0] == "--install").map(|w| w[1].clone()).collect();

    let builder = tauri::Builder::default();
    #[cfg(target_os = "macos")]
    let builder = builder.activate_ignoring_other_apps(!QUIET);
    builder
        .register_asynchronous_uri_scheme_protocol("game", |ctx, req, out| {
            let site = app(ctx.app_handle()).sites.lock().unwrap().get(ctx.webview_label()).cloned();
            std::thread::spawn(move || {
                out.respond(match site {
                    Some(s) => s.respond(&req),
                    None => tauri::http::Response::builder().status(404).body(Default::default()).unwrap(),
                })
            });
        })
        .invoke_handler(tauri::generate_handler![
            state, cover, notes, launch, close_game, set_lang, set_panel, install_pack, toggle_fullscreen,
            jobs::ask, jobs::ask_install, jobs::ask_cancel, jobs::ask_uninstall, jobs::agents, jobs::adapter_install,
            jobs::mod_start, jobs::mod_answer, jobs::mod_cancel, jobs::mod_enable, jobs::mod_restore, jobs::mod_diff,
        ])
        .setup(move |t| {
            #[cfg(target_os = "macos")]
            if QUIET {
                t.set_activation_policy(tauri::ActivationPolicy::Prohibited);
            }
            let h = t.handle().clone();
            let data = match data_arg {
                Some(d) => d,
                None => t.path().app_data_dir()?,
            };
            fs::create_dir_all(&data)?;
            let lib = Library::new(data.clone());
            if !install.is_empty() {
                for p in &install {
                    match lib.install(p.as_ref()) {
                        Ok(g) => println!("已安装 {} {}", g.manifest.title.zh, g.manifest.version),
                        Err(e) => {
                            eprintln!("{p}：{e}");
                            std::process::exit(1)
                        }
                    }
                }
                std::process::exit(0);
            }
            let saved = fs::read_to_string(data.join("settings.json")).ok().and_then(|s| serde_json::from_str::<Value>(&s).ok());
            let lang = saved.and_then(|v| serde_json::from_value(v["lang"].clone()).ok()).unwrap_or_else(system_lang);
            h.manage(App {
                jobs: jobs::Jobs::new(&data),
                data,
                lib,
                hub: OnceLock::new(),
                sites: Default::default(),
                view: Mutex::new(View { lang, ..Default::default() }),
                awake: Default::default(),
            });
            let e = h.clone();
            let logo = format!("data:image/svg+xml;base64,{}", base64::engine::general_purpose::STANDARD.encode(include_str!("../../ui/logo.svg")));
            // 手机页是一个文件：把图标和笔记的翻页代码放进去
            let page = include_str!("../../sdk/pad.html")
                .replace("LOGO_SRC", &logo)
                .replace("/*NOTES_CSS*/", include_str!("../../ui/notes.css"))
                .replace("/*NOTES_JS*/", &include_str!("../../ui/notes.js").replace("export ", ""));
            let hub = Hub::start(4330, page, lang, Arc::new(move |ev| on_hub(&e, ev)))?;
            let _ = app(&h).hub.set(hub);
            // 平时窗口被盖住就停止绘制，省电；测试版在最底层，得照常画
            let throttle = if QUIET { BackgroundThrottlingPolicy::Disabled } else { BackgroundThrottlingPolicy::Suspend };
            let b = WebviewWindowBuilder::new(&h, "ui", WebviewUrl::App("index.html".into()))
                .background_throttling(throttle)
                .title(name_of(lang))
                .inner_size(1280.0, 800.0)
                .min_inner_size(960.0, 600.0)
                .focused(!QUIET)
                .always_on_bottom(QUIET);
            // Mac 上标题栏和我们的顶栏合成一条，红黄绿按钮放在顶栏正中的高度
            #[cfg(target_os = "macos")]
            let b = b.title_bar_style(tauri::TitleBarStyle::Overlay).hidden_title(true);
            b.build()?;
            arrange(&h);
            #[cfg(all(feature = "remote", target_os = "macos"))]
            remote::start(h.clone());
            if let Some(id) = open {
                play(&h, &id)?;
            }
            if let Some(id) = check {
                std::thread::spawn(move || {
                    let ok = jobs::check(&h, &id).unwrap_or_else(|e| {
                        eprintln!("{e}");
                        false
                    });
                    h.exit(if ok { 0 } else { 1 });
                });
            }
            Ok(())
        })
        .on_window_event(|w, e| {
            let h = w.app_handle();
            match e {
                WindowEvent::Resized(_) | WindowEvent::ScaleFactorChanged { .. } => {
                    settle(h);
                    arrange(h);
                }
                #[cfg(target_os = "macos")]
                WindowEvent::Focused(_) | WindowEvent::ThemeChanged(_) => lights(h),
                WindowEvent::Destroyed => h.exit(0),
                _ => {}
            }
        })
        .build(tauri::generate_context!())
        .expect("客户端启动失败")
        .run(|h, e| {
            if let (tauri::RunEvent::Exit, Some(a)) = (e, h.try_state::<App>()) {
                keep_awake(&a, false);
                a.jobs.shutdown();
            }
        });
}

fn system_lang() -> Lang {
    let out = if cfg!(target_os = "macos") {
        std::process::Command::new("defaults").args(["read", "-g", "AppleLanguages"]).output().ok().map(|o| String::from_utf8_lossy(&o.stdout).into_owned())
    } else {
        std::env::var("LANG").ok()
    };
    let zh = out.is_some_and(|s| s.chars().filter(|c| c.is_alphabetic()).take(2).collect::<String>() == "zh");
    if zh { Lang::Zh } else { Lang::En }
}
