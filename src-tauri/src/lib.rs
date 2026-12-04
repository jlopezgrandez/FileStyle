mod hashes;
mod metadata;
mod models;
mod win_info;

use chrono::{DateTime, Local};
use models::{FileAnalysis, HashesResult};
use std::path::Path;
use std::process::Command;
use std::time::SystemTime;

fn format_system_time(st: std::io::Result<SystemTime>) -> Option<String> {
    let time = st.ok()?;
    let dt: DateTime<Local> = time.into();
    Some(dt.format("%d/%m/%Y %H:%M:%S").to_string())
}

#[tauri::command]
async fn analyze_file(path: String) -> Result<FileAnalysis, String> {
    tauri::async_runtime::spawn_blocking(move || analyze_file_sync(&path))
        .await
        .map_err(|e| format!("Error interno al analizar: {}", e))?
}

fn analyze_file_sync(path_str: &str) -> Result<FileAnalysis, String> {
    let path = Path::new(path_str);
    if !path.exists() {
        return Err("El archivo seleccionado ya no existe.".to_string());
    }
    if path.is_dir() {
        return Err("Has seleccionado una carpeta. Por favor, selecciona un archivo.".to_string());
    }

    let symlink_meta = std::fs::symlink_metadata(path)
        .map_err(|e| format!("No se pudo leer la información del archivo: {}", e))?;
    let meta = std::fs::metadata(path)
        .map_err(|e| format!("No se pudo acceder al archivo: {}", e))?;

    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| path_str.to_string());
    let stem = path
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| name.clone());
    let extension = path
        .extension()
        .map(|e| e.to_string_lossy().to_string())
        .unwrap_or_default();
    let parent_dir = path
        .parent()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();

    let size_bytes = meta.len();
    let size_on_disk_bytes = win_info::get_size_on_disk(path_str, size_bytes);
    let (windows_type_name, file_icon_data_url) = win_info::get_windows_type_and_icon(path_str);
    let default_app = win_info::get_default_app(&extension);
    let attributes = win_info::get_attributes(&meta);
    let zone_info = win_info::get_zone_identifier(path_str);
    let signature = win_info::get_authenticode_signature(path_str, &extension);

    let (mime_type, detected_extension, extension_mismatch, header_hex) =
        metadata::detect_mime_and_header(path_str, &extension);

    let image_meta = if mime_type.starts_with("image/") {
        metadata::extract_image_meta(path_str)
    } else {
        None
    };

    let audio_meta = metadata::extract_audio_meta(path_str, &extension);
    let document_meta = metadata::extract_document_meta(path_str, &extension);
    let archive_meta = metadata::extract_archive_meta(path_str, &extension);
    let preview = metadata::build_preview(path_str, &mime_type, size_bytes);

    Ok(FileAnalysis {
        path: path_str.to_string(),
        name,
        stem,
        extension,
        parent_dir,
        size_bytes,
        size_formatted: metadata::format_bytes(size_bytes),
        size_on_disk_bytes,
        size_on_disk_formatted: metadata::format_bytes(size_on_disk_bytes),
        created_at: format_system_time(meta.created()),
        modified_at: format_system_time(meta.modified()),
        accessed_at: format_system_time(meta.accessed()),
        is_readonly: meta.permissions().readonly(),
        is_symlink: symlink_meta.file_type().is_symlink(),
        windows_type_name,
        mime_type,
        detected_extension,
        extension_mismatch,
        header_hex,
        default_app,
        file_icon_data_url,
        attributes,
        zone_info,
        signature,
        image_meta,
        audio_meta,
        document_meta,
        archive_meta,
        preview,
    })
}

#[tauri::command]
async fn compute_hashes(path: String) -> Result<HashesResult, String> {
    tauri::async_runtime::spawn_blocking(move || hashes::calculate_hashes_sync(&path))
        .await
        .map_err(|e| format!("Error al calcular huellas digitales: {}", e))?
}

#[tauri::command]
fn open_file_default(path: String) -> Result<(), String> {
    tauri_plugin_opener::open_path(path, None::<&str>)
        .map_err(|e| format!("No se pudo abrir el archivo: {}", e))
}

#[tauri::command]
fn open_containing_folder(path: String) -> Result<(), String> {
    Command::new("explorer")
        .args(["/select,", &path])
        .spawn()
        .map_err(|e| format!("No se pudo abrir la carpeta: {}", e))?;
    Ok(())
}

#[tauri::command]
fn export_report(path: String, content: String) -> Result<(), String> {
    std::fs::write(&path, content).map_err(|e| format!("No se pudo guardar el informe: {}", e))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            analyze_file,
            compute_hashes,
            open_file_default,
            open_containing_folder,
            export_report
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
