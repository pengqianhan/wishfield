//! 平台核心，不依赖外壳。
pub mod agents;
pub mod ask;
pub mod hub;
pub mod library;
pub mod manifest;
pub mod mods;
pub mod notes;
pub mod state;

pub type Result<T> = std::result::Result<T, String>;

#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum Lang {
    #[default]
    Zh,
    En,
}
