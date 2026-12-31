pub mod commands;
pub mod engine;
pub mod models;
pub mod queue;
pub mod storage;

use queue::QueueManager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let settings = storage::load_settings();
    let queue = storage::load_queue();
    let history = storage::load_history();
    let manager = QueueManager::new(settings, queue, history);

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(manager)
        .invoke_handler(tauri::generate_handler![
            commands::bootstrap,
            commands::get_settings,
            commands::save_settings,
            commands::search_youtube,
            commands::get_suggestions,
            commands::inspect_url,
            commands::inspect_playlist,
            commands::enqueue_downloads,
            commands::get_queue,
            commands::start_queue,
            commands::pause_download,
            commands::resume_download,
            commands::cancel_download,
            commands::retry_download,
            commands::remove_queue_item,
            commands::clear_completed_queue,
            commands::pause_all_queue,
            commands::resume_all_queue,
            commands::cancel_all_queue,
            commands::clear_all_queue,
            commands::get_history,
            commands::clear_history,
            commands::select_folder,
            commands::open_file,
            commands::open_folder,
            commands::check_ytdlp_update,
            commands::update_ytdlp,
            commands::install_ffmpeg,
            commands::check_app_update,
            commands::install_app_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running AtrisTube");
}
