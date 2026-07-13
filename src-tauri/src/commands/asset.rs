use crate::commands::map_err;
use crate::errors::ErrorPayload;
use crate::models::asset::{AssetMetadata, AssetMigration, ImageAssetResult};
use crate::services::asset_service;
use serde::Deserialize;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportImageAssetInput {
    pub source_path: String,
    pub document_path: Option<String>,
    pub session_id: String,
    pub preferred_file_name: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WriteClipboardImageInput {
    pub bytes: Vec<u8>,
    pub document_path: Option<String>,
    pub session_id: String,
    pub preferred_file_name: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MigrateDraftAssetsInput {
    pub draft_paths: Vec<String>,
    pub document_path: String,
    pub session_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteDraftAssetsInput {
    pub session_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AssetPathInput {
    pub asset_path: String,
    pub document_path: Option<String>,
    pub session_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RelativeLinkInput {
    pub link_path: String,
    pub document_path: String,
}

fn cache_dir(app: &AppHandle) -> Result<PathBuf, ErrorPayload> {
    app.path()
        .app_cache_dir()
        .map_err(|error| map_err(crate::errors::AppError::SettingsFailed(error.to_string())))
}

#[tauri::command]
pub fn import_image_asset(
    app: AppHandle,
    input: ImportImageAssetInput,
) -> Result<ImageAssetResult, ErrorPayload> {
    let cache = cache_dir(&app)?;
    let document = input.document_path.as_deref().map(PathBuf::from);
    asset_service::import_image_asset(
        &PathBuf::from(input.source_path),
        document.as_deref(),
        &cache,
        &input.session_id,
        input.preferred_file_name.as_deref(),
    )
    .map_err(map_err)
}

#[tauri::command]
pub fn write_clipboard_image(
    app: AppHandle,
    input: WriteClipboardImageInput,
) -> Result<ImageAssetResult, ErrorPayload> {
    let cache = cache_dir(&app)?;
    let document = input.document_path.as_deref().map(PathBuf::from);
    asset_service::write_clipboard_image(
        &input.bytes,
        document.as_deref(),
        &cache,
        &input.session_id,
        input.preferred_file_name.as_deref(),
    )
    .map_err(map_err)
}

#[tauri::command]
pub fn migrate_draft_assets(
    app: AppHandle,
    input: MigrateDraftAssetsInput,
) -> Result<Vec<AssetMigration>, ErrorPayload> {
    let cache = cache_dir(&app)?;
    let paths = input
        .draft_paths
        .into_iter()
        .map(PathBuf::from)
        .collect::<Vec<_>>();
    asset_service::migrate_draft_assets(
        &paths,
        &PathBuf::from(input.document_path),
        &cache,
        &input.session_id,
    )
    .map_err(map_err)
}

#[tauri::command]
pub fn delete_draft_assets(
    app: AppHandle,
    input: DeleteDraftAssetsInput,
) -> Result<(), ErrorPayload> {
    asset_service::delete_draft_assets(&cache_dir(&app)?, &input.session_id).map_err(map_err)
}

#[tauri::command]
pub fn get_asset_metadata(
    app: AppHandle,
    input: AssetPathInput,
) -> Result<AssetMetadata, ErrorPayload> {
    let cache = cache_dir(&app)?;
    let document = input.document_path.as_deref().map(PathBuf::from);
    let path = asset_service::validate_asset_path(
        &PathBuf::from(input.asset_path),
        document.as_deref(),
        &cache,
        &input.session_id,
    )
    .map_err(map_err)?;
    asset_service::get_asset_metadata(&path).map_err(map_err)
}

#[tauri::command]
pub fn validate_asset_path(
    app: AppHandle,
    input: AssetPathInput,
) -> Result<String, ErrorPayload> {
    let cache = cache_dir(&app)?;
    let document = input.document_path.as_deref().map(PathBuf::from);
    asset_service::validate_asset_path(
        &PathBuf::from(input.asset_path),
        document.as_deref(),
        &cache,
        &input.session_id,
    )
    .map(|path| path.to_string_lossy().into_owned())
    .map_err(map_err)
}

#[tauri::command]
pub fn read_asset_bytes(
    app: AppHandle,
    input: AssetPathInput,
) -> Result<Vec<u8>, ErrorPayload> {
    let cache = cache_dir(&app)?;
    let document = input.document_path.as_deref().map(PathBuf::from);
    let path = asset_service::validate_asset_path(
        &PathBuf::from(input.asset_path),
        document.as_deref(),
        &cache,
        &input.session_id,
    )
    .map_err(map_err)?;
    asset_service::get_asset_metadata(&path).map_err(map_err)?;
    std::fs::read(&path)
        .map_err(|error| map_err(crate::errors::AppError::ReadFailed(error.to_string())))
}

#[tauri::command]
pub fn resolve_relative_link(input: RelativeLinkInput) -> Result<String, ErrorPayload> {
    let relative = PathBuf::from(&input.link_path);
    if relative.is_absolute()
        || relative
            .components()
            .any(|component| matches!(component, std::path::Component::ParentDir))
    {
        return Err(map_err(crate::errors::AppError::InvalidPath(
            input.link_path,
        )));
    }
    let document = PathBuf::from(&input.document_path);
    let parent = document.parent().ok_or_else(|| {
        map_err(crate::errors::AppError::InvalidPath(
            input.document_path.clone(),
        ))
    })?;
    let canonical_parent = parent.canonicalize().map_err(|_| {
        map_err(crate::errors::AppError::InvalidPath(
            parent.to_string_lossy().into_owned(),
        ))
    })?;
    let candidate = parent.join(relative).canonicalize().map_err(|_| {
        map_err(crate::errors::AppError::FileNotFound(input.link_path))
    })?;
    if !candidate.starts_with(canonical_parent) {
        return Err(map_err(crate::errors::AppError::PermissionDenied(
            candidate.to_string_lossy().into_owned(),
        )));
    }
    Ok(candidate.to_string_lossy().into_owned())
}
