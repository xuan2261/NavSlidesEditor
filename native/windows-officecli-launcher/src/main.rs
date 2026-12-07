use officecli_containment_launcher::protocol::{
    build_receipt, parse_bounded_request, LaunchRequest, LaunchResult,
};
use std::ffi::OsString;
use std::io::{self, Write};
use std::path::Path;

const EXIT_SUCCESS: i32 = 0;
const EXIT_INVALID_DATA: i32 = 13;
const EXIT_INVALID_PARAMETER: i32 = 87;
const EXIT_PROCESS_ABORTED: i32 = 1067;

#[cfg(windows)]
fn execute_contained(request: &LaunchRequest) -> Option<LaunchResult> {
    officecli_containment_launcher::win32::launch::launch_contained(request)
}

#[cfg(not(windows))]
fn execute_contained(_request: &LaunchRequest) -> Option<LaunchResult> {
    None
}

fn run() -> i32 {
    let args: Vec<OsString> = std::env::args_os().collect();
    if args.len() != 3 || args[1] != "--request" {
        return EXIT_INVALID_PARAMETER;
    }

    let Ok(request) = parse_bounded_request(Path::new(&args[2])) else {
        return EXIT_INVALID_DATA;
    };

    let Some(result) = execute_contained(&request) else {
        return EXIT_PROCESS_ABORTED;
    };

    let Ok(launcher_path) = std::env::current_exe() else {
        return EXIT_INVALID_DATA;
    };
    let Ok(receipt) = build_receipt(&request, &result, &launcher_path) else {
        return EXIT_INVALID_DATA;
    };

    let mut stdout = io::stdout().lock();
    if stdout.write_all(receipt.as_bytes()).is_err() || stdout.flush().is_err() {
        return EXIT_INVALID_DATA;
    }

    if result.exit_code == 0 {
        EXIT_SUCCESS
    } else {
        EXIT_PROCESS_ABORTED
    }
}

fn main() {
    std::process::exit(run());
}
