use crate::commands::{map_err, PathInput, RenameDocumentFileInput, WriteTextFileInput};
use crate::errors::ErrorPayload;
use crate::models::document::{
    FileMetadata, ReadFileResult, RenameDocumentFileResult, WriteFileResult,
};
use crate::services::{file_service, rename_service};
use std::path::PathBuf;

#[tauri::command]
pub fn read_text_file(input: PathInput) -> Result<ReadFileResult, ErrorPayload> {
    file_service::read_text_file(&PathBuf::from(input.path)).map_err(map_err)
}

#[tauri::command]
pub fn write_text_file(input: WriteTextFileInput) -> Result<WriteFileResult, ErrorPayload> {
    file_service::write_text_file(&PathBuf::from(input.path), &input.content).map_err(map_err)
}

#[tauri::command]
pub fn get_file_metadata(input: PathInput) -> Result<FileMetadata, ErrorPayload> {
    file_service::get_file_metadata(&PathBuf::from(input.path)).map_err(map_err)
}

#[tauri::command]
pub fn rename_document_file(
    input: RenameDocumentFileInput,
) -> Result<RenameDocumentFileResult, ErrorPayload> {
    rename_service::rename_document_file(&PathBuf::from(input.current_path), &input.new_file_name)
        .map_err(map_err)
}

#[tauri::command]
pub fn sanitize_file_name(name: String) -> Result<String, ErrorPayload> {
    rename_service::sanitize_file_name(&name).map_err(map_err)
}
