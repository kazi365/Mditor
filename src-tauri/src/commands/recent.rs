use crate::commands::{map_err, AddRecentFileInput, PathInput, ReplaceRecentPathInput};
use crate::errors::ErrorPayload;
use crate::models::recent_file::RecentFile;
use crate::services::recent_service;
use std::path::PathBuf;
use tauri::AppHandle;

#[tauri::command]
pub fn load_recent_files(app: AppHandle) -> Result<Vec<RecentFile>, ErrorPayload> {
    let dir = super::app_config_dir(&app).map_err(map_err)?;
    recent_service::load_recent_files(&dir).map_err(map_err)
}

#[tauri::command]
pub fn add_recent_file(
    app: AppHandle,
    input: AddRecentFileInput,
) -> Result<Vec<RecentFile>, ErrorPayload> {
    let dir = super::app_config_dir(&app).map_err(map_err)?;
    let limit = input.limit.unwrap_or(20);
    recent_service::add_recent_file(&dir, &PathBuf::from(input.path), limit).map_err(map_err)
}

#[tauri::command]
pub fn remove_recent_file(
    app: AppHandle,
    input: PathInput,
) -> Result<Vec<RecentFile>, ErrorPayload> {
    let dir = super::app_config_dir(&app).map_err(map_err)?;
    recent_service::remove_recent_file(&dir, &PathBuf::from(input.path)).map_err(map_err)
}

#[tauri::command]
pub fn clear_recent_files(app: AppHandle) -> Result<Vec<RecentFile>, ErrorPayload> {
    let dir = super::app_config_dir(&app).map_err(map_err)?;
    recent_service::clear_recent_files(&dir).map_err(map_err)
}

#[tauri::command]
pub fn replace_recent_path(
    app: AppHandle,
    input: ReplaceRecentPathInput,
) -> Result<Vec<RecentFile>, ErrorPayload> {
    let dir = super::app_config_dir(&app).map_err(map_err)?;
    let limit = input.limit.unwrap_or(20);
    recent_service::replace_recent_path(
        &dir,
        &PathBuf::from(input.old_path),
        &PathBuf::from(input.new_path),
        limit,
    )
    .map_err(map_err)
}
