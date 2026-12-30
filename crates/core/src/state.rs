//! 游戏上报的状态，以及“看起来不对劲”的判断。内容来自不可信的游戏页面：类型不对就当没有，一律限长。
//! 没有后台线程；时间（毫秒，任意起点，只增不减）由调用者传入。
use serde::Serialize;
use serde_json::{json, Value};

const TEXT: usize = 200;
const NOTE: usize = 500;
const POSITION: usize = 200;
const ERRORS: usize = 10;
const MISMATCH_MS: u64 = 8_000;
const ERROR_MS: u64 = 60_000;
const STUCK_MS: u64 = 240_000;

/// 按字数截短，不会切坏中文
pub(crate) fn clip(s: &str, max: usize) -> String {
    match s.char_indices().nth(max) {
        Some((i, _)) => format!("{}…", &s[..i]),
        None => s.to_string(),
    }
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct GameError {
    pub message: String,
    /// 游戏给的时间，只用来分辨是不是同一条
    pub at: f64,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameState {
    pub section: String,
    pub task: String,
    pub expected_area: String,
    pub actual_area: String,
    pub position: Value,
    pub note: String,
    pub errors: Vec<GameError>,
}

impl GameState {
    pub fn from_value(v: &Value) -> GameState {
        let text = |k: &str, max| clip(v[k].as_str().unwrap_or("").trim(), max);
        let errors = v["errors"].as_array().map(Vec::as_slice).unwrap_or_default();
        GameState {
            section: text("section", TEXT),
            task: text("task", TEXT),
            expected_area: text("expectedArea", TEXT),
            actual_area: text("actualArea", TEXT),
            position: if v["position"].to_string().len() <= POSITION { v["position"].clone() } else { Value::Null },
            note: text("note", NOTE),
            // 只看最新的几条
            errors: errors[errors.len().saturating_sub(ERRORS)..]
                .iter()
                .filter_map(|e| {
                    let message = clip(e["message"].as_str()?.trim(), TEXT);
                    (!message.is_empty()).then(|| GameError { message, at: e["at"].as_f64().unwrap_or(0.0) })
                })
                .collect(),
        }
    }

    fn mismatch(&self) -> bool {
        !self.expected_area.is_empty() && !self.actual_area.is_empty() && self.expected_area != self.actual_area
    }
}

/// 每次上报都是完整的状态，缺的字段就是空。只有错误会累积：漏报不代表修好了。
#[derive(Debug, Default)]
pub struct Tracker {
    state: GameState,
    task_since: u64,
    area_since: u64,
    /// (错误, 平台第一次收到的时间)。重复上报同一条不会刷新时间
    errors: Vec<(GameError, u64)>,
}

impl Tracker {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn update(&mut self, raw: &Value, now: u64) {
        let s = GameState::from_value(raw);
        if (&s.section, &s.task) != (&self.state.section, &self.state.task) {
            self.task_since = now;
        }
        if (&s.expected_area, &s.actual_area) != (&self.state.expected_area, &self.state.actual_area) {
            self.area_since = now;
        }
        for e in &s.errors {
            if !self.errors.iter().any(|(old, _)| old == e) {
                self.errors.push((e.clone(), now));
            }
        }
        // 多留一些旧的用来认重复
        let extra = self.errors.len().saturating_sub(ERRORS * 4);
        self.errors.drain(..extra);
        self.state = s;
    }

    /// 上报的字段，加上 stuckSeconds 和 alerts:[{kind, zh, en}]。errors 只含最近 60 秒的，at 是平台收到的时间
    pub fn snapshot(&self, now: u64) -> Value {
        let s = &self.state;
        let stuck = if s.task.is_empty() { 0 } else { now.saturating_sub(self.task_since) };
        let recent: Vec<_> = self.errors.iter().filter(|(_, at)| now.saturating_sub(*at) <= ERROR_MS).collect();
        let mut alerts = vec![];
        if s.mismatch() && now.saturating_sub(self.area_since) >= MISMATCH_MS {
            alerts.push(json!({ "kind": "area-mismatch",
                "zh": format!("当前任务要在“{}”完成，但玩家现在在“{}”。位置和任务对不上，可能是游戏出了问题。", s.expected_area, s.actual_area),
                "en": format!("The current task belongs in \"{}\", but the player is in \"{}\". The position does not match the task, so the game may have a bug.", s.expected_area, s.actual_area) }));
        }
        if let Some((e, _)) = recent.last() {
            alerts.push(json!({ "kind": "error",
                "zh": format!("游戏刚才报了一个程序错误：{}", e.message),
                "en": format!("The game just reported a program error: {}", e.message) }));
        }
        if stuck > STUCK_MS {
            alerts.push(json!({ "kind": "stuck",
                "zh": format!("这个任务已经做了 {} 分钟还没完成，玩家可能卡住了。", stuck / 60_000),
                "en": format!("This task has gone on for {} minutes, so the player may be stuck.", stuck / 60_000) }));
        }
        let mut v = json!(s);
        v["errors"] = recent.iter().map(|(e, at)| json!({ "message": e.message, "at": at })).collect();
        v["stuckSeconds"] = json!(stuck / 1000);
        v["alerts"] = json!(alerts);
        v
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn kinds(t: &Tracker, now: u64) -> Vec<String> {
        t.snapshot(now)["alerts"].as_array().unwrap().iter().map(|a| a["kind"].as_str().unwrap().to_string()).collect()
    }

    #[test]
    fn mismatch_needs_eight_seconds_of_the_same_pair() {
        let mut t = Tracker::new();
        let bad = json!({"task":"压钉子","expectedArea":"营房","actualArea":"狂奔走廊"});
        t.update(&bad, 1_000);
        t.update(&bad, 8_000);
        assert!(kinds(&t, 8_999).is_empty());
        assert_eq!(kinds(&t, 9_000), ["area-mismatch"]);
        t.update(&json!({"task":"压钉子","expectedArea":"营房","actualArea":"营房"}), 10_000);
        assert!(kinds(&t, 60_000).is_empty());
        t.update(&bad, 60_000);
        assert!(kinds(&t, 61_000).is_empty(), "离开再回来要重新计时");
        t.update(&json!({"expectedArea":"营房"}), 62_000);
        assert!(kinds(&t, 99_000).is_empty(), "缺一个就不判断");
    }

    #[test]
    fn errors_expire_even_when_sent_again() {
        let mut t = Tracker::new();
        let s = json!({"errors":[{"message":"x is not a function","at":5}]});
        t.update(&s, 1_000);
        assert_eq!(kinds(&t, 2_000), ["error"]);
        t.update(&s, 50_000);
        assert!(kinds(&t, 61_001).is_empty());
        t.update(&json!({"errors":[{"message":"x is not a function","at":9}]}), 70_000);
        t.update(&json!({}), 71_000);
        assert_eq!(kinds(&t, 72_000), ["error"], "之后没再提也算");
    }

    #[test]
    fn stuck_resets_when_task_changes() {
        let mut t = Tracker::new();
        t.update(&json!({"task":"开门"}), 0);
        t.update(&json!({"task":"开门"}), 200_000);
        assert!(kinds(&t, 240_000).is_empty());
        assert_eq!(kinds(&t, 241_000), ["stuck"]);
        assert_eq!(t.snapshot(241_000)["stuckSeconds"], 241);
        t.update(&json!({"task":"过桥"}), 242_000);
        assert!(kinds(&t, 243_000).is_empty());
        t.update(&json!({}), 244_000);
        assert!(kinds(&t, 999_000).is_empty(), "没有任务就谈不上卡住");
    }

    #[test]
    fn untrusted_input_is_clipped_and_wrong_types_are_ignored() {
        let long = "长".repeat(5_000);
        let many: Vec<_> = (0..500).map(|i| json!({"message": format!("{i}{long}"), "at": i})).collect();
        let mut t = Tracker::new();
        t.update(&json!({"section":7,"task":long,"note":long,"position":[long],"errors":many,"actualArea":{"a":1}}), 0);
        let s = t.snapshot(0);
        assert_eq!(s["section"], "");
        assert_eq!(s["actualArea"], "");
        assert_eq!(s["position"], Value::Null);
        assert_eq!(s["task"].as_str().unwrap().chars().count(), TEXT + 1);
        assert_eq!(s["errors"].as_array().unwrap().len(), ERRORS);
        assert!(s.to_string().len() < 20_000);
        for bad in [json!(null), json!([1]), json!("x"), json!({"errors":"x"}), json!({"errors":[1,{"at":2}]})] {
            t.update(&bad, 1);
        }
    }
}
