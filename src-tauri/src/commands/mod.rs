use serde::Deserialize;

use crate::errors::{to_command_error, AppError, ErrorPayload};
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

pub mod file;
pub mod asset;
pub mod recent;
pub mod settings;

fn app_config_dir(app: &AppHandle) -> Result<PathBuf, AppError> {
    app.path()
        .app_config_dir()
        .map_err(|e| AppError::SettingsFailed(e.to_string()))
}

pub(crate) fn map_err(err: AppError) -> ErrorPayload {
    to_command_error(err)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PathInput {
    pub path: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WriteTextFileInput {
    pub path: String,
    pub content: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddRecentFileInput {
    pub path: String,
    pub limit: Option<usize>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenameDocumentFileInput {
    pub current_path: String,
    pub new_file_name: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReplaceRecentPathInput {
    pub old_path: String,
    pub new_path: String,
    pub limit: Option<usize>,
}
