pub mod commands;
pub mod errors;
pub mod models;
pub mod services;
pub mod state;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![
            commands::asset::import_image_asset,
            commands::asset::write_clipboard_image,
            commands::asset::migrate_draft_assets,
            commands::asset::delete_draft_assets,
            commands::asset::get_asset_metadata,
            commands::asset::validate_asset_path,
            commands::asset::read_asset_bytes,
            commands::asset::resolve_relative_link,
            commands::file::read_text_file,
            commands::file::write_text_file,
            commands::file::get_file_metadata,
            commands::file::rename_document_file,
            commands::file::sanitize_file_name,
            commands::settings::load_settings,
            commands::settings::save_settings,
            commands::recent::load_recent_files,
            commands::recent::add_recent_file,
            commands::recent::remove_recent_file,
            commands::recent::clear_recent_files,
            commands::recent::replace_recent_path,
        ])
        .setup(|app| {
            if let Ok(dir) = app.path().app_config_dir() {
                let _ = services::settings_service::ensure_app_dir(&dir);
            }

            // Release builds never expose DevTools. Debug builds may open them
            // only through an explicit developer menu command.
            #[cfg(debug_assertions)]
            {
                let _ = app;
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Markdown Writer");
}
