use base64::{engine::general_purpose::STANDARD, Engine as _};
use std::fs;

#[tauri::command]
async fn save_exported_image(
    default_filename: String,
    base64_data: String,
    format: String,
) -> Result<Option<String>, String> {
    let ext = if format.eq_ignore_ascii_case("png") {
        "png"
    } else {
        "jpg"
    };

    let bytes = STANDARD
        .decode(base64_data.trim())
        .map_err(|e| format!("Base64 decode failed: {e}"))?;

    let file = rfd::AsyncFileDialog::new()
        .set_file_name(&default_filename)
        .add_filter(
            if ext == "png" { "PNG Image" } else { "JPEG Image" },
            &[ext],
        )
        .save_file()
        .await;

    match file {
        Some(handle) => {
            let path = handle.path().to_path_buf();
            fs::write(&path, bytes).map_err(|e| format!("Failed to write file: {e}"))?;
            Ok(Some(path.to_string_lossy().into_owned()))
        }
        None => Ok(None),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![save_exported_image])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
