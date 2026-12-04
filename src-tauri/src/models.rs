use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FileAnalysis {
    pub path: String,
    pub name: String,
    pub stem: String,
    pub extension: String,
    pub parent_dir: String,
    pub size_bytes: u64,
    pub size_formatted: String,
    pub size_on_disk_bytes: u64,
    pub size_on_disk_formatted: String,
    pub created_at: Option<String>,
    pub modified_at: Option<String>,
    pub accessed_at: Option<String>,
    pub is_readonly: bool,
    pub is_symlink: bool,
    pub windows_type_name: String,
    pub mime_type: String,
    pub detected_extension: Option<String>,
    pub extension_mismatch: bool,
    pub header_hex: String,
    pub default_app: Option<DefaultAppInfo>,
    pub file_icon_data_url: Option<String>,
    pub attributes: FileAttributesInfo,
    pub zone_info: Option<ZoneInfo>,
    pub signature: Option<SignatureInfo>,
    pub image_meta: Option<ImageMeta>,
    pub audio_meta: Option<AudioMeta>,
    pub document_meta: Option<DocumentMeta>,
    pub archive_meta: Option<ArchiveMeta>,
    pub preview: Option<PreviewInfo>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DefaultAppInfo {
    pub name: Option<String>,
    pub executable: Option<String>,
    pub icon_data_url: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FileAttributesInfo {
    pub read_only: bool,
    pub hidden: bool,
    pub system: bool,
    pub archive: bool,
    pub compressed: bool,
    pub encrypted: bool,
    pub temporary: bool,
    pub reparse_point: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ZoneInfo {
    pub zone_id: u32,
    pub zone_label: String,
    pub referrer_url: Option<String>,
    pub host_url: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SignatureInfo {
    pub status: String,
    pub is_valid: bool,
    pub signer: Option<String>,
    pub issuer: Option<String>,
    pub message: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ImageMeta {
    pub width: u32,
    pub height: u32,
    pub megapixels: String,
    pub aspect_ratio: String,
    pub camera_make: Option<String>,
    pub camera_model: Option<String>,
    pub date_taken: Option<String>,
    pub exposure_time: Option<String>,
    pub f_number: Option<String>,
    pub iso: Option<String>,
    pub focal_length: Option<String>,
    pub orientation: Option<String>,
    pub gps_coords: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AudioMeta {
    pub duration_seconds: u64,
    pub duration_formatted: String,
    pub format: String,
    pub bitrate_kbps: Option<u32>,
    pub sample_rate_hz: Option<u32>,
    pub channels: Option<u8>,
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub year: Option<u32>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DocumentMeta {
    pub doc_type: String,
    pub page_count: Option<u32>,
    pub title: Option<String>,
    pub author: Option<String>,
    pub subject: Option<String>,
    pub creator_app: Option<String>,
    pub pdf_version: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ArchiveMeta {
    pub format: String,
    pub entry_count: usize,
    pub uncompressed_bytes: u64,
    pub uncompressed_formatted: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PreviewInfo {
    pub kind: String, // "image" | "text"
    pub data_url: Option<String>,
    pub text_excerpt: Option<String>,
    pub total_lines: Option<usize>,
    pub encoding: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct HashesResult {
    pub md5: String,
    pub sha1: String,
    pub sha256: String,
    pub elapsed_ms: u128,
}
