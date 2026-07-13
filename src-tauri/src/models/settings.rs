use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub theme: String,
    pub language: String,
    pub editor_font_size: u32,
    pub editor_line_height: f64,
    pub word_wrap: bool,
    pub show_line_numbers: bool,
    pub sidebar_visible: bool,
  #[serde(alias = "viewMode", alias = "editorMode")]
  pub editor_mode: String,
    pub recent_files_limit: usize,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: "system".to_string(),
            language: "zh-CN".to_string(),
            editor_font_size: 15,
            editor_line_height: 1.7,
            word_wrap: true,
            show_line_numbers: true,
            sidebar_visible: true,
            editor_mode: "wysiwym".to_string(),
            recent_files_limit: 20,
        }
    }
}

impl AppSettings {
    pub fn sanitize(mut self) -> Self {
        if !matches!(self.theme.as_str(), "light" | "dark" | "system") {
            self.theme = "system".to_string();
        }
        if !matches!(self.language.as_str(), "zh-CN" | "en") {
            self.language = "zh-CN".to_string();
        }
        if !matches!(
            self.editor_mode.as_str(),
            "wysiwym" | "source" | "split" | "preview" | "editor"
        ) {
            self.editor_mode = "wysiwym".to_string();
        }
        if self.editor_mode == "editor" {
            self.editor_mode = "source".to_string();
        }
        if !(10..=32).contains(&self.editor_font_size) {
            self.editor_font_size = 15;
        }
        if !(1.0..=2.5).contains(&self.editor_line_height) {
            self.editor_line_height = 1.7;
        }
        if self.recent_files_limit == 0 || self.recent_files_limit > 50 {
            self.recent_files_limit = 20;
        }
        self
    }
}
