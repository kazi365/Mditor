use crate::errors::AppError;
use crate::models::settings::AppSettings;
use crate::services::file_service;
use std::fs;
use std::path::{Path, PathBuf};

pub fn settings_path(app_dir: &Path) -> PathBuf {
    app_dir.join("settings.json")
}

pub fn ensure_app_dir(app_dir: &Path) -> Result<(), AppError> {
    if app_dir.exists() {
        if !app_dir.is_dir() {
            return Err(AppError::SettingsFailed(format!(
                "Config path is not a directory: {}",
                app_dir.display()
            )));
        }
        return Ok(());
    }
    fs::create_dir_all(app_dir).map_err(|e| {
        AppError::SettingsFailed(format!(
            "Failed to create config directory {}: {e}",
            app_dir.display()
        ))
    })
}

pub fn load_settings(app_dir: &Path) -> Result<AppSettings, AppError> {
    ensure_app_dir(app_dir)?;
    let path = settings_path(app_dir);
    if !path.exists() {
        let defaults = AppSettings::default();
        save_settings(app_dir, &defaults)?;
        return Ok(defaults);
    }

    let bytes = fs::read(&path)
        .map_err(|e| AppError::SettingsFailed(format!("Failed to read {}: {e}", path.display())))?;
    let text = String::from_utf8(bytes)
        .map_err(|e| AppError::SettingsFailed(format!("Settings file is not UTF-8: {e}")))?;

    match serde_json::from_str::<AppSettings>(&text) {
        Ok(settings) => Ok(settings.sanitize()),
        Err(_) => {
            // Corrupted settings should not crash the app.
            let defaults = AppSettings::default();
            let _ = save_settings(app_dir, &defaults);
            Ok(defaults)
        }
    }
}

pub fn save_settings(app_dir: &Path, settings: &AppSettings) -> Result<AppSettings, AppError> {
    ensure_app_dir(app_dir)?;
    let sanitized = settings.clone().sanitize();
    let path = settings_path(app_dir);
    let json = serde_json::to_string_pretty(&sanitized)
        .map_err(|e| AppError::SerializeFailed(e.to_string()))?;
    file_service::write_text_file(&path, &json)
        .map_err(|e| AppError::SettingsFailed(e.to_string()))?;
    Ok(sanitized)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn creates_default_settings() {
        let dir = tempdir().unwrap();
        let settings = load_settings(dir.path()).unwrap();
        assert_eq!(settings.theme, "system");
        assert!(settings_path(dir.path()).exists());
    }

    #[test]
    fn corrupted_settings_fallback() {
        let dir = tempdir().unwrap();
        ensure_app_dir(dir.path()).unwrap();
        fs::write(settings_path(dir.path()), "{not-json").unwrap();
        let settings = load_settings(dir.path()).unwrap();
        assert_eq!(settings, AppSettings::default());
    }

    #[test]
    fn roundtrip_settings() {
        let dir = tempdir().unwrap();
        let settings = AppSettings {
            theme: "dark".to_string(),
            editor_font_size: 18,
            ..AppSettings::default()
        };
        save_settings(dir.path(), &settings).unwrap();
        let loaded = load_settings(dir.path()).unwrap();
        assert_eq!(loaded.theme, "dark");
        assert_eq!(loaded.editor_font_size, 18);
    }
}
