use crate::errors::AppError;
use crate::models::document::RenameDocumentFileResult;
use crate::services::file_service::{extract_filename, is_supported_extension, normalize_path};
use std::fs;
use std::path::Path;
use std::time::UNIX_EPOCH;

const ALLOWED_EXTENSIONS: &[&str] = &["md", "markdown", "txt"];

#[cfg(windows)]
const WINDOWS_RESERVED: &[&str] = &[
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

/// Sanitize a user-provided file name for rename/save-as defaults.
/// Rejects path separators and traversal; may append `.md`.
pub fn sanitize_file_name(raw: &str) -> Result<String, AppError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(AppError::InvalidFileName(
            "File name cannot be empty".to_string(),
        ));
    }
    if trimmed == "." || trimmed == ".." {
        return Err(AppError::InvalidFileName(trimmed.to_string()));
    }
    if trimmed.contains('/') || trimmed.contains('\\') {
        return Err(AppError::InvalidFileName(
            "File name cannot contain path separators".to_string(),
        ));
    }
    if trimmed.contains('\0') {
        return Err(AppError::InvalidFileName(
            "File name contains invalid characters".to_string(),
        ));
    }

    #[cfg(windows)]
    {
        const ILLEGAL: [char; 9] = ['<', '>', ':', '"', '/', '\\', '|', '?', '*'];
        if trimmed
            .chars()
            .any(|c| ILLEGAL.contains(&c) || c.is_control())
        {
            return Err(AppError::InvalidFileName(format!(
                "File name contains illegal characters: {trimmed}"
            )));
        }
        if trimmed.ends_with(' ') || trimmed.ends_with('.') {
            return Err(AppError::InvalidFileName(
                "Windows file names cannot end with a space or period".to_string(),
            ));
        }
        let stem = Path::new(trimmed)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or(trimmed);
        if WINDOWS_RESERVED
            .iter()
            .any(|reserved| stem.eq_ignore_ascii_case(reserved))
        {
            return Err(AppError::InvalidFileName(format!(
                "Reserved Windows device name: {stem}"
            )));
        }
    }

    let with_ext = ensure_markdown_extension(trimmed);
    let path = Path::new(&with_ext);
    if !is_allowed_extension(path) {
        return Err(AppError::UnsupportedFileType(with_ext));
    }
    // Final guard: still a single component.
    if path.components().count() != 1 {
        return Err(AppError::InvalidFileName(
            "File name must not include a directory".to_string(),
        ));
    }
    Ok(with_ext)
}

fn ensure_markdown_extension(name: &str) -> String {
    let path = Path::new(name);
    if path
        .extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| {
            ALLOWED_EXTENSIONS
                .iter()
                .any(|allowed| ext.eq_ignore_ascii_case(allowed))
        })
    {
        name.to_string()
    } else {
        format!("{name}.md")
    }
}

fn is_allowed_extension(path: &Path) -> bool {
    is_supported_extension(path)
}

fn modified_time_millis(path: &Path) -> Result<i64, AppError> {
    let meta = fs::metadata(path).map_err(|e| map_io(e, &path.display().to_string()))?;
    let modified = meta
        .modified()
        .map_err(|e| AppError::RenameFailed(e.to_string()))?;
    let duration = modified
        .duration_since(UNIX_EPOCH)
        .map_err(|e| AppError::Unknown(e.to_string()))?;
    Ok(duration.as_millis() as i64)
}

fn map_io(err: std::io::Error, path: &str) -> AppError {
    match err.kind() {
        std::io::ErrorKind::NotFound => AppError::FileNotFound(path.to_string()),
        std::io::ErrorKind::PermissionDenied => AppError::PermissionDenied(path.to_string()),
        std::io::ErrorKind::AlreadyExists => AppError::FileAlreadyExists(path.to_string()),
        _ => AppError::RenameFailed(format!("{path}: {err}")),
    }
}

pub fn rename_document_file(
    current_path: &Path,
    new_file_name: &str,
) -> Result<RenameDocumentFileResult, AppError> {
    let current = normalize_path(current_path);
    let current_display = current.display().to_string();
    if current_display.is_empty() {
        return Err(AppError::InvalidPath(current_display));
    }
    if !current.exists() {
        return Err(AppError::FileNotFound(current_display));
    }
    if !current.is_file() {
        return Err(AppError::InvalidPath(format!(
            "{current_display} is not a regular file"
        )));
    }

    let safe_name = sanitize_file_name(new_file_name)?;
    let parent = current.parent().unwrap_or_else(|| Path::new("."));
    let new_path = parent.join(&safe_name);
    let new_display = new_path.display().to_string();

    // Same path (case-insensitive on Windows) → no-op success.
    #[cfg(windows)]
    let same = current_display.eq_ignore_ascii_case(&new_display);
    #[cfg(not(windows))]
    let same = current == new_path;

    if same {
        return Ok(RenameDocumentFileResult {
            old_path: current_display,
            new_path: new_display,
            file_name: extract_filename(&new_path),
            modified_time: modified_time_millis(&current)?,
        });
    }

    if new_path.exists() {
        return Err(AppError::FileAlreadyExists(new_display));
    }

    fs::rename(&current, &new_path).map_err(|e| map_io(e, &current_display))?;

    Ok(RenameDocumentFileResult {
        old_path: current_display,
        new_path: new_path.display().to_string(),
        file_name: safe_name,
        modified_time: modified_time_millis(&new_path)?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

    #[test]
    fn renames_normally() {
        let dir = tempdir().unwrap();
        let old = dir.path().join("old.md");
        fs::write(&old, "# hi").unwrap();
        let result = rename_document_file(&old, "new.md").unwrap();
        assert_eq!(result.file_name, "new.md");
        assert!(!old.exists());
        assert!(Path::new(&result.new_path).exists());
        assert_eq!(fs::read_to_string(&result.new_path).unwrap(), "# hi");
    }

    #[test]
    fn supports_chinese_names() {
        let dir = tempdir().unwrap();
        let old = dir.path().join("旧.md");
        fs::write(&old, "内容").unwrap();
        let result = rename_document_file(&old, "项目计划").unwrap();
        assert_eq!(result.file_name, "项目计划.md");
        assert_eq!(fs::read_to_string(&result.new_path).unwrap(), "内容");
    }

    #[test]
    fn auto_appends_extension() {
        assert_eq!(sanitize_file_name("notes").unwrap(), "notes.md");
        assert_eq!(sanitize_file_name("notes.txt").unwrap(), "notes.txt");
    }

    #[test]
    fn rejects_path_separators() {
        assert!(matches!(
            sanitize_file_name("../evil.md"),
            Err(AppError::InvalidFileName(_))
        ));
        assert!(matches!(
            sanitize_file_name("a/b.md"),
            Err(AppError::InvalidFileName(_))
        ));
    }

    #[test]
    fn rejects_existing_target() {
        let dir = tempdir().unwrap();
        let a = dir.path().join("a.md");
        let b = dir.path().join("b.md");
        fs::write(&a, "a").unwrap();
        fs::write(&b, "b").unwrap();
        let err = rename_document_file(&a, "b.md").unwrap_err();
        assert!(matches!(err, AppError::FileAlreadyExists(_)));
    }

    #[test]
    fn rejects_missing_source() {
        let dir = tempdir().unwrap();
        let missing = dir.path().join("gone.md");
        let err = rename_document_file(&missing, "x.md").unwrap_err();
        assert!(matches!(err, AppError::FileNotFound(_)));
    }

    #[cfg(windows)]
    #[test]
    fn rejects_illegal_and_reserved() {
        assert!(matches!(
            sanitize_file_name("a:b.md"),
            Err(AppError::InvalidFileName(_))
        ));
        assert!(matches!(
            sanitize_file_name("CON.md"),
            Err(AppError::InvalidFileName(_))
        ));
        assert!(matches!(
            sanitize_file_name("note."),
            Err(AppError::InvalidFileName(_))
        ));
    }
}
