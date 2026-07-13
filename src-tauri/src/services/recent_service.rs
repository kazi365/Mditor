use crate::errors::AppError;
use crate::models::recent_file::{RecentFile, RecentFilesStore};
use crate::services::file_service::{self, extract_filename, normalize_path};
use crate::services::settings_service::ensure_app_dir;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

pub fn recent_path(app_dir: &Path) -> PathBuf {
    app_dir.join("recent-files.json")
}

fn now_millis() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn parent_dir_display(path: &Path) -> String {
    path.parent()
        .map(|p| p.display().to_string())
        .unwrap_or_default()
}

pub fn load_recent_files(app_dir: &Path) -> Result<Vec<RecentFile>, AppError> {
    ensure_app_dir(app_dir)?;
    let path = recent_path(app_dir);
    if !path.exists() {
        return Ok(Vec::new());
    }
    let text = fs::read_to_string(&path)
        .map_err(|e| AppError::ReadFailed(format!("Failed to read {}: {e}", path.display())))?;
    let store: RecentFilesStore = serde_json::from_str(&text).unwrap_or_default();
    let mut files = store.files;
    for item in &mut files {
        let p = PathBuf::from(&item.path);
        item.exists = p.exists() && p.is_file();
        item.filename = extract_filename(&p);
        item.parent_dir = parent_dir_display(&p);
    }
    Ok(files)
}

fn persist(app_dir: &Path, files: &[RecentFile]) -> Result<(), AppError> {
    ensure_app_dir(app_dir)?;
    let store = RecentFilesStore {
        files: files.to_vec(),
    };
    let json = serde_json::to_string_pretty(&store)
        .map_err(|e| AppError::SerializeFailed(e.to_string()))?;
    file_service::write_text_file(&recent_path(app_dir), &json)?;
    Ok(())
}

pub fn add_recent_file(
    app_dir: &Path,
    path: &Path,
    limit: usize,
) -> Result<Vec<RecentFile>, AppError> {
    let normalized = normalize_path(path);
    let display = normalized.display().to_string();
    if display.is_empty() {
        return Err(AppError::InvalidPath(display));
    }

    let mut files = load_recent_files(app_dir)?;
    files.retain(|f| normalize_path(Path::new(&f.path)).display().to_string() != display);

    files.insert(
        0,
        RecentFile {
            path: display.clone(),
            filename: extract_filename(&normalized),
            parent_dir: parent_dir_display(&normalized),
            last_opened_at: now_millis(),
            exists: normalized.exists() && normalized.is_file(),
        },
    );

    // Drop missing files beyond marking; keep them but cap list size.
    let limit = if limit == 0 { 20 } else { limit };
    if files.len() > limit {
        files.truncate(limit);
    }

    persist(app_dir, &files)?;
    Ok(files)
}

pub fn remove_recent_file(app_dir: &Path, path: &Path) -> Result<Vec<RecentFile>, AppError> {
    let display = normalize_path(path).display().to_string();
    let mut files = load_recent_files(app_dir)?;
    files.retain(|f| normalize_path(Path::new(&f.path)).display().to_string() != display);
    persist(app_dir, &files)?;
    Ok(files)
}

pub fn clear_recent_files(app_dir: &Path) -> Result<Vec<RecentFile>, AppError> {
    persist(app_dir, &[])?;
    Ok(Vec::new())
}

/// Replace an old path with a new path in the recent list (dedupe, keep order).
pub fn replace_recent_path(
    app_dir: &Path,
    old_path: &Path,
    new_path: &Path,
    limit: usize,
) -> Result<Vec<RecentFile>, AppError> {
    let old_display = normalize_path(old_path).display().to_string();
    let new_normalized = normalize_path(new_path);
    let new_display = new_normalized.display().to_string();
    if new_display.is_empty() {
        return Err(AppError::InvalidPath(new_display));
    }

    let mut files = load_recent_files(app_dir)?;
    files.retain(|f| {
        let p = normalize_path(Path::new(&f.path)).display().to_string();
        p != old_display && p != new_display
    });

    files.insert(
        0,
        RecentFile {
            path: new_display,
            filename: extract_filename(&new_normalized),
            parent_dir: parent_dir_display(&new_normalized),
            last_opened_at: now_millis(),
            exists: new_normalized.exists() && new_normalized.is_file(),
        },
    );

    let limit = if limit == 0 { 20 } else { limit };
    if files.len() > limit {
        files.truncate(limit);
    }
    persist(app_dir, &files)?;
    Ok(files)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn dedupes_and_limits() {
        let dir = tempdir().unwrap();
        let a = dir.path().join("a.md");
        let b = dir.path().join("b.md");
        fs::write(&a, "a").unwrap();
        fs::write(&b, "b").unwrap();

        add_recent_file(dir.path(), &a, 2).unwrap();
        add_recent_file(dir.path(), &b, 2).unwrap();
        add_recent_file(dir.path(), &a, 2).unwrap();

        let files = load_recent_files(dir.path()).unwrap();
        assert_eq!(files.len(), 2);
        assert_eq!(files[0].filename, "a.md");
        assert_eq!(files[1].filename, "b.md");
    }

    #[test]
    fn removes_path() {
        let dir = tempdir().unwrap();
        let a = dir.path().join("a.md");
        fs::write(&a, "a").unwrap();
        add_recent_file(dir.path(), &a, 10).unwrap();
        let files = remove_recent_file(dir.path(), &a).unwrap();
        assert!(files.is_empty());
    }

    #[test]
    fn marks_missing_files() {
        let dir = tempdir().unwrap();
        let missing = dir.path().join("gone.md");
        add_recent_file(dir.path(), &missing, 10).unwrap();
        let files = load_recent_files(dir.path()).unwrap();
        assert_eq!(files.len(), 1);
        assert!(!files[0].exists);
    }

    #[test]
    fn replaces_old_path() {
        let dir = tempdir().unwrap();
        let a = dir.path().join("a.md");
        let b = dir.path().join("b.md");
        fs::write(&a, "a").unwrap();
        fs::write(&b, "b").unwrap();
        add_recent_file(dir.path(), &a, 10).unwrap();
        let files = replace_recent_path(dir.path(), &a, &b, 10).unwrap();
        assert_eq!(files.len(), 1);
        assert_eq!(files[0].filename, "b.md");
        assert!(!files.iter().any(|f| f.filename == "a.md"));
    }
}
