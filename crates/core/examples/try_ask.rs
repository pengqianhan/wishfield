//! 用真模型试“问 AI”。第一次会下载约 1.3 GB。
//! cargo run --release -p core-kit --example try_ask -- <数据目录> [cpu] [idle]
//! cpu：不用显卡；idle：答完再等两分多钟，看模型有没有自己退出
use core_kit::{ask::Ask, state::Tracker, Lang};
use serde_json::{json, Value};
use std::cell::Cell;
use std::process::Command;
use std::sync::atomic::AtomicBool;
use std::time::{Duration, Instant};

const GUIDE: &str = r#"# 深夜工坊 攻略

两个玩具半夜在修理铺里醒来，要一起走到出口。需要两个人，各用一部手机当手柄。

## 角色和按键
- 布布（毛毡狐狸）：能力是“飞针”，能勾住、拉动绳环和布料。
- 铁铁（铁皮机器人）：能力是“磁力”，能吸住、拉动铁做的东西。
- 左边摇杆走路，轻推是慢走。按钮有：跳、冲、喊，还有能力键。
- 能力键要按住才一直有效，松手就停。

## 铜纽扣
每关藏着 5 到 7 枚铜纽扣，放在看得见、但要动点脑筋的地方。纽扣是收集品，不拿也能过关。

## 倒下和存档
掉下去或被抓住，会回到最近的检查点，已经解开的机关不会退回。另一个人不用重来。

## 零件抽屉
目标：拿到柜子最上层的灯泡。
- 铁铁用“磁力”把抽屉拉出来，抽屉就是布布的台阶。
- 头顶的抽屉挡路时，让铁铁把它推回去。
- 布布到高处用“飞针”拉开木隔板，铁铁才能换到更高的走廊。
- 拿到灯泡后柜子会倒，两人顺着抽屉往下跑，别停。

## 嘘
阁楼里的哨兵在打瞌睡，声音会吵醒它们。跑、跳和落地都有声音，慢走和踩在布上没有声音。

### 禁闭笼
铁铁按住“磁力”抬起门闩，同时布布按住“飞针”拉绳环，门就开了。门刚响过时哨兵会醒，等它睡着再开。

### 一个喊一个溜
一个人躲进盒子里按“喊”，哨兵会走过去看，另一个人趁机溜过墙口。过去的人再躲进对面的盒子喊，换后面的人过来。

### 巡逻兵
有两只巡逻兵，都拿着手电。
- 铁铁先用“磁力”吸走手电，巡逻兵就看不见了。
- 布布趁这时用“飞针”在两根柱子之间绑绊线。
- 有手电的巡逻兵会看见绊线，跳过去。两只都绊倒后栏杆才会抬起来。

### 营房
地板会吱呀响，吵醒床上的夹子。
- 铁铁站在外侧，按住“磁力”压住发光的钉子，那一段地板就不响，布布趁机走过去。
- 走到中间的软垫上先停下，等铁铁换到第二块钉子再走。
- 布布到了对面，对着地毯卷按“飞针”，抖开地毯。
- 地毯铺好后，铁铁踩着地毯慢慢走过来，出口的栏杆会抬起。

### 探照灯广场
两人都走到纸箱旁边按能力键钻进去。两人往同一个方向推摇杆，箱子才走。灯照到箱子时不要动。被怀疑时两人一起按“喊”，学猫叫。

### 狂奔走廊
被发现以后一直往前跑，用“冲”加速，遇到矮木条要跳。卷帘门落下来时，铁铁用“磁力”吸住配重把门顶住，两人都过去再松手。
"#;

const GUIDE_EN: &str = r#"# Night Workshop guide
## Characters and buttons
Bubu the felt fox uses Needle to hook ropes and cloth. Tietie the tin robot uses Magnet to pull metal things. Push the stick lightly to walk quietly.
## Barracks
The floorboards creak and wake the traps. Tietie holds Magnet to press down the glowing nails, so that part of the floor stays silent while Bubu walks across. Then Bubu uses Needle on the carpet roll to spread it, and Tietie walks over on the carpet.
## Searchlight yard
Both players press the ability button next to the cardboard box to hide inside. Push both sticks in the same direction to move. Do not move while the light is on the box.
"#;

fn state(raw: Value, seconds: u64) -> Value {
    let mut t = Tracker::new();
    t.update(&raw, 0);
    t.snapshot(seconds * 1000)
}

/// 模型进程占的内存（MB）：(常驻，含映射的模型文件；自己独占的，只有 Mac 能查)
fn memory() -> Option<(u64, u64)> {
    let run = |c: &str, a: &[&str]| Command::new(c).args(a).output().ok().map(|o| String::from_utf8_lossy(&o.stdout).to_string());
    let pid = run("pgrep", &["-P", &std::process::id().to_string(), "llama-server"])?.trim().to_string();
    let rss = run("ps", &["-o", "rss=", "-p", &pid])?.trim().parse::<u64>().ok()? / 1024;
    let fp = run("footprint", &[&pid]).unwrap_or_default();
    let own = fp.split("Footprint: ").nth(1).and_then(|s| s.split(' ').next()?.parse().ok()).unwrap_or(0);
    Some((rss, own))
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let mut ask = Ask::new(args.first().expect("要给数据目录").into());
    ask.gpu = !args.iter().any(|a| a == "cpu");
    println!("{:?}", ask.status());
    let (begin, shown) = (Instant::now(), Cell::new(u64::MAX));
    let progress = |n: u64, all: u64| {
        if n * 20 / all != shown.replace(n * 20 / all) {
            println!("下载 {} / {} MB", n / 1_000_000, all / 1_000_000);
        }
    };
    ask.install(&progress, &AtomicBool::new(false)).expect("安装失败");
    println!("安装用时 {:.1?}，{:?}\n", begin.elapsed(), ask.status().state);

    let barracks = || state(json!({"section":"嘘","task":"铁铁：按住“磁力”压钉子；布布：趁不响走过去","expectedArea":"营房","actualArea":"营房"}), 30);
    let wrong = || state(json!({"section":"嘘","task":"铁铁：按住“磁力”压钉子","expectedArea":"营房","actualArea":"狂奔走廊"}), 60);
    let broken = || state(json!({"section":"嘘","task":"两人都钻进纸箱：按能力键","errors":[{"message":"TypeError: box is undefined","at":1}]}), 20);
    let none = || Value::Null;
    let list = [
        ("能答", "营房的地板老是响，怎么过去？", barracks()),
        ("能答", "现在该做什么？", barracks()),
        ("能答", "巡逻兵总是跳过绊线怎么办", none()),
        ("能答", "铜纽扣有什么用？一定要拿吗", none()),
        ("能答", "怎么推动那个纸箱，我一个人推不动", none()),
        ("能答", "零件抽屉头顶被挡住了上不去", none()),
        ("攻略没有", "能不能联机和外地朋友一起玩？", barracks()),
        ("攻略没有", "铁铁的磁力怎么升级？", none()),
        ("异常", "钉子在哪里？我找不到", wrong()),
        ("异常", "纸箱按了没反应，怎么回事", broken()),
        ("英文", "How do we cross the noisy floor in the barracks?", none()),
        ("新问题", "布布怎么把铁铁弄过来", barracks()),
        ("新问题", "被抓了要从头开始吗", none()),
        ("新问题", "巡逻兵有几只", none()),
        ("新问题", "哨兵多少血，怎么打死", none()),
        ("英文", "Is there a boss fight with a dragon?", none()),
    ];
    for (i, (kind, q, st)) in list.iter().enumerate() {
        let (t, first) = (Instant::now(), Cell::new(None));
        let guide = if *kind == "英文" { GUIDE_EN } else { GUIDE };
        let a = ask.ask(q, Lang::Zh, guide, st, &|_| first.set(first.get().or(Some(t.elapsed()))));
        println!("{}. [{kind}] {q}\n   {}\n   来源 {:?}　修复 {}　知道 {}　首字 {:.2?}　总共 {:.2?}　内存 {:?}\n",
            i + 1, a.text.replace('\n', "\n   "), a.sources, a.suggest_fix, a.known, first.get().unwrap_or_default(), t.elapsed(), memory());
    }
    if args.iter().any(|a| a == "idle") {
        for wait in [110, 15] {
            std::thread::sleep(Duration::from_secs(wait));
            println!("又过了 {wait} 秒：{}，{:?}", ask.status().state, memory());
        }
    }
}
