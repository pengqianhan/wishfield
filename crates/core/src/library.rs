//! 已安装的游戏。装好以后只读，改版另外存放。
use crate::{manifest::{safe_path, Manifest}, Result};
use std::{fs, io, path::{Path, PathBuf}};

#[derive(Clone, Debug)]
pub struct InstalledGame {
    pub manifest: Manifest,
    pub dir: PathBuf,
}

pub struct Library {
    root: PathBuf,
}

const MAX_SIZE: u64 = 4 << 30; // 解压后最多 4 GB
const MAX_FILES: usize = 50_000;

impl Library {
    pub fn new(data: PathBuf) -> Self {
        Self { root: data.join("games") }
    }

    pub fn list(&self) -> Vec<InstalledGame> {
        let mut v: Vec<_> = fs::read_dir(&self.root).into_iter().flatten().flatten()
            .filter(|e| !e.file_name().to_string_lossy().starts_with('.'))
            .filter_map(|e| Manifest::load(&e.path()).ok().map(|manifest| InstalledGame { manifest, dir: e.path() })).collect();
        v.sort_by(|a, b| b.manifest.id.cmp(&a.manifest.id));
        v
    }

    pub fn get(&self, id: &str) -> Result<InstalledGame> {
        self.list().into_iter().find(|g| g.manifest.id == id).ok_or_else(|| format!("没有安装：{id}"))
    }

    /// 安装或更新。先解压到临时文件夹，检查通过才换上，失败不影响已装的
    pub fn install(&self, pack: &Path) -> Result<InstalledGame> {
        fs::create_dir_all(&self.root).map_err(|e| e.to_string())?;
        let tmp = self.root.join(format!(".installing-{}", std::process::id()));
        let _ = fs::remove_dir_all(&tmp);
        let done = self.unpack(pack, &tmp).and_then(|_| Manifest::load(&tmp)).and_then(|manifest| {
            let dir = self.root.join(&manifest.id);
            let old = self.root.join(format!(".old-{}", manifest.id));
            let _ = fs::remove_dir_all(&old);
            let had = dir.exists();
            if had {
                fs::rename(&dir, &old).map_err(|e| e.to_string())?;
            }
            if let Err(e) = fs::rename(&tmp, &dir) {
                if had {
                    let _ = fs::rename(&old, &dir);
                }
                return Err(e.to_string());
            }
            let _ = fs::remove_dir_all(&old);
            Ok(InstalledGame { manifest, dir })
        });
        let _ = fs::remove_dir_all(&tmp);
        done
    }

    fn unpack(&self, pack: &Path, to: &Path) -> Result<()> {
        let err = |e: String| format!("游戏包打不开：{e}");
        let mut zip = zip::ZipArchive::new(io::BufReader::new(fs::File::open(pack).map_err(|e| err(e.to_string()))?)).map_err(|e| err(e.to_string()))?;
        if zip.len() > MAX_FILES {
            return Err("游戏包里的文件太多".into());
        }
        let mut left = MAX_SIZE;
        for i in 0..zip.len() {
            let mut f = zip.by_index(i).map_err(|e| err(e.to_string()))?;
            let name = f.name().trim_end_matches('/').to_string();
            if !safe_path(&name) || f.is_symlink() {
                return Err(format!("游戏包里有不安全的路径：{name}"));
            }
            let path = to.join(&name);
            if f.is_dir() {
                fs::create_dir_all(&path).map_err(|e| e.to_string())?;
                continue;
            }
            fs::create_dir_all(path.parent().unwrap()).map_err(|e| e.to_string())?;
            let mut out = fs::File::create(&path).map_err(|e| e.to_string())?;
            let n = io::copy(&mut io::Read::take(&mut f, left + 1), &mut out).map_err(|e| err(e.to_string()))?;
            left = left.checked_sub(n).ok_or("游戏包解压后太大")?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    fn pack(files: &[(&str, &str)]) -> tempfile::NamedTempFile {
        let t = tempfile::NamedTempFile::new().unwrap();
        let mut z = zip::ZipWriter::new(t.reopen().unwrap());
        for (n, c) in files {
            z.start_file(*n, zip::write::SimpleFileOptions::default()).unwrap();
            z.write_all(c.as_bytes()).unwrap();
        }
        z.finish().unwrap();
        t
    }
    const M: &str = r#"{"schema":1,"id":"demo","version":"1.0.0","title":{"zh":"试","en":"T"},"summary":{"zh":"试","en":"T"},"entry":"index.html","players":{"min":1,"max":2},"pad":{"buttons":[]},"guide":{"zh":"g.md","en":"g.md"}}"#;
    #[test]
    fn install_update_and_refuse() {
        let d = tempfile::tempdir().unwrap();
        let lib = Library::new(d.path().into());
        lib.install(pack(&[("game.json", M), ("index.html", "1"), ("g.md", "")]).path()).unwrap();
        lib.install(pack(&[("game.json", M), ("index.html", "2"), ("g.md", "")]).path()).unwrap();
        let g = lib.get("demo").unwrap();
        assert_eq!(fs::read_to_string(g.dir.join("index.html")).unwrap(), "2");
        for bad in [&[("game.json", M), ("../evil", "x")][..], &[("game.json", M)][..], &[("index.html", "")][..]] {
            assert!(lib.install(pack(bad).path()).is_err());
        }
        assert_eq!(fs::read_to_string(g.dir.join("index.html")).unwrap(), "2"); // 失败不影响已装的
        assert!(!d.path().join("evil").exists() && lib.list().len() == 1);
    }
}
