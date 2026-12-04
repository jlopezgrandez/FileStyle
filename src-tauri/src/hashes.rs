use crate::models::HashesResult;
use md5::{Digest as Md5Digest, Md5};
use sha1::Sha1;
use sha2::Sha256;
use std::fs::File;
use std::io::Read;
use std::time::Instant;

pub fn calculate_hashes_sync(path: &str) -> Result<HashesResult, String> {
    let start = Instant::now();
    let mut file = File::open(path).map_err(|e| format!("No se pudo abrir el archivo: {}", e))?;

    let mut md5_hasher = Md5::new();
    let mut sha1_hasher = Sha1::new();
    let mut sha256_hasher = Sha256::new();

    let mut buffer = vec![0u8; 1024 * 1024]; // 1 MB chunks
    loop {
        let n = file
            .read(&mut buffer)
            .map_err(|e| format!("Error leyendo el archivo: {}", e))?;
        if n == 0 {
            break;
        }
        let chunk = &buffer[..n];
        md5_hasher.update(chunk);
        sha1_hasher.update(chunk);
        sha256_hasher.update(chunk);
    }

    Ok(HashesResult {
        md5: hex::encode(md5_hasher.finalize()),
        sha1: hex::encode(sha1_hasher.finalize()),
        sha256: hex::encode(sha256_hasher.finalize()),
        elapsed_ms: start.elapsed().as_millis(),
    })
}
