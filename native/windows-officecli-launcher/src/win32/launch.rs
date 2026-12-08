use crate::protocol::{LaunchRequest, LaunchResult};
use crate::win32::job::ContainmentJob;
use std::mem::{size_of, zeroed};
use std::ptr::null;
use windows_sys::Win32::Foundation::{
    CloseHandle, ERROR_ACCESS_DENIED, ERROR_TIMEOUT, FALSE, HANDLE, MAX_PATH, WAIT_OBJECT_0,
};
use windows_sys::Win32::System::SystemInformation::GetWindowsDirectoryW;
use windows_sys::Win32::System::Threading::{
    CreateProcessW, GetExitCodeProcess, ResumeThread, TerminateProcess, WaitForSingleObject,
    CREATE_SUSPENDED, CREATE_UNICODE_ENVIRONMENT, PROCESS_INFORMATION, STARTUPINFOW,
};

pub const TIMEOUT_MS: u32 = 30_000;

fn quote_arg(value: &str) -> Option<String> {
    if value.is_empty() || value.contains('"') || value.contains('\0') {
        return None;
    }
    let trailing_slashes = value.bytes().rev().take_while(|&b| b == b'\\').count();
    let mut quoted = String::with_capacity(value.len() + trailing_slashes + 2);
    quoted.push('"');
    quoted.push_str(value);
    for _ in 0..trailing_slashes {
        quoted.push('\\');
    }
    quoted.push('"');
    Some(quoted)
}

fn to_wide_nul(value: &str) -> Option<Vec<u16>> {
    if value.contains('\0') {
        return None;
    }
    let mut wide: Vec<u16> = value.encode_utf16().collect();
    wide.push(0);
    Some(wide)
}

fn minimal_environment() -> Option<Vec<u16>> {
    let mut win_dir = [0u16; MAX_PATH as usize];
    let len = unsafe { GetWindowsDirectoryW(win_dir.as_mut_ptr(), MAX_PATH) };
    if len == 0 || len >= MAX_PATH {
        return None;
    }
    let mut env = Vec::new();
    env.extend("SystemRoot=".encode_utf16());
    env.extend_from_slice(&win_dir[..len as usize]);
    env.push(0);
    env.extend("OFFICECLI_NO_AUTO_RESIDENT=1".encode_utf16());
    env.push(0);
    env.extend("OFFICECLI_SKIP_UPDATE=1".encode_utf16());
    env.push(0);
    env.push(0);
    Some(env)
}

fn close_handle(handle: HANDLE) {
    let _ = unsafe { CloseHandle(handle) };
}

pub fn launch_contained(request: &LaunchRequest) -> Option<LaunchResult> {
    let job = ContainmentJob::new()?;
    let command = format!(
        "{} validate {} --json",
        quote_arg(&request.execution_copy)?,
        quote_arg(&request.input_path)?
    );
    let app_name = to_wide_nul(&request.execution_copy)?;
    let mut command_line = to_wide_nul(&command)?;
    let workspace = to_wide_nul(&request.workspace_path)?;
    let environment = minimal_environment()?;

    let mut startup: STARTUPINFOW = unsafe { zeroed() };
    startup.cb = size_of::<STARTUPINFOW>() as u32;
    let mut process: PROCESS_INFORMATION = unsafe { zeroed() };
    let created = unsafe {
        CreateProcessW(
            app_name.as_ptr(),
            command_line.as_mut_ptr(),
            null(),
            null(),
            FALSE,
            CREATE_SUSPENDED | CREATE_UNICODE_ENVIRONMENT,
            environment.as_ptr().cast(),
            workspace.as_ptr(),
            &startup,
            &mut process,
        )
    };
    if created == FALSE {
        return None;
    }

    let assigned = unsafe { job.assign(process.hProcess) };
    let resumed = if assigned {
        unsafe { ResumeThread(process.hThread) }
    } else {
        u32::MAX
    };
    close_handle(process.hThread);
    if !assigned || resumed == u32::MAX {
        job.stop(ERROR_ACCESS_DENIED);
        if !assigned {
            let _ = unsafe { TerminateProcess(process.hProcess, ERROR_ACCESS_DENIED) };
        }
        close_handle(process.hProcess);
        return None;
    }

    let wait = unsafe { WaitForSingleObject(process.hProcess, TIMEOUT_MS) };
    if wait != WAIT_OBJECT_0 {
        job.stop(ERROR_TIMEOUT);
        close_handle(process.hProcess);
        return None;
    }

    let mut exit_code: u32 = 0;
    let read_exit = unsafe { GetExitCodeProcess(process.hProcess, &mut exit_code) };
    close_handle(process.hProcess);
    if read_exit == FALSE || !job.wait_for_drain(TIMEOUT_MS) {
        return None;
    }

    let reason = String::from(if exit_code == 0 {
        "completed"
    } else {
        "target-failed"
    });
    Some(LaunchResult { exit_code, reason })
}

#[cfg(test)]
mod tests {
    use super::quote_arg;

    #[test]
    fn quotes_win32_arguments_and_escapes_trailing_backslashes() {
        assert_eq!(
            quote_arg(r"C:\dir\in.pptx").as_deref(),
            Some(r#""C:\dir\in.pptx""#)
        );
        assert_eq!(quote_arg(r"C:\dir\").as_deref(), Some(r#""C:\dir\\""#));
        assert_eq!(quote_arg(r#"bad"arg"#), None);
        assert_eq!(quote_arg("bad\0arg"), None);
    }
}
