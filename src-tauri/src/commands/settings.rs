use crate::commands::map_err;
use crate::errors::ErrorPayload;
use crate::models::settings::AppSettings;
use crate::services::settings_service;
use tauri::AppHandle;

#[tauri::command]
pub fn load_settings(app: AppHandle) -> Result<AppSettings, ErrorPayload> {
    let dir = super::app_config_dir(&app).map_err(map_err)?;
    settings_service::load_settings(&dir).map_err(map_err)
}

#[tauri::command]
pub fn save_settings(app: AppHandle, settings: AppSettings) -> Result<AppSettings, ErrorPayload> {
    let dir = super::app_config_dir(&app).map_err(map_err)?;
    settings_service::save_settings(&dir, &settings).map_err(map_err)
}
