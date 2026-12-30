//! 自动测试用的遥控口子。每行一条：`eval <webview> <脚本>`、`shot <webview> <路径>`、`quit`。
use objc2_app_kit::NSImage;
use objc2_foundation::{NSError, NSString};
use objc2_web_kit::WKWebView;
use std::io::BufRead;
use tauri::{AppHandle, Manager};

pub fn start(h: AppHandle) {
    std::thread::spawn(move || {
        for l in std::io::stdin().lock().lines().map_while(Result::ok) {
            let mut p = l.splitn(3, ' ');
            let (cmd, label, arg) = (p.next().unwrap_or(""), p.next().unwrap_or(""), p.next().unwrap_or("").to_string());
            if cmd == "quit" {
                h.exit(0);
            }
            let Some(w) = h.get_webview(label) else {
                println!("没有 {label}");
                continue;
            };
            if cmd == "eval" {
                // 结果打印出来：脚本最后返回的值
                let _ = w.eval_with_callback(arg, |r| println!("= {r}"));
            } else if cmd == "shot" {
                let _ = w.with_webview(move |v| unsafe {
                    let view: &WKWebView = &*v.inner().cast();
                    let done = block2::RcBlock::new(move |img: *mut NSImage, _e: *mut NSError| {
                        if let Some(d) = img.as_ref().and_then(|i| i.TIFFRepresentation()) {
                            d.writeToFile_atomically(&NSString::from_str(&arg), true);
                            println!("shot {arg}");
                        }
                    });
                    view.takeSnapshotWithConfiguration_completionHandler(None, &done);
                });
            }
        }
    });
}
