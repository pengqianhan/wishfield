//! 手动试一个 Agent：try_agent <codex|antigravity|claude> <工作目录> <提示词文件>
//! 权限请求默认拒绝并打印；加 --allow-edits 时只同意（单次）改文件的请求。转接程序装在环境变量 AGP_DATA 指的文件夹，没设就用系统临时目录；
//! 缺转接程序时加 --install 才会下载。
use core_kit::agents::{self, AgentEvent};
use std::{path::PathBuf, sync::mpsc, time::Instant};

fn main() {
    let mut args: Vec<String> = std::env::args().skip(1).collect();
    let mut flag = |name: &str| {
        let before = args.len();
        args.retain(|a| a != name);
        args.len() < before
    };
    let (install, allow_edits) = (flag("--install"), flag("--allow-edits"));
    let [agent, cwd, prompt] = &args[..] else {
        eprintln!("用法：try_agent [--install] [--allow-edits] <codex|antigravity|claude> <工作目录> <提示词文件>");
        std::process::exit(2);
    };
    let data = std::env::var_os("AGP_DATA").map_or_else(|| std::env::temp_dir().join("agp-data"), PathBuf::from);
    let t = Instant::now();
    for a in agents::detect() {
        println!("{a:?}");
    }
    println!("检测用时 {:?}", t.elapsed());
    if install {
        let t = Instant::now();
        agents::install_adapter(agent, &data, &|l| println!("安装：{l}")).unwrap();
        println!("安装用时 {:?}", t.elapsed());
    }
    let prompt = std::fs::read_to_string(prompt).unwrap();
    let t = Instant::now();
    let (tx, rx) = mpsc::channel();
    let tx = std::sync::Mutex::new(tx);
    let run = agents::start(agent, cwd.as_ref(), &prompt, &data, Box::new(move |e| drop(tx.lock().unwrap().send(e)))).unwrap();
    for e in rx {
        println!("[{:>6.1}s] {e:?}", t.elapsed().as_secs_f32());
        match e {
            AgentEvent::Permission { id, options, detail, .. } => {
                // detail 第一行是操作种类
                let want = if allow_edits && detail.lines().next() == Some("edit") { "allow_once" } else { "reject_once" };
                let option = options.iter().find(|o| o.kind == want).map_or("", |o| &o.id);
                println!("          回答 {want}（{option:?}）");
                run.answer(&id, option);
            }
            AgentEvent::Done => break,
            AgentEvent::Failed { .. } => std::process::exit(1),
            _ => {}
        }
    }
}
