use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("Invalid file name: {0}")]
    InvalidFileName(String),
    #[error("Invalid path: {0}")]
    InvalidPath(String),
    #[error("File not found: {0}")]
    FileNotFound(String),
    #[error("File already exists: {0}")]
    FileAlreadyExists(String),
    #[error("Unsupported file type: {0}")]
    UnsupportedFileType(String),
    #[error("Permission denied: {0}")]
    PermissionDenied(String),
    #[error("Failed to read file: {0}")]
    ReadFailed(String),
    #[error("Failed to write file: {0}")]
    WriteFailed(String),
    #[error("File too large: {0}")]
    FileTooLarge(String),
    #[error("Failed to rename file: {0}")]
    RenameFailed(String),
    #[error("Serialization failed: {0}")]
    SerializeFailed(String),
    #[error("Settings error: {0}")]
    SettingsFailed(String),
    #[error("{0}")]
    Unknown(String),
}

impl AppError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::InvalidFileName(_) => "INVALID_FILE_NAME",
            Self::InvalidPath(_) => "INVALID_PATH",
            Self::FileNotFound(_) => "FILE_NOT_FOUND",
            Self::FileAlreadyExists(_) => "FILE_ALREADY_EXISTS",
            Self::UnsupportedFileType(_) => "UNSUPPORTED_FILE_TYPE",
            Self::PermissionDenied(_) => "PERMISSION_DENIED",
            Self::ReadFailed(_) => "READ_FAILED",
            Self::WriteFailed(_) => "WRITE_FAILED",
            Self::FileTooLarge(_) => "FILE_TOO_LARGE",
            Self::RenameFailed(_) => "RENAME_FAILED",
            Self::SerializeFailed(_) => "SERIALIZE_FAILED",
            Self::SettingsFailed(_) => "SETTINGS_FAILED",
            Self::Unknown(_) => "UNKNOWN",
        }
    }

    pub fn path(&self) -> Option<&str> {
        match self {
            Self::InvalidFileName(p)
            | Self::InvalidPath(p)
            | Self::FileNotFound(p)
            | Self::FileAlreadyExists(p)
            | Self::UnsupportedFileType(p)
            | Self::PermissionDenied(p)
            | Self::ReadFailed(p)
            | Self::WriteFailed(p)
            | Self::FileTooLarge(p)
            | Self::RenameFailed(p) => Some(p),
            _ => None,
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorPayload {
    pub code: String,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub details: Option<String>,
}

impl From<AppError> for ErrorPayload {
    fn from(value: AppError) -> Self {
        to_command_error(value)
    }
}

pub fn to_command_error(err: AppError) -> ErrorPayload {
    ErrorPayload {
        code: err.code().to_string(),
        message: err.to_string(),
        path: err.path().map(|p| p.to_string()),
        details: None,
    }
}
