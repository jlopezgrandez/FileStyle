use crate::models::{DefaultAppInfo, FileAttributesInfo, SignatureInfo, ZoneInfo};
use base64::{engine::general_purpose::STANDARD, Engine};
use image::{ImageFormat, RgbaImage};
use std::ffi::OsStr;
use std::io::Cursor;
use std::os::windows::ffi::OsStrExt;
use std::os::windows::fs::MetadataExt;
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::Command;
use windows::core::{PCWSTR, PWSTR};
use windows::Win32::Graphics::Gdi::{
    CreateCompatibleDC, DeleteDC, DeleteObject, GetDIBits, GetObjectW, SelectObject, BITMAP,
    BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS,
};
use windows::Win32::Storage::FileSystem::GetCompressedFileSizeW;
use windows::Win32::UI::Shell::{
    AssocQueryStringW, SHGetFileInfoW, ASSOCF_NONE, ASSOCSTR_EXECUTABLE, ASSOCSTR_FRIENDLYAPPNAME,
    SHFILEINFOW, SHGFI_ICON, SHGFI_LARGEICON, SHGFI_TYPENAME,
};
use windows::Win32::UI::WindowsAndMessaging::{DestroyIcon, GetIconInfo, HICON, ICONINFO};

const CREATE_NO_WINDOW: u32 = 0x0800_0000;

fn to_wide(s: &str) -> Vec<u16> {
    OsStr::new(s).encode_wide().chain(Some(0)).collect()
}

fn from_wide_buf(buf: &[u16]) -> String {
    let len = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
    String::from_utf16_lossy(&buf[..len])
}

pub fn get_size_on_disk(path: &str, fallback_size: u64) -> u64 {
    let wide = to_wide(path);
    let mut high: u32 = 0;
    let low = unsafe { GetCompressedFileSizeW(PCWSTR(wide.as_ptr()), Some(&mut high)) };
    if low == u32::MAX {
        let err = unsafe { windows::Win32::Foundation::GetLastError() };
        if err.0 != 0 {
            return fallback_size;
        }
    }
    ((high as u64) << 32) | (low as u64)
}

pub fn get_attributes(meta: &std::fs::Metadata) -> FileAttributesInfo {
    let attrs = meta.file_attributes();
    FileAttributesInfo {
        read_only: (attrs & 0x0001) != 0,
        hidden: (attrs & 0x0002) != 0,
        system: (attrs & 0x0004) != 0,
        archive: (attrs & 0x0020) != 0,
        temporary: (attrs & 0x0100) != 0,
        reparse_point: (attrs & 0x0400) != 0,
        compressed: (attrs & 0x0800) != 0,
        encrypted: (attrs & 0x4000) != 0,
    }
}

fn hicon_to_data_url(hicon: HICON) -> Option<String> {
    if hicon.is_invalid() {
        return None;
    }
    unsafe {
        let mut icon_info = ICONINFO::default();
        if GetIconInfo(hicon, &mut icon_info).is_err() {
            return None;
        }

        let hbm_color = icon_info.hbmColor;
        let hbm_mask = icon_info.hbmMask;

        let result = (|| -> Option<String> {
            let target_bm = if !hbm_color.is_invalid() {
                hbm_color
            } else {
                hbm_mask
            };
            if target_bm.is_invalid() {
                return None;
            }

            let mut bmp = BITMAP::default();
            if GetObjectW(
                target_bm,
                std::mem::size_of::<BITMAP>() as i32,
                Some(&mut bmp as *mut _ as *mut _),
            ) == 0
            {
                return None;
            }

            let width = bmp.bmWidth.max(1) as u32;
            let height = bmp.bmHeight.max(1) as u32;

            let hdc = CreateCompatibleDC(None);
            if hdc.is_invalid() {
                return None;
            }

            let old = SelectObject(hdc, target_bm);
            let mut bmi = BITMAPINFO {
                bmiHeader: BITMAPINFOHEADER {
                    biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                    biWidth: width as i32,
                    biHeight: -(height as i32), // top-down
                    biPlanes: 1,
                    biBitCount: 32,
                    biCompression: BI_RGB.0,
                    ..Default::default()
                },
                ..Default::default()
            };

            let mut pixels = vec![0u8; (width * height * 4) as usize];
            let copied = GetDIBits(
                hdc,
                target_bm,
                0,
                height,
                Some(pixels.as_mut_ptr() as *mut _),
                &mut bmi,
                DIB_RGB_COLORS,
            );

            SelectObject(hdc, old);
            let _ = DeleteDC(hdc);

            if copied == 0 {
                return None;
            }

            // Convert BGRA to RGBA
            for chunk in pixels.chunks_exact_mut(4) {
                chunk.swap(0, 2);
            }

            let img = RgbaImage::from_raw(width, height, pixels)?;
            let mut png_bytes = Vec::new();
            img.write_to(&mut Cursor::new(&mut png_bytes), ImageFormat::Png)
                .ok()?;
            Some(format!("data:image/png;base64,{}", STANDARD.encode(png_bytes)))
        })();

        if !hbm_color.is_invalid() {
            let _ = DeleteObject(hbm_color);
        }
        if !hbm_mask.is_invalid() {
            let _ = DeleteObject(hbm_mask);
        }
        result
    }
}

pub fn get_windows_type_and_icon(path: &str) -> (String, Option<String>) {
    let wide = to_wide(path);
    let mut shfi = SHFILEINFOW::default();
    let res = unsafe {
        SHGetFileInfoW(
            PCWSTR(wide.as_ptr()),
            windows::Win32::Storage::FileSystem::FILE_FLAGS_AND_ATTRIBUTES(0),
            Some(&mut shfi),
            std::mem::size_of::<SHFILEINFOW>() as u32,
            SHGFI_TYPENAME | SHGFI_ICON | SHGFI_LARGEICON,
        )
    };

    if res == 0 {
        return ("Archivo".to_string(), None);
    }

    let type_name = from_wide_buf(&shfi.szTypeName);
    let icon_url = hicon_to_data_url(shfi.hIcon);
    if !shfi.hIcon.is_invalid() {
        unsafe {
            let _ = DestroyIcon(shfi.hIcon);
        }
    }

    (
        if type_name.is_empty() {
            "Archivo".to_string()
        } else {
            type_name
        },
        icon_url,
    )
}

fn query_assoc_string(ext_dot: &str, assoc_str: windows::Win32::UI::Shell::ASSOCSTR) -> Option<String> {
    let wide_ext = to_wide(ext_dot);
    let mut size: u32 = 0;
    unsafe {
        let _ = AssocQueryStringW(
            ASSOCF_NONE,
            assoc_str,
            PCWSTR(wide_ext.as_ptr()),
            PCWSTR::null(),
            PWSTR::null(),
            &mut size,
        );
        if size == 0 || size > 4096 {
            return None;
        }
        let mut buf = vec![0u16; size as usize];
        if AssocQueryStringW(
            ASSOCF_NONE,
            assoc_str,
            PCWSTR(wide_ext.as_ptr()),
            PCWSTR::null(),
            PWSTR(buf.as_mut_ptr()),
            &mut size,
        )
        .is_ok()
        {
            let s = from_wide_buf(&buf);
            if s.trim().is_empty() {
                None
            } else {
                Some(s)
            }
        } else {
            None
        }
    }
}

pub fn get_default_app(extension: &str) -> Option<DefaultAppInfo> {
    if extension.is_empty() {
        return None;
    }
    let ext_dot = if extension.starts_with('.') {
        extension.to_string()
    } else {
        format!(".{}", extension)
    };

    let name = query_assoc_string(&ext_dot, ASSOCSTR_FRIENDLYAPPNAME);
    let executable = query_assoc_string(&ext_dot, ASSOCSTR_EXECUTABLE);

    if name.is_none() && executable.is_none() {
        return None;
    }

    let icon_data_url = executable
        .as_deref()
        .filter(|exe| Path::new(exe).exists())
        .and_then(|exe| get_windows_type_and_icon(exe).1);

    Some(DefaultAppInfo {
        name,
        executable,
        icon_data_url,
    })
}

pub fn get_zone_identifier(path: &str) -> Option<ZoneInfo> {
    let ads_path = format!("{}:Zone.Identifier", path);
    let content = std::fs::read_to_string(&ads_path).ok()?;

    let mut zone_id: Option<u32> = None;
    let mut referrer_url: Option<String> = None;
    let mut host_url: Option<String> = None;

    for line in content.lines() {
        let trimmed = line.trim();
        if let Some(val) = trimmed.strip_prefix("ZoneId=") {
            zone_id = val.trim().parse::<u32>().ok();
        } else if let Some(val) = trimmed.strip_prefix("ReferrerUrl=") {
            if !val.trim().is_empty() {
                referrer_url = Some(val.trim().to_string());
            }
        } else if let Some(val) = trimmed.strip_prefix("HostUrl=") {
            if !val.trim().is_empty() {
                host_url = Some(val.trim().to_string());
            }
        }
    }

    let id = zone_id?;
    let label = match id {
        0 => "Equipo local",
        1 => "Intranet local",
        2 => "Sitios de confianza",
        3 => "Internet (descargado de la web)",
        4 => "Sitios restringidos",
        _ => "Zona desconocida",
    };

    Some(ZoneInfo {
        zone_id: id,
        zone_label: label.to_string(),
        referrer_url,
        host_url,
    })
}

pub fn get_authenticode_signature(path: &str, ext: &str) -> Option<SignatureInfo> {
    let signable = matches!(
        ext.to_lowercase().as_str(),
        "exe" | "dll" | "msi" | "sys" | "ps1" | "cab" | "cat" | "ocx" | "scr" | "msix" | "appx"
    );
    if !signable {
        return None;
    }

    let escaped = path.replace('\'', "''");
    let script = format!(
        "$s = Get-AuthenticodeSignature -LiteralPath '{}'; [PSCustomObject]@{{ Status = $s.Status.ToString(); Message = $s.StatusMessage; Signer = if ($s.SignerCertificate) {{ $s.SignerCertificate.Subject }} else {{ $null }}; Issuer = if ($s.SignerCertificate) {{ $s.SignerCertificate.Issuer }} else {{ $null }} }} | ConvertTo-Json -Compress",
        escaped
    );

    let output = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", &script])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;

    if !output.status.success() {
        return None;
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let val: serde_json::Value = serde_json::from_str(stdout.trim()).ok()?;
    let raw_status = val.get("Status")?.as_str()?.to_string();
    let is_valid = raw_status == "Valid";
    let status = match raw_status.as_str() {
        "Valid" => "Firma válida".to_string(),
        "NotSigned" => "Sin firma digital".to_string(),
        "HashMismatch" => "Firma alterada (no coincide)".to_string(),
        "NotTrusted" => "Certificado no de confianza".to_string(),
        other => other.to_string(),
    };

    Some(SignatureInfo {
        status,
        is_valid,
        signer: val.get("Signer").and_then(|v| v.as_str()).map(String::from),
        issuer: val.get("Issuer").and_then(|v| v.as_str()).map(String::from),
        message: val.get("Message").and_then(|v| v.as_str()).map(String::from),
    })
}
