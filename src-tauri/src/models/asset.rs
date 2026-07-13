use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageAssetResult {
    pub absolute_path: String,
    pub relative_path: String,
    pub file_name: String,
    pub mime_type: String,
    pub file_size: u64,
    pub is_draft: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AssetMigration {
    pub old_path: String,
    pub absolute_path: String,
    pub relative_path: String,
    pub file_name: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AssetMetadata {
    pub absolute_path: String,
    pub file_name: String,
    pub mime_type: String,
    pub file_size: u64,
}
