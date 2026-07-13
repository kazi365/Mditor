use crate::errors::AppError;
use crate::models::document::{FileMetadata, ReadFileResult, WriteFileResult};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

/// Maximum file size for open operations (20 MiB).
pub const MAX_FILE_SIZE: u64 = 20 * 1024 * 1024;

const ALLOWED_EXTENSIONS: &[&str] = &["md", "markdown", "txt"];

pub fn is_supported_extension(path: &Path) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| {
            ALLOWED_EXTENSIONS
                .iter()
                .any(|allowed| ext.eq_ignore_ascii_case(allowed))
        })
        .unwrap_or(false)
}

pub fn strip_utf8_bom(content: &str) -> String {
    content
        .strip_prefix('\u{FEFF}')
        .unwrap_or(content)
        .to_string()
}

pub fn extract_filename(path: &Path) -> String {
    path.file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("untitled.md")
        .to_string()
}

pub fn normalize_path(path: &Path) -> PathBuf {
    // Best-effort normalization without requiring the path to exist.
    let mut normalized = PathBuf::new();
    for component in path.components() {
        match component {
            std::path::Component::ParentDir => {
                let _ = normalized.pop();
            }
            std::path::Component::CurDir => {}
            other => normalized.push(other.as_os_str()),
        }
    }
    normalized
}

fn modified_time_millis(meta: &fs::Metadata) -> Result<i64, AppError> {
    let modified = meta
        .modified()
        .map_err(|e| AppError::ReadFailed(e.to_string()))?;
    system_time_to_millis(modified)
}

fn system_time_to_millis(time: SystemTime) -> Result<i64, AppError> {
    let duration = time
        .duration_since(UNIX_EPOCH)
        .map_err(|e| AppError::Unknown(e.to_string()))?;
    Ok(duration.as_millis() as i64)
}

pub fn validate_text_file(path: &Path) -> Result<(), AppError> {
    let display = path.display().to_string();
    if path.as_os_str().is_empty() {
        return Err(AppError::InvalidPath(display));
    }
    if !path.exists() {
        return Err(AppError::FileNotFound(display));
    }
    if !path.is_file() {
        return Err(AppError::InvalidPath(format!(
            "{display} is not a regular file"
        )));
    }
    if !is_supported_extension(path) {
        return Err(AppError::UnsupportedFileType(display));
    }
    Ok(())
}

pub fn read_text_file(path: &Path) -> Result<ReadFileResult, AppError> {
    let path = normalize_path(path);
    validate_text_file(&path)?;
    let display = path.display().to_string();

    let meta = fs::metadata(&path).map_err(|e| map_io_error(e, &display))?;
    if meta.len() > MAX_FILE_SIZE {
        return Err(AppError::FileTooLarge(format!(
            "{display} exceeds the {} byte limit",
            MAX_FILE_SIZE
        )));
    }

    let bytes = fs::read(&path).map_err(|e| map_io_error(e, &display))?;
    let content = String::from_utf8(bytes)
        .map_err(|_| AppError::ReadFailed(format!("{display} is not valid UTF-8")))?;
    let content = strip_utf8_bom(&content);

    Ok(ReadFileResult {
        path: display,
        filename: extract_filename(&path),
        content,
        modified_time: modified_time_millis(&meta)?,
        file_size: meta.len(),
    })
}

pub fn write_text_file(path: &Path, content: &str) -> Result<WriteFileResult, AppError> {
    let path = normalize_path(path);
    let display = path.display().to_string();

    if path.as_os_str().is_empty() {
        return Err(AppError::InvalidPath(display));
    }

    // Only allow creating the immediate parent if it already exists as a directory.
    // Do not recursively create deep arbitrary directories.
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() && !parent.exists() {
            return Err(AppError::WriteFailed(format!(
                "Parent directory does not exist: {}",
                parent.display()
            )));
        }
        if parent.exists() && !parent.is_dir() {
            return Err(AppError::WriteFailed(format!(
                "Parent path is not a directory: {}",
                parent.display()
            )));
        }
    }

    let parent = path.parent().unwrap_or_else(|| Path::new("."));
    let file_stem = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("untitled.md");
    let temp_name = format!(".{file_stem}.{}.tmp", std::process::id());
    let temp_path = parent.join(temp_name);

    let write_temp = || -> Result<usize, AppError> {
        let mut file = fs::File::create(&temp_path).map_err(|e| {
            AppError::WriteFailed(format!(
                "Failed to create temp file {}: {e}",
                temp_path.display()
            ))
        })?;
        file.write_all(content.as_bytes()).map_err(|e| {
            AppError::WriteFailed(format!(
                "Failed to write temp file {}: {e}",
                temp_path.display()
            ))
        })?;
        file.sync_all().map_err(|e| {
            AppError::WriteFailed(format!(
                "Failed to sync temp file {}: {e}",
                temp_path.display()
            ))
        })?;
        Ok(content.len())
    };

    let bytes_written = match write_temp() {
        Ok(n) => n,
        Err(err) => {
            let _ = fs::remove_file(&temp_path);
            return Err(err);
        }
    };

    // Atomic replace where possible. On Windows, rename onto an existing
    // file can fail, so remove the target first as a controlled fallback.
    if let Err(err) = fs::rename(&temp_path, &path) {
        if path.exists() {
            if let Err(remove_err) = fs::remove_file(&path) {
                let _ = fs::remove_file(&temp_path);
                return Err(AppError::WriteFailed(format!(
                    "Failed to replace {display}: {remove_err} (rename: {err})"
                )));
            }
            if let Err(retry_err) = fs::rename(&temp_path, &path) {
                let _ = fs::remove_file(&temp_path);
                return Err(AppError::WriteFailed(format!(
                    "Failed to move temp file into place for {display}: {retry_err}"
                )));
            }
        } else {
            let _ = fs::remove_file(&temp_path);
            return Err(AppError::WriteFailed(format!(
                "Failed to move temp file into place for {display}: {err}"
            )));
        }
    }

    let meta = fs::metadata(&path).map_err(|e| AppError::WriteFailed(e.to_string()))?;
    Ok(WriteFileResult {
        path: display,
        bytes_written,
        modified_time: modified_time_millis(&meta)?,
    })
}

pub fn get_file_metadata(path: &Path) -> Result<FileMetadata, AppError> {
    let path = normalize_path(path);
    if path.as_os_str().is_empty() {
        return Err(AppError::InvalidPath(String::new()));
    }
    if !path.exists() {
        return Ok(FileMetadata {
            exists: false,
            modified_time: None,
            file_size: None,
        });
    }
    if !path.is_file() {
        return Ok(FileMetadata {
            exists: false,
            modified_time: None,
            file_size: None,
        });
    }
    let meta = fs::metadata(&path).map_err(|e| AppError::ReadFailed(e.to_string()))?;
    Ok(FileMetadata {
        exists: true,
        modified_time: Some(modified_time_millis(&meta)?),
        file_size: Some(meta.len()),
    })
}

fn map_io_error(err: std::io::Error, path: &str) -> AppError {
    match err.kind() {
        std::io::ErrorKind::NotFound => AppError::FileNotFound(path.to_string()),
        std::io::ErrorKind::PermissionDenied => AppError::PermissionDenied(path.to_string()),
        _ => AppError::ReadFailed(format!("{path}: {err}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

    #[test]
    fn supported_extension_check() {
        assert!(is_supported_extension(Path::new("a.md")));
        assert!(is_supported_extension(Path::new("a.Markdown")));
        assert!(is_supported_extension(Path::new("a.txt")));
        assert!(!is_supported_extension(Path::new("a.doc")));
        assert!(!is_supported_extension(Path::new("a")));
    }

    #[test]
    fn strips_bom() {
        assert_eq!(strip_utf8_bom("\u{FEFF}hello"), "hello");
        assert_eq!(strip_utf8_bom("hello"), "hello");
    }

    #[test]
    fn extracts_filename() {
        assert_eq!(extract_filename(Path::new("/tmp/demo.md")), "demo.md");
    }

    #[test]
    fn normalizes_dot_segments() {
        let path = normalize_path(Path::new("/tmp/a/../b/./c.md"));
        assert!(path.ends_with(Path::new("b/c.md")) || path.ends_with("b\\c.md"));
    }

    #[test]
    fn atomic_write_and_read() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("note.md");
        let result = write_text_file(&path, "# Hello\n").unwrap();
        assert_eq!(result.bytes_written, "# Hello\n".len());
        assert!(path.exists());

        let read = read_text_file(&path).unwrap();
        assert_eq!(read.content, "# Hello\n");
        assert_eq!(read.filename, "note.md");
    }

    #[test]
    fn read_rejects_unsupported_type() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("note.docx");
        fs::write(&path, "x").unwrap();
        let err = read_text_file(&path).unwrap_err();
        assert!(matches!(err, AppError::UnsupportedFileType(_)));
    }

    #[test]
    fn write_refuses_missing_parent() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("missing").join("note.md");
        let err = write_text_file(&path, "x").unwrap_err();
        assert!(matches!(err, AppError::WriteFailed(_)));
    }

    #[test]
    fn metadata_for_missing_file() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("gone.md");
        let meta = get_file_metadata(&path).unwrap();
        assert!(!meta.exists);
    }
}
