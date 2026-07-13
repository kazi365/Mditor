use crate::errors::AppError;
use crate::models::asset::{AssetMetadata, AssetMigration, ImageAssetResult};
use std::fs;
use std::io::Read;
use std::path::{Component, Path, PathBuf};

pub const MAX_IMAGE_BYTES: u64 = 20 * 1024 * 1024;

#[derive(Debug, Clone, Copy)]
struct ImageKind {
    extension: &'static str,
    mime: &'static str,
}

fn detect_image_kind(bytes: &[u8]) -> Option<ImageKind> {
    if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Some(ImageKind {
            extension: "png",
            mime: "image/png",
        });
    }
    if bytes.starts_with(&[0xff, 0xd8, 0xff]) {
        return Some(ImageKind {
            extension: "jpg",
            mime: "image/jpeg",
        });
    }
    if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        return Some(ImageKind {
            extension: "gif",
            mime: "image/gif",
        });
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some(ImageKind {
            extension: "webp",
            mime: "image/webp",
        });
    }
    None
}

fn inspect_file(path: &Path) -> Result<(ImageKind, u64), AppError> {
    let metadata = fs::metadata(path)
        .map_err(|_| AppError::FileNotFound(path.display().to_string()))?;
    if !metadata.is_file() {
        return Err(AppError::InvalidPath(path.display().to_string()));
    }
    if metadata.len() > MAX_IMAGE_BYTES {
        return Err(AppError::FileTooLarge(path.display().to_string()));
    }
    let mut file =
        fs::File::open(path).map_err(|e| AppError::ReadFailed(e.to_string()))?;
    let mut header = [0_u8; 16];
    let read = file
        .read(&mut header)
        .map_err(|e| AppError::ReadFailed(e.to_string()))?;
    let kind = detect_image_kind(&header[..read])
        .ok_or_else(|| AppError::UnsupportedFileType(path.display().to_string()))?;
    Ok((kind, metadata.len()))
}

fn sanitize_stem(value: &str) -> String {
    let stem = Path::new(value)
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("image")
        .trim();
    let cleaned: String = stem
        .chars()
        .map(|ch| {
            if ch.is_control() || matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*')
            {
                '_'
            } else {
                ch
            }
        })
        .collect();
    let cleaned = cleaned.trim_matches([' ', '.']);
    if cleaned.is_empty() {
        "image".to_string()
    } else {
        cleaned.chars().take(96).collect()
    }
}

fn unique_target(directory: &Path, preferred_name: &str, extension: &str) -> PathBuf {
    let stem = sanitize_stem(preferred_name);
    for index in 0..10_000 {
        let name = if index == 0 {
            format!("{stem}.{extension}")
        } else {
            format!("{stem}-{index}.{extension}")
        };
        let candidate = directory.join(name);
        if !candidate.exists() {
            return candidate;
        }
    }
    directory.join(format!("image-{}.{}", chrono::Utc::now().timestamp_millis(), extension))
}

fn validate_session_id(session_id: &str) -> Result<&str, AppError> {
    if session_id.is_empty()
        || session_id.len() > 80
        || !session_id
            .chars()
            .all(|ch| ch.is_ascii_alphanumeric() || ch == '-' || ch == '_')
    {
        return Err(AppError::InvalidPath("invalid draft session id".to_string()));
    }
    Ok(session_id)
}

fn target_directory(
    document_path: Option<&Path>,
    cache_dir: &Path,
    session_id: &str,
) -> Result<(PathBuf, bool), AppError> {
    if let Some(document_path) = document_path {
        let parent = document_path
            .parent()
            .ok_or_else(|| AppError::InvalidPath(document_path.display().to_string()))?;
        return Ok((parent.join("assets"), false));
    }
    let session = validate_session_id(session_id)?;
    Ok((cache_dir.join("draft-assets").join(session), true))
}

fn path_to_string(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

fn asset_result(path: &Path, kind: ImageKind, size: u64, draft: bool) -> ImageAssetResult {
    let file_name = path
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("image")
        .to_string();
    ImageAssetResult {
        absolute_path: path_to_string(path),
        relative_path: if draft {
            path_to_string(path)
        } else {
            format!("assets/{file_name}")
        },
        file_name,
        mime_type: kind.mime.to_string(),
        file_size: size,
        is_draft: draft,
    }
}

pub fn import_image_asset(
    source_path: &Path,
    document_path: Option<&Path>,
    cache_dir: &Path,
    session_id: &str,
    preferred_file_name: Option<&str>,
) -> Result<ImageAssetResult, AppError> {
    let (kind, size) = inspect_file(source_path)?;
    let (directory, draft) = target_directory(document_path, cache_dir, session_id)?;
    fs::create_dir_all(&directory).map_err(|e| AppError::WriteFailed(e.to_string()))?;
    let preferred = preferred_file_name
        .or_else(|| source_path.file_name().and_then(|value| value.to_str()))
        .unwrap_or("image");
    let target = unique_target(&directory, preferred, kind.extension);
    fs::copy(source_path, &target).map_err(|e| AppError::WriteFailed(e.to_string()))?;
    Ok(asset_result(&target, kind, size, draft))
}

pub fn write_clipboard_image(
    bytes: &[u8],
    document_path: Option<&Path>,
    cache_dir: &Path,
    session_id: &str,
    preferred_file_name: Option<&str>,
) -> Result<ImageAssetResult, AppError> {
    if bytes.len() as u64 > MAX_IMAGE_BYTES {
        return Err(AppError::FileTooLarge("clipboard image".to_string()));
    }
    let kind = detect_image_kind(bytes)
        .ok_or_else(|| AppError::UnsupportedFileType("clipboard image".to_string()))?;
    let (directory, draft) = target_directory(document_path, cache_dir, session_id)?;
    fs::create_dir_all(&directory).map_err(|e| AppError::WriteFailed(e.to_string()))?;
    let target = unique_target(
        &directory,
        preferred_file_name.unwrap_or("clipboard-image"),
        kind.extension,
    );
    fs::write(&target, bytes).map_err(|e| AppError::WriteFailed(e.to_string()))?;
    Ok(asset_result(&target, kind, bytes.len() as u64, draft))
}

pub fn migrate_draft_assets(
    draft_paths: &[PathBuf],
    document_path: &Path,
    cache_dir: &Path,
    session_id: &str,
) -> Result<Vec<AssetMigration>, AppError> {
    let draft_root = cache_dir
        .join("draft-assets")
        .join(validate_session_id(session_id)?);
    let canonical_root = draft_root
        .canonicalize()
        .map_err(|_| AppError::InvalidPath(path_to_string(&draft_root)))?;
    let parent = document_path
        .parent()
        .ok_or_else(|| AppError::InvalidPath(path_to_string(document_path)))?;
    let assets_dir = parent.join("assets");
    fs::create_dir_all(&assets_dir).map_err(|e| AppError::WriteFailed(e.to_string()))?;

    let mut migrated = Vec::with_capacity(draft_paths.len());
    for old_path in draft_paths {
        let canonical = old_path
            .canonicalize()
            .map_err(|_| AppError::FileNotFound(path_to_string(old_path)))?;
        if !canonical.starts_with(&canonical_root) {
            return Err(AppError::PermissionDenied(path_to_string(old_path)));
        }
        let (kind, _) = inspect_file(&canonical)?;
        let preferred = canonical
            .file_name()
            .and_then(|value| value.to_str())
            .unwrap_or("image");
        let target = unique_target(&assets_dir, preferred, kind.extension);
        fs::copy(&canonical, &target).map_err(|e| AppError::WriteFailed(e.to_string()))?;
        let file_name = target
            .file_name()
            .and_then(|value| value.to_str())
            .unwrap_or("image")
            .to_string();
        migrated.push(AssetMigration {
            old_path: path_to_string(old_path),
            absolute_path: path_to_string(&target),
            relative_path: format!("assets/{file_name}"),
            file_name,
        });
    }
    Ok(migrated)
}

pub fn delete_draft_assets(
    cache_dir: &Path,
    session_id: &str,
) -> Result<(), AppError> {
    let root = cache_dir
        .join("draft-assets")
        .join(validate_session_id(session_id)?);
    if root.exists() {
        fs::remove_dir_all(&root).map_err(|e| AppError::WriteFailed(e.to_string()))?;
    }
    Ok(())
}

pub fn get_asset_metadata(path: &Path) -> Result<AssetMetadata, AppError> {
    let (kind, size) = inspect_file(path)?;
    Ok(AssetMetadata {
        absolute_path: path_to_string(path),
        file_name: path
            .file_name()
            .and_then(|value| value.to_str())
            .unwrap_or("image")
            .to_string(),
        mime_type: kind.mime.to_string(),
        file_size: size,
    })
}

pub fn validate_asset_path(
    asset_path: &Path,
    document_path: Option<&Path>,
    cache_dir: &Path,
    session_id: &str,
) -> Result<PathBuf, AppError> {
    if asset_path
        .components()
        .any(|component| matches!(component, Component::ParentDir))
    {
        return Err(AppError::InvalidPath(path_to_string(asset_path)));
    }
    let candidate = if asset_path.is_absolute() {
        asset_path.to_path_buf()
    } else if let Some(document_path) = document_path {
        document_path
            .parent()
            .ok_or_else(|| AppError::InvalidPath(path_to_string(document_path)))?
            .join(asset_path)
    } else {
        // Relative draft refs are not supported without a document; treat as under session.
        let (draft_root, _) = target_directory(None, cache_dir, session_id)?;
        draft_root.join(asset_path)
    };
    let canonical = candidate
        .canonicalize()
        .map_err(|_| AppError::FileNotFound(path_to_string(&candidate)))?;

    // Allow both document assets/ and this session's draft-assets/.
    // Saved docs may still reference draft absolute paths until migration.
    let mut allowed_roots: Vec<PathBuf> = Vec::new();
    let (draft_root, _) = target_directory(None, cache_dir, session_id)?;
    allowed_roots.push(draft_root);
    if document_path.is_some() {
        let (doc_root, _) = target_directory(document_path, cache_dir, session_id)?;
        allowed_roots.push(doc_root);
    }

    let allowed = allowed_roots.iter().any(|root| {
        root.canonicalize()
            .map(|canonical_root| canonical.starts_with(&canonical_root))
            .unwrap_or(false)
    });
    if !allowed {
        return Err(AppError::PermissionDenied(path_to_string(asset_path)));
    }
    Ok(canonical)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn detects_supported_magic_and_rejects_svg() {
        assert_eq!(detect_image_kind(b"\x89PNG\r\n\x1a\n").unwrap().mime, "image/png");
        assert_eq!(detect_image_kind(&[0xff, 0xd8, 0xff]).unwrap().mime, "image/jpeg");
        assert!(detect_image_kind(b"<svg></svg>").is_none());
    }

    #[test]
    fn creates_unique_names() {
        let dir = tempdir().unwrap();
        fs::write(dir.path().join("image.png"), b"x").unwrap();
        assert_eq!(
            unique_target(dir.path(), "image.png", "png")
                .file_name()
                .unwrap(),
            "image-1.png"
        );
    }

    #[test]
    fn clipboard_image_goes_to_draft_cache() {
        let dir = tempdir().unwrap();
        let bytes = b"\x89PNG\r\n\x1a\nrest";
        let result =
            write_clipboard_image(bytes, None, dir.path(), "session-1", None).unwrap();
        assert!(result.is_draft);
        assert!(Path::new(&result.absolute_path).exists());
    }

    #[test]
    fn validate_allows_draft_path_even_when_document_is_set() {
        let cache = tempdir().unwrap();
        let docs = tempdir().unwrap();
        let doc = docs.path().join("note.md");
        fs::write(&doc, b"# hi").unwrap();
        let bytes = b"\x89PNG\r\n\x1a\nrest";
        let draft =
            write_clipboard_image(bytes, None, cache.path(), "session-1", Some("pic")).unwrap();
        let draft_path = PathBuf::from(&draft.absolute_path);

        let allowed = validate_asset_path(
            &draft_path,
            Some(&doc),
            cache.path(),
            "session-1",
        )
        .unwrap();
        assert_eq!(allowed, draft_path.canonicalize().unwrap());
    }

    #[test]
    fn migrates_drafts_without_deleting_source() {
        let dir = tempdir().unwrap();
        let document_dir = dir.path().join("docs");
        fs::create_dir_all(&document_dir).unwrap();
        let document = document_dir.join("article.md");
        let bytes = b"\x89PNG\r\n\x1a\nrest";
        let draft =
            write_clipboard_image(bytes, None, dir.path(), "session-1", Some("截图.png"))
                .unwrap();
        let migrations = migrate_draft_assets(
            &[PathBuf::from(&draft.absolute_path)],
            &document,
            dir.path(),
            "session-1",
        )
        .unwrap();
        assert_eq!(migrations.len(), 1);
        assert_eq!(migrations[0].relative_path, "assets/截图.png");
        assert!(Path::new(&draft.absolute_path).exists());
        assert!(Path::new(&migrations[0].absolute_path).exists());
    }

    #[test]
    fn rejects_invalid_draft_session() {
        let dir = tempdir().unwrap();
        let result = write_clipboard_image(
            b"\x89PNG\r\n\x1a\nrest",
            None,
            dir.path(),
            "../escape",
            None,
        );
        assert!(matches!(result, Err(AppError::InvalidPath(_))));
    }
}
