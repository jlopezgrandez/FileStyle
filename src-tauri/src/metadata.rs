use crate::models::{ArchiveMeta, AudioMeta, DocumentMeta, ImageMeta, PreviewInfo};
use base64::{engine::general_purpose::STANDARD, Engine};
use exif::{In, Reader as ExifReader, Tag};
use image::ImageFormat;
use lofty::file::AudioFile;
use lofty::prelude::{Accessor, TaggedFileExt};
use lofty::probe::Probe;
use std::fs::File;
use std::io::{BufReader, Cursor, Read};
use std::path::Path;
use zip::ZipArchive;

pub fn format_bytes(bytes: u64) -> String {
    const UNITS: [&str; 5] = ["B", "KB", "MB", "GB", "TB"];
    if bytes < 1024 {
        return format!("{} B", bytes);
    }
    let mut val = bytes as f64;
    let mut unit_idx = 0;
    while val >= 1024.0 && unit_idx < UNITS.len() - 1 {
        val /= 1024.0;
        unit_idx += 1;
    }
    format!("{:.2} {}", val, UNITS[unit_idx])
}

pub fn detect_mime_and_header(path: &str, ext: &str) -> (String, Option<String>, bool, String) {
    let mut buf = [0u8; 8192];
    let n = File::open(path)
        .and_then(|mut f| f.read(&mut buf))
        .unwrap_or(0);
    let slice = &buf[..n];

    let header_hex = slice
        .iter()
        .take(16)
        .map(|b| format!("{:02X}", b))
        .collect::<Vec<_>>()
        .join(" ");

    if let Some(kind) = infer::get(slice) {
        let detected_ext = kind.extension().to_string();
        let norm_ext = ext.to_lowercase();
        // Avoid false mismatch for equivalent extensions (jpg/jpeg, tiff/tif, docx/zip, etc.)
        let is_office_or_container = matches!(
            norm_ext.as_str(),
            "docx" | "xlsx" | "pptx" | "odt" | "ods" | "odp" | "jar" | "apk" | "epub" | "msix" | "appx"
        ) && detected_ext == "zip";
        let is_equivalent = (norm_ext == "jpeg" && detected_ext == "jpg")
            || (norm_ext == "tiff" && detected_ext == "tif")
            || (norm_ext == "htm" && detected_ext == "html")
            || (norm_ext == "mpeg" && detected_ext == "mpg")
            || is_office_or_container;
        let mismatch = !norm_ext.is_empty() && norm_ext != detected_ext && !is_equivalent;

        return (
            kind.mime_type().to_string(),
            Some(detected_ext),
            mismatch,
            header_hex,
        );
    }

    // Fallback for text-based formats
    let is_text = !slice.is_empty()
        && !slice.contains(&0)
        && std::str::from_utf8(slice).is_ok();

    let mime = match ext.to_lowercase().as_str() {
        "txt" | "log" => "text/plain",
        "md" | "markdown" => "text/markdown",
        "json" => "application/json",
        "xml" => "application/xml",
        "svg" => "image/svg+xml",
        "html" | "htm" => "text/html",
        "css" => "text/css",
        "js" | "mjs" | "cjs" => "text/javascript",
        "ts" | "tsx" => "text/typescript",
        "csv" => "text/csv",
        "yaml" | "yml" => "application/yaml",
        "toml" => "application/toml",
        "rs" => "text/x-rust",
        "py" => "text/x-python",
        _ if is_text => "text/plain",
        _ => "application/octet-stream",
    };

    (mime.to_string(), None, false, header_hex)
}

fn gcd(mut a: u32, mut b: u32) -> u32 {
    while b != 0 {
        let t = b;
        b = a % b;
        a = t;
    }
    a.max(1)
}

fn get_exif_field(exif: &exif::Exif, tag: Tag) -> Option<String> {
    exif.get_field(tag, In::PRIMARY)
        .map(|f| f.display_value().with_unit(exif).to_string())
        .map(|s| s.trim_matches('"').trim().to_string())
        .filter(|s| !s.is_empty())
}

fn extract_gps_string(exif: &exif::Exif) -> Option<String> {
    let lat = exif.get_field(Tag::GPSLatitude, In::PRIMARY)?;
    let lon = exif.get_field(Tag::GPSLongitude, In::PRIMARY)?;
    let lat_ref = get_exif_field(exif, Tag::GPSLatitudeRef).unwrap_or_default();
    let lon_ref = get_exif_field(exif, Tag::GPSLongitudeRef).unwrap_or_default();
    Some(format!(
        "{} {}, {} {}",
        lat.display_value(),
        lat_ref,
        lon.display_value(),
        lon_ref
    ))
}

pub fn extract_image_meta(path: &str) -> Option<ImageMeta> {
    let dim = imagesize::size(path).ok()?;
    let width = dim.width as u32;
    let height = dim.height as u32;
    let mp = (width as f64 * height as f64) / 1_000_000.0;
    let g = gcd(width, height);
    let aspect_ratio = format!("{}:{}", width / g, height / g);

    let mut meta = ImageMeta {
        width,
        height,
        megapixels: format!("{:.2} MP", mp),
        aspect_ratio,
        camera_make: None,
        camera_model: None,
        date_taken: None,
        exposure_time: None,
        f_number: None,
        iso: None,
        focal_length: None,
        orientation: None,
        gps_coords: None,
    };

    if let Ok(file) = File::open(path) {
        let mut reader = BufReader::new(file);
        if let Ok(exif) = ExifReader::new().read_from_container(&mut reader) {
            meta.camera_make = get_exif_field(&exif, Tag::Make);
            meta.camera_model = get_exif_field(&exif, Tag::Model);
            meta.date_taken = get_exif_field(&exif, Tag::DateTimeOriginal)
                .or_else(|| get_exif_field(&exif, Tag::DateTime));
            meta.exposure_time = get_exif_field(&exif, Tag::ExposureTime);
            meta.f_number = get_exif_field(&exif, Tag::FNumber);
            meta.iso = get_exif_field(&exif, Tag::PhotographicSensitivity);
            meta.focal_length = get_exif_field(&exif, Tag::FocalLength);
            meta.orientation = get_exif_field(&exif, Tag::Orientation);
            meta.gps_coords = extract_gps_string(&exif);
        }
    }

    Some(meta)
}

pub fn extract_audio_meta(path: &str, ext: &str) -> Option<AudioMeta> {
    let is_media = matches!(
        ext.to_lowercase().as_str(),
        "mp3" | "flac" | "ogg" | "wav" | "m4a" | "aac" | "opus" | "wma" | "aiff" | "mp4" | "m4v"
    );
    if !is_media {
        return None;
    }

    let tagged = Probe::open(path).ok()?.read().ok()?;
    let props = tagged.properties();
    let duration_seconds = props.duration().as_secs();
    let mins = duration_seconds / 60;
    let secs = duration_seconds % 60;
    let hrs = mins / 60;
    let duration_formatted = if hrs > 0 {
        format!("{:02}:{:02}:{:02}", hrs, mins % 60, secs)
    } else {
        format!("{:02}:{:02}", mins, secs)
    };

    let tag = tagged.primary_tag().or_else(|| tagged.first_tag());

    Some(AudioMeta {
        duration_seconds,
        duration_formatted,
        format: format!("{:?}", tagged.file_type()),
        bitrate_kbps: props.audio_bitrate(),
        sample_rate_hz: props.sample_rate(),
        channels: props.channels(),
        title: tag.and_then(|t| t.title().map(|s| s.to_string())),
        artist: tag.and_then(|t| t.artist().map(|s| s.to_string())),
        album: tag.and_then(|t| t.album().map(|s| s.to_string())),
        year: tag.and_then(|t| t.year()),
    })
}

fn extract_xml_tag(xml: &str, tag: &str) -> Option<String> {
    let open = format!("<{}>", tag);
    let close = format!("</{}>", tag);
    let start = xml.find(&open)? + open.len();
    let end = xml[start..].find(&close)? + start;
    let val = xml[start..end].trim();
    if val.is_empty() {
        None
    } else {
        Some(val.to_string())
    }
}

pub fn extract_document_meta(path: &str, ext: &str) -> Option<DocumentMeta> {
    match ext.to_lowercase().as_str() {
        "pdf" => {
            let doc = lopdf::Document::load(path).ok()?;
            let page_count = Some(doc.get_pages().len() as u32);
            let pdf_version = Some(doc.version.clone());

            let mut title = None;
            let mut author = None;
            let mut subject = None;
            let mut creator_app = None;

            if let Ok(info_ref) = doc.trailer.get(b"Info").and_then(|o| o.as_reference()) {
                if let Ok(info_dict) = doc.get_dictionary(info_ref) {
                    let read_str = |key: &[u8]| -> Option<String> {
                        let obj = info_dict.get(key).ok()?;
                        let bytes = obj.as_str().ok()?;
                        let s = String::from_utf8_lossy(bytes).trim().to_string();
                        if s.is_empty() { None } else { Some(s) }
                    };
                    title = read_str(b"Title");
                    author = read_str(b"Author");
                    subject = read_str(b"Subject");
                    creator_app = read_str(b"Creator").or_else(|| read_str(b"Producer"));
                }
            }

            Some(DocumentMeta {
                doc_type: "Documento PDF".to_string(),
                page_count,
                title,
                author,
                subject,
                creator_app,
                pdf_version,
            })
        }
        "docx" | "xlsx" | "pptx" => {
            let file = File::open(path).ok()?;
            let mut archive = ZipArchive::new(file).ok()?;

            let mut core_xml = String::new();
            if let Ok(mut entry) = archive.by_name("docProps/core.xml") {
                let _ = entry.read_to_string(&mut core_xml);
            }
            let mut app_xml = String::new();
            if let Ok(mut entry) = archive.by_name("docProps/app.xml") {
                let _ = entry.read_to_string(&mut app_xml);
            }

            let doc_type = match ext.to_lowercase().as_str() {
                "docx" => "Documento Word (OOXML)",
                "xlsx" => "Hoja de cálculo Excel (OOXML)",
                "pptx" => "Presentación PowerPoint (OOXML)",
                _ => "Documento Office",
            }
            .to_string();

            let page_count = extract_xml_tag(&app_xml, "Pages")
                .or_else(|| extract_xml_tag(&app_xml, "Slides"))
                .and_then(|s| s.parse::<u32>().ok());

            Some(DocumentMeta {
                doc_type,
                page_count,
                title: extract_xml_tag(&core_xml, "dc:title"),
                author: extract_xml_tag(&core_xml, "dc:creator"),
                subject: extract_xml_tag(&core_xml, "dc:subject"),
                creator_app: extract_xml_tag(&app_xml, "Application"),
                pdf_version: None,
            })
        }
        _ => None,
    }
}

pub fn extract_archive_meta(path: &str, ext: &str) -> Option<ArchiveMeta> {
    let is_zip = matches!(
        ext.to_lowercase().as_str(),
        "zip" | "jar" | "apk" | "epub" | "cbz"
    );
    if !is_zip {
        return None;
    }

    let file = File::open(path).ok()?;
    let mut archive = ZipArchive::new(file).ok()?;
    let entry_count = archive.len();
    let mut uncompressed_bytes: u64 = 0;

    for i in 0..entry_count.min(5000) {
        if let Ok(entry) = archive.by_index(i) {
            uncompressed_bytes = uncompressed_bytes.saturating_add(entry.size());
        }
    }

    Some(ArchiveMeta {
        format: ext.to_uppercase(),
        entry_count,
        uncompressed_bytes,
        uncompressed_formatted: format_bytes(uncompressed_bytes),
    })
}

pub fn build_preview(path: &str, mime: &str, size_bytes: u64) -> Option<PreviewInfo> {
    if mime.starts_with("image/") && size_bytes <= 20 * 1024 * 1024 {
        if mime == "image/svg+xml" && size_bytes <= 512 * 1024 {
            if let Ok(svg_bytes) = std::fs::read(path) {
                return Some(PreviewInfo {
                    kind: "image".to_string(),
                    data_url: Some(format!("data:image/svg+xml;base64,{}", STANDARD.encode(svg_bytes))),
                    text_excerpt: None,
                    total_lines: None,
                    encoding: Some("UTF-8 (SVG)".to_string()),
                });
            }
        }
        if let Ok(img) = image::open(path) {
            let thumb = img.thumbnail(480, 360);
            let mut png_bytes = Vec::new();
            if thumb
                .write_to(&mut Cursor::new(&mut png_bytes), ImageFormat::Png)
                .is_ok()
            {
                return Some(PreviewInfo {
                    kind: "image".to_string(),
                    data_url: Some(format!("data:image/png;base64,{}", STANDARD.encode(png_bytes))),
                    text_excerpt: None,
                    total_lines: None,
                    encoding: None,
                });
            }
        }
    }

    let is_text_mime = mime.starts_with("text/")
        || matches!(
            mime,
            "application/json" | "application/xml" | "application/yaml" | "application/toml"
        );

    if is_text_mime && size_bytes <= 2 * 1024 * 1024 {
        if let Ok(content) = std::fs::read_to_string(path) {
            let total_lines = content.lines().count();
            let excerpt: String = content
                .lines()
                .take(35)
                .collect::<Vec<_>>()
                .join("\n");
            let truncated = if excerpt.len() > 3500 {
                format!("{}...", &excerpt[..3500])
            } else {
                excerpt
            };
            return Some(PreviewInfo {
                kind: "text".to_string(),
                data_url: None,
                text_excerpt: Some(truncated),
                total_lines: Some(total_lines),
                encoding: Some("UTF-8".to_string()),
            });
        }
    }

    let _ = Path::new(path);
    None
}
